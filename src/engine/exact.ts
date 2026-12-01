import { OUTCOME_COUNT, buildPayTable } from './core';
import type { Bet, PlayableProfile } from './types';

/** Exact per-round distribution of the net result (cents) for a fixed slip: Map<netCents, probability>. */
export function roundDistribution(profile: PlayableProfile, slip: readonly Bet[]): Map<number, number> {
  const t = buildPayTable(profile);
  const idx = slip.map((b) => { const i = t.index.get(b.positionId); if (i === undefined) throw new Error(`Position ${b.positionId} is not offered by ${profile.id}`); return i * OUTCOME_COUNT; });
  const counts = new Map<number, number>();
  for (let o = 0; o < OUTCOME_COUNT; o++) {
    let net = 0;
    for (let k = 0; k < slip.length; k++) net += slip[k]!.amountCents * t.mult[idx[k]! + o]!;
    counts.set(net, (counts.get(net) ?? 0) + 1);
  }
  return new Map([...counts].map(([n, c]) => [n, c / OUTCOME_COUNT]));
}

export interface ExactSession {
  ok: true;
  rounds: number;
  stakePerRoundCents: number;
  evPerRoundCents: number;
  meanEndingCents: number;
  pProfitable: number;
  /** The next required stake could not be funded before the rounds were played. */
  pCannotFund: number;
  pAtLeastOneWinningRound: number;
  /** Bankroll reached ≥ 2× the starting bankroll at some point. */
  pDoubled: number;
  states: number;
}
export interface ExactSessionError { ok: false; error: string }

const MAX_STATES = 600_000;

/**
 * EXACT dynamic-programming solution of a flat-stake session (same session rules as the Monte Carlo engine):
 * a round is played only if the balance covers the whole slip; otherwise the session ends ("cannot fund").
 * Floating-point probabilities, integer-cent balances. No stop rules or progressions.
 */
export function exactFlatSession(profile: PlayableProfile, slip: readonly Bet[], startCents: number, rounds: number): ExactSession | ExactSessionError {
  const stake = slip.reduce((s, b) => s + b.amountCents, 0);
  if (!slip.length || stake <= 0) return { ok: false, error: 'The slip is empty.' };
  if (!Number.isInteger(startCents) || startCents < 0 || rounds < 1 || rounds > 2000) return { ok: false, error: 'Rounds must be 1–2000 and the bankroll a whole number of cents.' };
  const dist = [...roundDistribution(profile, slip)];
  const ev = dist.reduce((s, [n, p]) => s + n * p, 0);
  // state key: balance*4 + (doubledEver ? 2 : 0) + (anyWin ? 1 : 0)
  let states = new Map<number, number>([[startCents * 4, 1]]);
  let endedProb = 0, endedMean = 0, endedProfit = 0, endedAnyWin = 0, endedDoubled = 0, cannotFund = 0, maxStates = 1;
  for (let r = 0; r < rounds; r++) {
    const next = new Map<number, number>();
    for (const [key, pr] of states) {
      const flags = key & 3, bal = (key - flags) / 4;
      if (bal < stake) {
        cannotFund += pr; endedProb += pr; endedMean += pr * bal;
        if (bal > startCents) endedProfit += pr;
        if (flags & 1) endedAnyWin += pr;
        if (flags & 2) endedDoubled += pr;
        continue;
      }
      for (const [net, q] of dist) {
        const nb = bal + net;
        const nk = nb * 4 + ((flags & 2) | (nb >= 2 * startCents ? 2 : 0)) + ((flags & 1) | (net > 0 ? 1 : 0));
        next.set(nk, (next.get(nk) ?? 0) + pr * q);
      }
    }
    states = next;
    if (states.size > maxStates) maxStates = states.size;
    if (states.size > MAX_STATES) return { ok: false, error: `The exact calculation grew too large (${states.size.toLocaleString()} states). Reduce rounds or stake, or use the Monte Carlo result.` };
  }
  let mean = endedMean, profit = endedProfit, anyWin = endedAnyWin, dbl = endedDoubled;
  for (const [key, pr] of states) {
    const flags = key & 3, bal = (key - flags) / 4;
    mean += pr * bal; if (bal > startCents) profit += pr; if (flags & 1) anyWin += pr; if (flags & 2) dbl += pr;
  }
  return { ok: true, rounds, stakePerRoundCents: stake, evPerRoundCents: ev, meanEndingCents: mean, pProfitable: profit, pCannotFund: cannotFund, pAtLeastOneWinningRound: anyWin, pDoubled: dbl, states: maxStates };
}
