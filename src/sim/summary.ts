import { mean, meanCI, percentileSorted, stdDev, wilson } from '../rng/stats';
import { positionStats } from '../engine/probability';
import { getPlayable } from '../rules';
import { END, END_LABELS, mergeTrialArrays, runTrials, type TrialArrays } from './engine';
import type { SimConfig } from '../strategy/types';

export interface Prob { p: number; lo: number; hi: number; count: number }
const prob = (count: number, n: number): Prob => { const [lo, hi] = wilson(count, n); return { p: n ? count / n : 0, lo, hi, count }; };

export interface Pctiles { p1: number; p5: number; p10: number; p25: number; p50: number; p75: number; p90: number; p95: number; p99: number }

export interface SimSummary {
  schema: 'sicbo-sim-v1';
  config: SimConfig;
  profileName: string;
  profileVersion: string;
  trials: number;
  elapsedMs: number;
  workers: number;
  /** All currency fields are integer-cent based (means may be fractional cents). */
  meanEndingCents: number;
  medianEndingCents: number;
  sdEndingCents: number;
  meanEndingCI: [number, number];
  expectedLossCents: number;
  /** Probability the session ENDS above its starting bankroll. Not the same as winning at least one round. */
  pProfitableSession: Prob;
  /** Probability of winning (net > 0) in at least one round during the session. */
  pAtLeastOneWinningRound: Prob;
  pExhausted: Prob;
  pLossLimit: Prob;
  pProfitTarget: Prob | null;
  pDoubled: Prob;
  netPctiles: Pctiles;
  maxDrawdown: { meanCents: number; medianCents: number; p90Cents: number; p95Cents: number; p99Cents: number; maxCents: number };
  avgRoundsPlayed: number;
  medianRoundsPlayed: number;
  longestLosingStreak: { mean: number; median: number; p95: number; max: number };
  avgTurnoverCents: number;
  endReasons: { label: string; count: number; fraction: number }[];
  histogram: { edges: number[]; counts: number[] };
  ddHistogram: { edges: number[]; counts: number[] };
  path: { rounds: number[]; meanBankrollCents: number[]; ruinFraction: number[] };
  theoretical: {
    baseStakeCents: number | null;
    evPerRoundCents: number | null;
    meanNetIfNoStopsCents: number | null;
    note: string;
  };
}

function histogram(values: Float64Array, bins: number): { edges: number[]; counts: number[] } {
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < values.length; i++) { const v = values[i]!; if (v < lo) lo = v; if (v > hi) hi = v; }
  if (!isFinite(lo)) return { edges: [0, 1], counts: [0] };
  if (lo === hi) { hi = lo + 1; }
  const w = (hi - lo) / bins;
  const counts = new Array<number>(bins).fill(0);
  for (let i = 0; i < values.length; i++) counts[Math.min(bins - 1, Math.floor((values[i]! - lo) / w))]!++;
  return { edges: Array.from({ length: bins + 1 }, (_, i) => lo + i * w), counts };
}

export function summarize(cfg: SimConfig, a: TrialArrays, elapsedMs: number, workers = 1): SimSummary {
  const profile = getPlayable(cfg.profileId);
  const n = a.count;
  const start = cfg.startingCents;
  const net = new Float64Array(n);
  let profitable = 0, anyWin = 0, doubled = 0, turnover = 0, rounds = 0;
  const reasons = [0, 0, 0, 0];
  for (let i = 0; i < n; i++) {
    net[i] = a.ending[i]! - start;
    if (a.ending[i]! > start) profitable++;
    anyWin += a.anyWinRound[i]!; doubled += a.doubled[i]!; turnover += a.turnover[i]!; rounds += a.roundsPlayed[i]!;
    reasons[a.endReason[i]!]!++;
  }
  const sortedNet = Float64Array.from(net).sort();
  const sortedEnd = Float64Array.from(a.ending).sort();
  const sortedDD = Float64Array.from(a.maxDrawdown).sort();
  const sortedRounds = Float64Array.from(a.roundsPlayed).sort();
  const sortedStreak = Float64Array.from(a.longestLoseStreak).sort();
  const pc = (s: Float64Array, p: number) => percentileSorted(s, p);
  const meanEnd = mean(a.ending);

  const stats = positionStats(profile);
  let evRound: number | null = null, baseStake: number | null = null;
  if (cfg.strategy.kind === 'fixed') {
    evRound = cfg.strategy.allocation.reduce((t, al) => t + al.amountCents * stats.find((s) => s.position.id === al.positionId)!.evPerUnit, 0);
    baseStake = cfg.strategy.allocation.reduce((t, al) => t + al.amountCents, 0);
  }

  const cps = Array.from(a.checkpointRounds);
  const ruinRound: number[] = [];
  for (let i = 0; i < n; i++) if (a.endReason[i] === END.CANNOT_FUND) ruinRound.push(a.roundsPlayed[i]! + 1);
  ruinRound.sort((x, y) => x - y);
  let ri = 0;
  const ruinFraction = cps.map((r) => { while (ri < ruinRound.length && ruinRound[ri]! <= r) ri++; return ri / n; });

  return {
    schema: 'sicbo-sim-v1',
    config: cfg,
    profileName: profile.name,
    profileVersion: profile.version,
    trials: n,
    elapsedMs,
    workers,
    meanEndingCents: meanEnd,
    medianEndingCents: pc(sortedEnd, 50),
    sdEndingCents: stdDev(a.ending, meanEnd),
    meanEndingCI: meanCI(a.ending),
    expectedLossCents: start - meanEnd,
    pProfitableSession: prob(profitable, n),
    pAtLeastOneWinningRound: prob(anyWin, n),
    pExhausted: prob(reasons[END.CANNOT_FUND]!, n),
    pLossLimit: prob(reasons[END.LOSS_LIMIT]!, n),
    pProfitTarget: cfg.profitTargetCents === null ? null : prob(reasons[END.PROFIT_TARGET]!, n),
    pDoubled: prob(doubled, n),
    netPctiles: { p1: pc(sortedNet, 1), p5: pc(sortedNet, 5), p10: pc(sortedNet, 10), p25: pc(sortedNet, 25), p50: pc(sortedNet, 50), p75: pc(sortedNet, 75), p90: pc(sortedNet, 90), p95: pc(sortedNet, 95), p99: pc(sortedNet, 99) },
    maxDrawdown: { meanCents: mean(a.maxDrawdown), medianCents: pc(sortedDD, 50), p90Cents: pc(sortedDD, 90), p95Cents: pc(sortedDD, 95), p99Cents: pc(sortedDD, 99), maxCents: sortedDD[n - 1] ?? 0 },
    avgRoundsPlayed: rounds / n,
    medianRoundsPlayed: pc(sortedRounds, 50),
    longestLosingStreak: { mean: mean(a.longestLoseStreak), median: pc(sortedStreak, 50), p95: pc(sortedStreak, 95), max: sortedStreak[n - 1] ?? 0 },
    avgTurnoverCents: turnover / n,
    endReasons: reasons.map((count, i) => ({ label: END_LABELS[i]!, count, fraction: count / n })),
    histogram: histogram(net, 40),
    ddHistogram: histogram(a.maxDrawdown, 30),
    path: { rounds: cps, meanBankrollCents: Array.from(a.pathSum, (s) => s / n), ruinFraction },
    theoretical: {
      baseStakeCents: baseStake,
      evPerRoundCents: evRound,
      meanNetIfNoStopsCents: evRound === null || cfg.strategy.progression.type !== 'none' ? null : evRound * cfg.rounds,
      note: 'Exact expected net per round for the base allocation (Σ stake × exact EV). The simulated mean equals rounds × this value only when no stop rule, stake cap or funding limit ever triggers.',
    },
  };
}

/** Single-threaded convenience (tests, fallback). Same results as the worker pool. */
export function simulateSync(cfg: SimConfig, chunks = 1): SimSummary {
  const t0 = performance.now();
  const per = Math.ceil(cfg.trials / chunks);
  const parts: TrialArrays[] = [];
  for (let from = 0; from < cfg.trials; from += per) parts.push(runTrials(cfg, from, Math.min(cfg.trials, from + per)));
  return summarize(cfg, mergeTrialArrays(parts), performance.now() - t0, 1);
}

export function summaryToCsv(s: SimSummary): string {
  const rows: [string, string | number][] = [
    ['strategy', s.config.strategy.name], ['rules_profile', s.config.profileId], ['profile_version', s.profileVersion], ['seed', s.config.seed],
    ['trials', s.trials], ['rounds_per_session', s.config.rounds], ['starting_bankroll_cents', s.config.startingCents],
    ['loss_limit_cents', s.config.lossLimitCents ?? ''], ['profit_target_cents', s.config.profitTargetCents ?? ''], ['max_stake_cents', s.config.maxStakeCents ?? ''],
    ['mean_ending_cents', s.meanEndingCents.toFixed(2)], ['median_ending_cents', s.medianEndingCents], ['sd_ending_cents', s.sdEndingCents.toFixed(2)],
    ['mean_ending_ci95_lo', s.meanEndingCI[0].toFixed(2)], ['mean_ending_ci95_hi', s.meanEndingCI[1].toFixed(2)], ['expected_loss_cents', s.expectedLossCents.toFixed(2)],
    ['p_profitable_session', s.pProfitableSession.p], ['p_profitable_session_ci_lo', s.pProfitableSession.lo], ['p_profitable_session_ci_hi', s.pProfitableSession.hi],
    ['p_at_least_one_winning_round', s.pAtLeastOneWinningRound.p], ['p_exhausted', s.pExhausted.p], ['p_loss_limit', s.pLossLimit.p],
    ['p_profit_target', s.pProfitTarget?.p ?? ''], ['p_doubled', s.pDoubled.p],
    ...Object.entries(s.netPctiles).map(([k, v]) => [`net_${k}_cents`, v] as [string, number]),
    ['max_drawdown_mean_cents', s.maxDrawdown.meanCents.toFixed(2)], ['max_drawdown_p95_cents', s.maxDrawdown.p95Cents], ['avg_rounds_played', s.avgRoundsPlayed],
    ['longest_losing_streak_mean', s.longestLosingStreak.mean], ['longest_losing_streak_max', s.longestLosingStreak.max],
    ['elapsed_ms', Math.round(s.elapsedMs)], ['workers', s.workers],
  ];
  return 'metric,value\n' + rows.map(([k, v]) => `${k},"${String(v).replace(/"/g, '""')}"`).join('\n') + '\n';
}
