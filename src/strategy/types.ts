import { buildPayTable } from '../engine/core';
import type { PlayableProfile } from '../engine/types';

export interface Allocation { positionId: string; amountCents: number }

export type ProgressionType = 'none' | 'martingale' | 'reverse-martingale' | 'dalembert' | 'fibonacci';

export interface Strategy {
  id: string;
  name: string;
  description?: string;
  /** fixed: stake the allocation (scaled by the progression). percent: stake a % of the current bankroll split equally over the positions. */
  kind: 'fixed' | 'percent';
  allocation: Allocation[];
  percentOfBankroll?: number;
  progression: { type: ProgressionType; maxSteps: number };
}

export interface SimConfig {
  profileId: string;
  strategy: Strategy;
  startingCents: number;
  rounds: number;
  lossLimitCents: number | null;
  profitTargetCents: number | null;
  /** Cap on the TOTAL stake in any one round. */
  maxStakeCents: number | null;
  trials: number;
  seed: string;
}

export const MAX_TRIALS = 1_000_000;
export const MAX_ROUNDS = 100_000;

export function baseStakeCents(s: Strategy): number {
  return s.allocation.reduce((t, a) => t + a.amountCents, 0);
}

/** Returns a list of human-readable problems; empty means runnable. */
export function validateSimConfig(profile: PlayableProfile, c: SimConfig): string[] {
  const e: string[] = [];
  const idx = buildPayTable(profile).index;
  const lim = profile.limits;
  const s = c.strategy;
  if (!s.allocation.length) e.push('Strategy has no betting positions.');
  const seen = new Set<string>();
  for (const a of s.allocation) {
    if (!idx.has(a.positionId)) e.push(`Position "${a.positionId}" is not offered by the selected rules profile.`);
    if (seen.has(a.positionId)) e.push(`Position "${a.positionId}" is listed twice.`);
    seen.add(a.positionId);
    if (s.kind === 'fixed') {
      if (!Number.isInteger(a.amountCents) || a.amountCents < lim.minBetCents) e.push(`Each wager must be at least ${lim.minBetCents / 100} (${a.positionId}).`);
      if (a.amountCents > lim.maxBetCents) e.push(`Wager on ${a.positionId} exceeds the per-position maximum.`);
    }
  }
  if (s.kind === 'percent' && !(s.percentOfBankroll! > 0 && s.percentOfBankroll! <= 100)) e.push('Percentage of bankroll must be between 0 and 100.');
  if (!Number.isInteger(c.startingCents) || c.startingCents < lim.minBetCents) e.push('Starting bankroll is below the minimum wager.');
  if (!Number.isInteger(c.rounds) || c.rounds < 1 || c.rounds > MAX_ROUNDS) e.push(`Rounds must be 1–${MAX_ROUNDS.toLocaleString()}.`);
  if (!Number.isInteger(c.trials) || c.trials < 1 || c.trials > MAX_TRIALS) e.push(`Trials must be 1–${MAX_TRIALS.toLocaleString()}.`);
  if (c.lossLimitCents !== null && c.lossLimitCents <= 0) e.push('Loss limit must be positive or empty.');
  if (c.profitTargetCents !== null && c.profitTargetCents <= 0) e.push('Profit target must be positive or empty.');
  if (c.maxStakeCents !== null && c.maxStakeCents < (s.kind === 'fixed' ? baseStakeCents(s) : lim.minBetCents * s.allocation.length))
    e.push('Maximum stake is smaller than the strategy’s base stake.');
  if (s.kind === 'fixed' && baseStakeCents(s) > c.startingCents) e.push('Base stake exceeds the starting bankroll.');
  if (!c.seed.trim()) e.push('A simulation seed is required for reproducibility.');
  if (!Number.isInteger(s.progression.maxSteps) || s.progression.maxSteps < 0 || s.progression.maxSteps > 30) e.push('Progression max steps must be 0–30.');
  return e;
}
