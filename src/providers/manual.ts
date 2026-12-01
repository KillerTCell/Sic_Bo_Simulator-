import { isValidDice, diceTotal } from '../engine/core';
import type { Dice } from '../engine/types';

export interface ManualObservation {
  id: string;
  recordedAt: string;
  observedAt: string;
  casino: string;
  gameProfile: string;
  table: string;
  dice: Dice;
  notes: string;
}

export function validateManualEntry(input: {
  d1: string; d2: string; d3: string; observedAt: string; casino: string; gameProfile: string; table?: string; notes?: string;
}): { ok: true; value: Omit<ManualObservation, 'id' | 'recordedAt'> } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  const dv = [input.d1, input.d2, input.d3].map((x) => (/^[1-6]$/.test(x.trim()) ? Number(x) : NaN));
  if (!isValidDice(dv)) errors.push('Each die must be a whole number from 1 to 6.');
  const t = Date.parse(input.observedAt);
  if (Number.isNaN(t)) errors.push('Enter the date and time of the observation.');
  else if (t > Date.now() + 60_000) errors.push('Observation time cannot be in the future.');
  if (!input.casino.trim()) errors.push('Casino / venue is required.');
  if (!input.gameProfile.trim()) errors.push('Game profile is required.');
  if (errors.length) return { ok: false, errors };
  return {
    ok: true,
    value: {
      observedAt: new Date(t).toISOString(), casino: input.casino.trim(), gameProfile: input.gameProfile.trim(),
      table: (input.table ?? '').trim(), dice: dv as unknown as Dice, notes: (input.notes ?? '').trim(),
    },
  };
}

const esc = (s: string) => (/[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

export function manualToCsv(rows: readonly ManualObservation[]): string {
  const head = 'roundId,timestamp,casino,gameProfile,table,dice1,dice2,dice3,total,dataSource,notes';
  const body = rows.map((r) => [r.id, r.observedAt, r.casino, r.gameProfile, r.table, r.dice[0], r.dice[1], r.dice[2], diceTotal(r.dice), 'manual observation (user-entered)', r.notes].map((x) => esc(String(x))).join(','));
  return [head, ...body].join('\n') + '\n';
}
