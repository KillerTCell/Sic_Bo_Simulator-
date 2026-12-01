import { settleRound, validateBets, voidRound, mergeBets } from '../engine/core';
import type { Bet, DataSource, Dice, PlayableProfile, Settlement } from '../engine/types';

export interface RoundMeta {
  /** Provider-supplied identifiers (historical/live) */
  roundId?: string;
  resultTimestamp?: string;
  note?: string;
  observedAt?: string;
  casino?: string;
  gameProfile?: string;
  table?: string;
}

export interface RoundRecord {
  roundNo: number;
  placedAt: string;
  bets: Bet[];
  /** null for a void ("no spin") round */
  dice: Dice | null;
  settlement: Settlement;
  balanceBeforeCents: number;
  balanceAfterCents: number;
  meta: RoundMeta;
}

export type EndReason = 'user' | 'budget-exhausted' | 'dataset-exhausted' | 'round-limit';

export interface Session {
  id: string;
  startedAt: string;
  endedAt: string | null;
  profileId: string;
  profileName: string;
  profileVersion: string;
  mode: DataSource;
  /** Honest label shown wherever the session appears. */
  dataLabel: string;
  /** True when results were not generated prospectively (historical replay, manual entry). */
  retrospective: boolean;
  startingCents: number;
  balanceCents: number;
  strategy: string | null;
  datasetName?: string;
  seed?: string;
  rounds: RoundRecord[];
  endReason?: EndReason;
}

export const DATA_LABELS: Record<DataSource, string> = {
  simulated: 'SIMULATED RESULTS',
  historical: 'USER-SUPPLIED HISTORICAL REPLAY (unverified provenance)',
  manual: 'MANUALLY ENTERED RESULTS (user observations)',
  live: 'VERIFIED LIVE RESULTS',
};

export function newSessionId(): string {
  const b = new Uint8Array(6);
  crypto.getRandomValues(b);
  return `S-${Date.now().toString(36)}-${[...b].map((x) => x.toString(16).padStart(2, '0')).join('')}`;
}

export interface StartOptions {
  profile: PlayableProfile;
  mode: DataSource;
  startingCents: number;
  strategy?: string | null;
  datasetName?: string;
  seed?: string;
  now?: () => Date;
}

export function startSession(o: StartOptions): Session {
  if (!Number.isInteger(o.startingCents) || o.startingCents < o.profile.limits.minBetCents)
    throw new Error('Starting virtual balance must be at least the minimum wager.');
  return {
    id: newSessionId(),
    startedAt: (o.now?.() ?? new Date()).toISOString(),
    endedAt: null,
    profileId: o.profile.id,
    profileName: o.profile.name,
    profileVersion: o.profile.version,
    mode: o.mode,
    dataLabel: DATA_LABELS[o.mode],
    retrospective: o.mode === 'historical' || o.mode === 'manual',
    startingCents: o.startingCents,
    balanceCents: o.startingCents,
    strategy: o.strategy ?? null,
    datasetName: o.datasetName,
    seed: o.seed,
    rounds: [],
  };
}

/** Settle one round and return the updated session. Throws rather than ever producing a negative balance. */
export function applyRound(
  s: Session, profile: PlayableProfile, bets: readonly Bet[], dice: Dice | null, meta: RoundMeta = {}, now = new Date(),
): Session {
  if (s.endedAt) throw new Error('Session has ended; start a new session explicitly.');
  const merged = mergeBets(bets);
  const v = validateBets(profile, merged, s.balanceCents);
  if (!v.ok) throw new Error(v.error);
  const settlement = dice ? settleRound(profile, merged, dice) : voidRound(merged);
  const after = s.balanceCents + settlement.netCents;
  if (after < 0) throw new Error('Internal error: settlement would make the balance negative.');
  const rec: RoundRecord = {
    roundNo: s.rounds.length + 1, placedAt: now.toISOString(), bets: merged, dice, settlement,
    balanceBeforeCents: s.balanceCents, balanceAfterCents: after, meta,
  };
  return { ...s, balanceCents: after, rounds: [...s.rounds, rec] };
}

export function endSession(s: Session, reason: EndReason, now = new Date()): Session {
  return s.endedAt ? s : { ...s, endedAt: now.toISOString(), endReason: reason };
}

export const isBudgetExhausted = (s: Session, profile: PlayableProfile) => s.balanceCents < profile.limits.minBetCents;

export interface SessionStats {
  rounds: number;
  voidRounds: number;
  turnoverCents: number;
  returnsCents: number;
  netCents: number;
  highestCents: number;
  lowestCents: number;
  maxDrawdownCents: number;
  maxDrawdownPct: number;
  durationMs: number;
  winningRounds: number;
  lastRoundNetCents: number | null;
  pendingCents: number;
}

export function sessionStats(s: Session, pendingCents = 0): SessionStats {
  let peak = s.startingCents, hi = s.startingCents, lo = s.startingCents, dd = 0, ddPct = 0;
  let turnover = 0, returns = 0, wins = 0, voids = 0;
  for (const r of s.rounds) {
    if (r.settlement.void) { voids++; continue; }
    turnover += r.settlement.totalStakeCents;
    returns += r.settlement.grossReturnCents;
    if (r.settlement.netCents > 0) wins++;
    const b = r.balanceAfterCents;
    hi = Math.max(hi, b); lo = Math.min(lo, b); peak = Math.max(peak, b);
    if (peak - b > dd) { dd = peak - b; ddPct = peak ? dd / peak : 0; }
  }
  const end = s.endedAt ? Date.parse(s.endedAt) : Date.now();
  const last = s.rounds[s.rounds.length - 1];
  return {
    rounds: s.rounds.length, voidRounds: voids, turnoverCents: turnover, returnsCents: returns,
    netCents: s.balanceCents - s.startingCents, highestCents: hi, lowestCents: lo,
    maxDrawdownCents: dd, maxDrawdownPct: ddPct, durationMs: Math.max(0, end - Date.parse(s.startedAt)),
    winningRounds: wins, lastRoundNetCents: last ? last.settlement.netCents : null, pendingCents,
  };
}

/** Reconciliation invariant: starting + Σ net == balance, and each round chains to the next. */
export function reconcile(s: Session): { ok: boolean; problems: string[] } {
  const problems: string[] = [];
  let bal = s.startingCents;
  for (const r of s.rounds) {
    if (r.balanceBeforeCents !== bal) problems.push(`Round ${r.roundNo}: opening balance mismatch`);
    if (r.balanceBeforeCents + r.settlement.netCents !== r.balanceAfterCents) problems.push(`Round ${r.roundNo}: net does not reconcile`);
    if (r.settlement.grossReturnCents - r.settlement.totalStakeCents !== r.settlement.netCents) problems.push(`Round ${r.roundNo}: gross − stake ≠ net`);
    if (r.balanceAfterCents < 0) problems.push(`Round ${r.roundNo}: negative balance`);
    bal = r.balanceAfterCents;
  }
  if (bal !== s.balanceCents) problems.push('Final balance does not equal last round balance');
  return { ok: problems.length === 0, problems };
}
