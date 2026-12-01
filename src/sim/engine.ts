import { OUTCOME_COUNT, buildPayTable } from '../engine/core';
import { trialRng } from '../rng';
import { getPlayable } from '../rules';
import type { SimConfig } from '../strategy/types';

export const END = { ROUNDS: 0, LOSS_LIMIT: 1, PROFIT_TARGET: 2, CANNOT_FUND: 3 } as const;
export const END_LABELS = ['rounds completed', 'loss limit reached', 'profit target reached', 'could not fund next stake'] as const;
export const CHECKPOINTS = 100;

export interface TrialArrays {
  from: number;
  count: number;
  ending: Float64Array;
  maxDrawdown: Float64Array;
  turnover: Float64Array;
  roundsPlayed: Int32Array;
  longestLoseStreak: Int32Array;
  endReason: Uint8Array;
  doubled: Uint8Array;
  anyWinRound: Uint8Array;
  /** Sum over trials of bankroll at each checkpoint round (ended trials carry their final bankroll forward). */
  pathSum: Float64Array;
  checkpointRounds: Int32Array;
}

export function checkpointRounds(rounds: number): Int32Array {
  const n = Math.min(CHECKPOINTS, rounds);
  return Int32Array.from({ length: n + 1 }, (_, i) => Math.round((i * rounds) / n));
}

const FIB = (() => { const f = [1, 1]; for (let i = 2; i < 40; i++) f.push(f[i - 1]! + f[i - 2]!); return f; })();

/** Run trials [from, to). Trial i uses stream (seed, i), so any partition into chunks gives identical results. */
export function runTrials(cfg: SimConfig, from: number, to: number, onProgress?: (done: number) => void): TrialArrays {
  const profile = getPlayable(cfg.profileId);
  const table = buildPayTable(profile);
  const s = cfg.strategy;
  const k = s.allocation.length;
  const posBase = new Int32Array(k);
  const base = new Int32Array(k);
  s.allocation.forEach((a, i) => { posBase[i] = table.index.get(a.positionId)! * OUTCOME_COUNT; base[i] = a.amountCents; });
  const mult = table.mult;
  const baseTotal = base.reduce((a, b) => a + b, 0);
  const minBet = profile.limits.minBetCents, maxBet = profile.limits.maxBetCents;
  const maxStake = cfg.maxStakeCents ?? Infinity;
  const prog = s.progression;
  const pct = s.kind === 'percent' ? s.percentOfBankroll! / 100 : 0;
  const start = cfg.startingCents;
  const lossLimit = cfg.lossLimitCents ?? Infinity;
  const target = cfg.profitTargetCents ?? Infinity;
  const cps = checkpointRounds(cfg.rounds);

  const n = to - from;
  const out: TrialArrays = {
    from, count: n,
    ending: new Float64Array(n), maxDrawdown: new Float64Array(n), turnover: new Float64Array(n),
    roundsPlayed: new Int32Array(n), longestLoseStreak: new Int32Array(n), endReason: new Uint8Array(n),
    doubled: new Uint8Array(n), anyWinRound: new Uint8Array(n),
    pathSum: new Float64Array(cps.length), checkpointRounds: cps,
  };
  const cur = new Int32Array(k);
  const reportEvery = Math.max(1, Math.floor(n / 100));

  for (let t = 0; t < n; t++) {
    const rng = trialRng(cfg.seed, from + t);
    let bal = start, peak = start, dd = 0, turnover = 0, streak = 0, bestStreak = 0, step = 0;
    let reason: number = END.ROUNDS, anyWin = 0, doubled = 0, played = 0, cp = 0;
    if (cps[0] === 0) { out.pathSum[0]! += bal; cp = 1; }

    for (let r = 1; r <= cfg.rounds; r++) {
      // ---- stake planning ----
      let total = 0;
      if (s.kind === 'percent') {
        let per = Math.floor((bal * pct) / k);
        if (per < minBet) per = minBet;
        if (per > maxBet) per = maxBet;
        const cap = Math.floor(maxStake / k);
        if (per > cap) per = cap;
        if (per < minBet) per = minBet;
        for (let i = 0; i < k; i++) cur[i] = per;
        total = per * k;
      } else {
        let m = 1;
        if (prog.type === 'martingale' || prog.type === 'reverse-martingale') m = 2 ** step;
        else if (prog.type === 'dalembert') m = 1 + step;
        else if (prog.type === 'fibonacci') m = FIB[step]!;
        if (baseTotal * m > maxStake) m = Math.max(1, Math.floor(maxStake / baseTotal));
        for (let i = 0; i < k; i++) { let a = base[i]! * m; if (a > maxBet) a = maxBet; cur[i] = a; total += a; }
      }
      if (total > bal) { reason = END.CANNOT_FUND; break; }

      // ---- play ----
      const o = (rng.die() - 1) * 36 + (rng.die() - 1) * 6 + (rng.die() - 1);
      let net = 0;
      for (let i = 0; i < k; i++) net += cur[i]! * mult[posBase[i]! + o]!;
      bal += net; turnover += total; played = r;
      if (net > 0) anyWin = 1;
      if (net < 0) { streak++; if (streak > bestStreak) bestStreak = streak; } else streak = 0;
      if (bal > peak) peak = bal; else if (peak - bal > dd) dd = peak - bal;
      if (bal >= 2 * start) doubled = 1;

      // ---- progression update ----
      switch (prog.type) {
        case 'martingale': step = net < 0 ? Math.min(step + 1, prog.maxSteps) : net > 0 ? 0 : step; break;
        case 'reverse-martingale': step = net > 0 ? (step + 1 > prog.maxSteps ? 0 : step + 1) : net < 0 ? 0 : step; break;
        case 'dalembert': step = net < 0 ? Math.min(step + 1, prog.maxSteps) : net > 0 ? Math.max(0, step - 1) : step; break;
        case 'fibonacci': step = net < 0 ? Math.min(step + 1, prog.maxSteps) : net > 0 ? Math.max(0, step - 2) : step; break;
        default: break;
      }

      while (cp < cps.length && cps[cp]! === r) { out.pathSum[cp]! += bal; cp++; }
      if (bal - start <= -lossLimit) { reason = END.LOSS_LIMIT; break; }
      if (bal - start >= target) { reason = END.PROFIT_TARGET; break; }
    }
    while (cp < cps.length) { out.pathSum[cp]! += bal; cp++; } // carry final bankroll forward

    out.ending[t] = bal; out.maxDrawdown[t] = dd; out.turnover[t] = turnover; out.roundsPlayed[t] = played;
    out.longestLoseStreak[t] = bestStreak; out.endReason[t] = reason; out.doubled[t] = doubled; out.anyWinRound[t] = anyWin;
    if (onProgress && (t + 1) % reportEvery === 0) onProgress(t + 1);
  }
  onProgress?.(n);
  return out;
}

export function mergeTrialArrays(chunks: TrialArrays[]): TrialArrays {
  const sorted = [...chunks].sort((a, b) => a.from - b.from);
  const n = sorted.reduce((s, c) => s + c.count, 0);
  const cat = <T extends Float64Array | Int32Array | Uint8Array>(pick: (c: TrialArrays) => T, ctor: { new (n: number): T }): T => {
    const o = new ctor(n); let off = 0;
    for (const c of sorted) { o.set(pick(c) as never, off); off += c.count; }
    return o;
  };
  const pathSum = new Float64Array(sorted[0]!.pathSum.length);
  for (const c of sorted) for (let i = 0; i < pathSum.length; i++) pathSum[i]! += c.pathSum[i]!;
  return {
    from: sorted[0]!.from, count: n,
    ending: cat((c) => c.ending, Float64Array), maxDrawdown: cat((c) => c.maxDrawdown, Float64Array), turnover: cat((c) => c.turnover, Float64Array),
    roundsPlayed: cat((c) => c.roundsPlayed, Int32Array), longestLoseStreak: cat((c) => c.longestLoseStreak, Int32Array),
    endReason: cat((c) => c.endReason, Uint8Array), doubled: cat((c) => c.doubled, Uint8Array), anyWinRound: cat((c) => c.anyWinRound, Uint8Array),
    pathSum, checkpointRounds: sorted[0]!.checkpointRounds,
  };
}
