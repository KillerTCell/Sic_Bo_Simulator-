import { ALL_OUTCOMES, OUTCOME_COUNT, buildPayTable, diceTotal, isTriple } from './core';
import type { PlayableProfile, Position } from './types';

export interface PositionStats {
  position: Position;
  winCount: number;
  loseCount: number;
  pWin: number;
  pLose: number;
  /** Mean net odds over winning outcomes (differs from the printed odds only for single-number bets). */
  avgOddsWhenWin: number;
  /** Highest net odds the position can pay. */
  maxOdds: number;
  /** Net odds that would make the bet exactly fair: (216 - w) / w. */
  fairOdds: number;
  /** Exact: sum of net multipliers over all 216 outcomes. EV per unit staked = evSum / 216. */
  evSum: number;
  /** Exact sum of squared net multipliers (for variance). */
  sumSq: number;
  /** Exact variance of the net result per unit staked on one round: E[m²] − E[m]². */
  variance: number;
  stdDev: number;
  /** Net profit and gross return (stake included) per 1 unit staked on a WIN (mean over winning outcomes). */
  netIfWin: number;
  grossIfWin: number;
  evPerUnit: number;
  rtp: number;
  houseEdge: number;
  expectedLossPer100: number;
}

export function positionStats(profile: PlayableProfile): PositionStats[] {
  const t = buildPayTable(profile);
  return t.positions.map((position, pi) => {
    let wins = 0, winOddsSum = 0, evSum = 0, maxOdds = 0, sumSq = 0;
    for (let o = 0; o < OUTCOME_COUNT; o++) {
      const m = t.mult[pi * OUTCOME_COUNT + o]!;
      evSum += m; sumSq += m * m;
      if (m > 0) { wins++; winOddsSum += m; if (m > maxOdds) maxOdds = m; }
    }
    return {
      position,
      winCount: wins,
      loseCount: OUTCOME_COUNT - wins,
      pWin: wins / OUTCOME_COUNT,
      pLose: (OUTCOME_COUNT - wins) / OUTCOME_COUNT,
      avgOddsWhenWin: wins ? winOddsSum / wins : 0,
      maxOdds,
      fairOdds: wins ? (OUTCOME_COUNT - wins) / wins : Infinity,
      evSum, sumSq,
      variance: (sumSq * OUTCOME_COUNT - evSum * evSum) / (OUTCOME_COUNT * OUTCOME_COUNT),
      stdDev: Math.sqrt((sumSq * OUTCOME_COUNT - evSum * evSum) / (OUTCOME_COUNT * OUTCOME_COUNT)),
      netIfWin: wins ? winOddsSum / wins : 0,
      grossIfWin: wins ? winOddsSum / wins + 1 : 0,
      evPerUnit: evSum / OUTCOME_COUNT,
      rtp: (OUTCOME_COUNT + evSum) / OUTCOME_COUNT,
      houseEdge: -evSum / OUTCOME_COUNT,
      expectedLossPer100: (-evSum / OUTCOME_COUNT) * 100,
    };
  });
}

/** Counts of ordered outcomes producing each total 3..18 (sums to 216). */
export function sumDistribution(): { total: number; count: number; probability: number }[] {
  const counts = new Map<number, number>();
  for (const d of ALL_OUTCOMES) counts.set(diceTotal(d), (counts.get(diceTotal(d)) ?? 0) + 1);
  return [...counts].sort((a, b) => a[0] - b[0]).map(([total, count]) => ({ total, count, probability: count / OUTCOME_COUNT }));
}

export const tripleCount = () => ALL_OUTCOMES.filter(isTriple).length; // 6
export const pAnyTriple = () => tripleCount() / OUTCOME_COUNT; // 1/36

/** P(lose k times in a row) for independent rounds with win probability p. */
export const pConsecutiveLosses = (p: number, k: number) => Math.pow(1 - p, k);
/** P(at least one win in n independent rounds). NOT the probability of a profitable session. */
export const pAtLeastOneWin = (p: number, n: number) => 1 - Math.pow(1 - p, n);

/** Exact distribution of net units after n identical independent bets (convolution). Keys are net units. */
export function exactNetDistribution(netPerOutcome: Int16Array, offset: number, rounds: number): Map<number, number> {
  const single = new Map<number, number>();
  for (let o = 0; o < OUTCOME_COUNT; o++) {
    const m = netPerOutcome[offset + o]!;
    single.set(m, (single.get(m) ?? 0) + 1 / OUTCOME_COUNT);
  }
  let dist = new Map<number, number>([[0, 1]]);
  for (let r = 0; r < rounds; r++) {
    const next = new Map<number, number>();
    for (const [a, pa] of dist) for (const [b, pb] of single) next.set(a + b, (next.get(a + b) ?? 0) + pa * pb);
    dist = next;
  }
  return dist;
}

