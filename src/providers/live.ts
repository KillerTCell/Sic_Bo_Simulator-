import { isValidDice } from '../engine/core';
import type { Dice } from '../engine/types';

/**
 * Verified Live Results (Mode A).
 *
 * STATUS: UNAVAILABLE. No authorised, public or licensed result feed for The Star Gold Coast or The Star Brisbane
 * electronic Sic Bo was found (see delivery/API_INTEGRATION_STATUS.md). No endpoint is configured, none is invented, and the app
 * never falls back silently to simulated data.
 *
 * What exists is the provider-agnostic SAFETY LAYER that a genuine authorised feed would have to pass through.
 * It is exercised only by MOCKED tests (tests/session.test.ts); it has never talked to a real feed.
 */
export const LIVE_FEED_AVAILABLE = false as const;

export const LIVE_UNAVAILABLE_MESSAGE =
  'Verified live results are unavailable: no authorised result feed exists for The Star Gold Coast or The Star Brisbane. ' +
  'This app will not connect an unrelated Sic Bo feed and label it as The Star.';

export interface LiveFeedIdentity { venue: string; table: string; provider: string }

export interface LiveResultEvent {
  roundId: string;
  seq: number;
  venue: string;
  table: string;
  provider: string;
  dice: unknown;
  timestamp: string;
}

export type LiveVerdict =
  | { accept: true; dice: Dice; latencyMs: number }
  | { accept: false; reason: 'invalid-event' | 'wrong-source' | 'duplicate' | 'out-of-order' | 'missing-round' | 'not-locked' | 'bad-dice' | 'stale' | 'future-timestamp' | 'already-settled' };

/** Prevents duplicate settlement, late betting, stale results and settlement against the wrong table. */
export class LiveSettlementGuard {
  private lockedAt = new Map<string, number>();
  private settled = new Set<string>();
  private lastSeq = -1;
  constructor(private readonly expected: LiveFeedIdentity, private readonly maxAgeMs = 30_000) {}

  /** Bets for `roundId` are frozen at `at`. After this no bet may change. */
  lockBets(roundId: string, at: number): void {
    if (this.lockedAt.has(roundId)) throw new Error('Bets for this round are already locked');
    this.lockedAt.set(roundId, at);
  }
  isLocked(roundId: string): boolean { return this.lockedAt.has(roundId); }

  evaluate(ev: Partial<LiveResultEvent> | null | undefined, now: number): LiveVerdict {
    if (!ev || typeof ev.roundId !== 'string' || !ev.roundId || typeof ev.seq !== 'number' || !Number.isInteger(ev.seq) || typeof ev.timestamp !== 'string')
      return { accept: false, reason: 'invalid-event' };
    if (ev.venue !== this.expected.venue || ev.table !== this.expected.table || ev.provider !== this.expected.provider)
      return { accept: false, reason: 'wrong-source' };
    if (this.settled.has(ev.roundId)) return { accept: false, reason: 'already-settled' };
    if (!Array.isArray(ev.dice) || !isValidDice(ev.dice as number[])) return { accept: false, reason: 'bad-dice' };
    const ts = Date.parse(ev.timestamp);
    if (Number.isNaN(ts)) return { accept: false, reason: 'invalid-event' };
    if (ts > now + 5_000) return { accept: false, reason: 'future-timestamp' };
    if (now - ts > this.maxAgeMs) return { accept: false, reason: 'stale' };
    if (ev.seq <= this.lastSeq) return { accept: false, reason: ev.seq === this.lastSeq ? 'duplicate' : 'out-of-order' };
    if (!this.lockedAt.has(ev.roundId)) return { accept: false, reason: 'not-locked' };
    // A result stamped before bets were locked could have been known to the player: refuse.
    if (ts < this.lockedAt.get(ev.roundId)!) return { accept: false, reason: 'stale' };
    return { accept: true, dice: ev.dice as unknown as Dice, latencyMs: Math.max(0, now - ts) };
  }

  /** Call after a verdict.accept to commit. Throws on a second commit of the same round. */
  commit(roundId: string, seq: number): void {
    if (this.settled.has(roundId)) throw new Error('Round already settled');
    this.settled.add(roundId);
    this.lastSeq = seq;
  }

  /** Detect gaps in the sequence (missing rounds) given the next accepted seq. */
  missingBefore(seq: number): number { return this.lastSeq < 0 ? 0 : Math.max(0, seq - this.lastSeq - 1); }
}
