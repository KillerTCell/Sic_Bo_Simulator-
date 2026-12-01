import { diceTotal } from '../engine/core';
import type { Session } from './session';

const esc = (v: string | number | boolean) => { const s = String(v); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

/** One row per round, with the session's data-source label on every row so exports cannot be mistaken for live data. */
export function sessionsToCsv(sessions: readonly Session[]): string {
  const head = ['session_id', 'started_at', 'ended_at', 'rules_profile', 'profile_version', 'data_source', 'data_label', 'retrospective', 'strategy', 'starting_cents', 'final_cents',
    'round', 'placed_at', 'dice1', 'dice2', 'dice3', 'total', 'void', 'wagers', 'stake_cents', 'gross_return_cents', 'net_cents', 'balance_after_cents', 'winning_positions', 'external_round_id', 'result_timestamp', 'notes'];
  const rows: string[] = [head.join(',')];
  for (const s of sessions) {
    if (!s.rounds.length) rows.push([s.id, s.startedAt, s.endedAt ?? '', s.profileId, s.profileVersion, s.mode, s.dataLabel, s.retrospective, s.strategy ?? '', s.startingCents, s.balanceCents].map(esc).join(','));
    for (const r of s.rounds) {
      rows.push([
        s.id, s.startedAt, s.endedAt ?? '', s.profileId, s.profileVersion, s.mode, s.dataLabel, s.retrospective, s.strategy ?? '', s.startingCents, s.balanceCents,
        r.roundNo, r.placedAt, r.dice?.[0] ?? '', r.dice?.[1] ?? '', r.dice?.[2] ?? '', r.dice ? diceTotal(r.dice) : '', r.settlement.void,
        r.bets.map((b) => `${b.positionId}:${b.amountCents}`).join(';'), r.settlement.totalStakeCents, r.settlement.grossReturnCents, r.settlement.netCents,
        r.balanceAfterCents, r.settlement.winningPositionIds.join(';'), r.meta.roundId ?? '', r.meta.resultTimestamp ?? '', r.meta.note ?? '',
      ].map(esc).join(','));
    }
  }
  return rows.join('\n') + '\n';
}

export const sessionsToJson = (sessions: readonly Session[]) => JSON.stringify({ exportedAt: new Date().toISOString(), note: 'All money is virtual. Check each session’s dataLabel for provenance.', sessions }, null, 2);
