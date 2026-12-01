import type { Bet, BetResult, Dice, PlayableProfile, Position, Settlement } from './types';

export const OUTCOME_COUNT = 216;

export function outcomeIndex(d: Dice): number {
  return (d[0] - 1) * 36 + (d[1] - 1) * 6 + (d[2] - 1);
}

export function outcomeFromIndex(i: number): Dice {
  return [Math.floor(i / 36) + 1, Math.floor(i / 6) % 6 + 1, (i % 6) + 1];
}

/** All 216 ordered outcomes, in index order. */
export const ALL_OUTCOMES: readonly Dice[] = Array.from({ length: OUTCOME_COUNT }, (_, i) => outcomeFromIndex(i));

export function isValidDice(d: readonly number[]): d is Dice {
  return d.length === 3 && d.every((v) => Number.isInteger(v) && v >= 1 && v <= 6);
}

export const isTriple = (d: Dice) => d[0] === d[1] && d[1] === d[2];
export const diceTotal = (d: Dice) => d[0] + d[1] + d[2];
const countFace = (d: Dice, f: number) => (d[0] === f ? 1 : 0) + (d[1] === f ? 1 : 0) + (d[2] === f ? 1 : 0);

export const FOUR_NUMBER_SETS: readonly (readonly number[])[] = [
  [1, 2, 3, 4],
  [2, 3, 4, 5],
  [2, 3, 5, 6],
  [3, 4, 5, 6],
];

const FACE_WORD = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'];

/** Every position the profile offers, in display order. */
export function buildPositions(profile: PlayableProfile): Position[] {
  const p: Position[] = [{ id: 'small', kind: 'small', label: 'Small (4–10)' }];
  if (profile.offered.oddEven) p.push({ id: 'odd', kind: 'odd', label: 'Odd' });
  for (let f = 1; f <= 6; f++) p.push({ id: `double-${f}`, kind: 'double', label: `Double ${FACE_WORD[f]}`, faces: [f] });
  p.push({ id: 'anyTriple', kind: 'anyTriple', label: 'Any Triple' });
  for (let f = 1; f <= 6; f++) p.push({ id: `triple-${f}`, kind: 'triple', label: `Triple ${FACE_WORD[f]}`, faces: [f] });
  if (profile.offered.oddEven) p.push({ id: 'even', kind: 'even', label: 'Even' });
  p.push({ id: 'big', kind: 'big', label: 'Big (11–17)' });
  for (let t = 4; t <= 17; t++) p.push({ id: `total-${t}`, kind: 'total', label: `Total ${t}`, total: t });
  for (let a = 1; a <= 5; a++)
    for (let b = a + 1; b <= 6; b++) p.push({ id: `pair-${a}-${b}`, kind: 'pair', label: `${a} & ${b}`, faces: [a, b] });
  for (let f = 1; f <= 6; f++) p.push({ id: `single-${f}`, kind: 'single', label: `Single ${FACE_WORD[f]}`, faces: [f] });
  if (profile.offered.fourNumber)
    for (const s of FOUR_NUMBER_SETS) p.push({ id: `four-${s.join('')}`, kind: 'four', label: `Four-number ${s.join('-')}`, faces: [...s] });
  return p;
}

/** Net odds ("N to 1") if `pos` wins on `d` under `profile`, else 0. */
export function winningOdds(profile: PlayableProfile, pos: Position, d: Dice): number {
  const pay = profile.payouts;
  const total = diceTotal(d);
  const triple = isTriple(d);
  switch (pos.kind) {
    case 'small': return !triple && total >= 4 && total <= 10 ? pay.small : 0;
    case 'big': return !triple && total >= 11 && total <= 17 ? pay.big : 0;
    case 'odd': return !triple && total % 2 === 1 ? (pay.odd ?? 0) : 0;
    case 'even': return !triple && total % 2 === 0 ? (pay.even ?? 0) : 0;
    case 'anyTriple': return triple ? pay.anyTriple : 0;
    case 'triple': return triple && d[0] === pos.faces![0] ? pay.triple : 0;
    case 'double': {
      const c = countFace(d, pos.faces![0]!);
      return c === 2 || (c === 3 && profile.doubleRule.tripleCountsAsDouble) ? pay.double : 0;
    }
    case 'total': return total === pos.total ? (pay.total[String(pos.total)] ?? 0) : 0;
    case 'pair': return countFace(d, pos.faces![0]!) > 0 && countFace(d, pos.faces![1]!) > 0 ? pay.pair : 0;
    case 'single': {
      const c = countFace(d, pos.faces![0]!);
      return c === 0 ? 0 : pay.single[String(c) as '1' | '2' | '3'];
    }
    case 'four': {
      const set = pos.faces!;
      const distinct = d[0] !== d[1] && d[1] !== d[2] && d[0] !== d[2];
      return distinct && d.every((x) => set.includes(x)) ? (pay.fourNumber ?? 0) : 0;
    }
  }
}

export interface PayTable {
  positions: Position[];
  index: Map<string, number>;
  /** mult[pos*216 + outcome] = net odds if win else -1 (units of stake). */
  mult: Int16Array;
}

const tableCache = new WeakMap<PlayableProfile, PayTable>();

export function buildPayTable(profile: PlayableProfile): PayTable {
  const hit = tableCache.get(profile);
  if (hit) return hit;
  const positions = buildPositions(profile);
  const mult = new Int16Array(positions.length * OUTCOME_COUNT);
  positions.forEach((pos, pi) => {
    for (let o = 0; o < OUTCOME_COUNT; o++) {
      const odds = winningOdds(profile, pos, ALL_OUTCOMES[o]!);
      mult[pi * OUTCOME_COUNT + o] = odds > 0 ? odds : -1;
    }
  });
  const t = { positions, index: new Map(positions.map((p, i) => [p.id, i])), mult };
  tableCache.set(profile, t);
  return t;
}

/** Settle bets against a result. Integer cents; odds are integers so no rounding exists. */
export function settleRound(profile: PlayableProfile, bets: readonly Bet[], d: Dice): Settlement {
  if (!isValidDice(d)) throw new Error(`Invalid dice: ${JSON.stringify(d)}`);
  const t = buildPayTable(profile);
  const o = outcomeIndex(d);
  const results: BetResult[] = bets.map((b) => {
    const pi = t.index.get(b.positionId);
    if (pi === undefined) throw new Error(`Position ${b.positionId} is not offered by ${profile.id}`);
    if (!Number.isInteger(b.amountCents) || b.amountCents <= 0) throw new Error(`Invalid wager amount: ${b.amountCents}`);
    const m = t.mult[pi * OUTCOME_COUNT + o]!;
    const won = m > 0;
    return {
      positionId: b.positionId,
      amountCents: b.amountCents,
      won,
      oddsApplied: won ? m : 0,
      netCents: won ? b.amountCents * m : -b.amountCents,
      grossReturnCents: won ? b.amountCents * (m + 1) : 0,
    };
  });
  const totalStakeCents = results.reduce((s, r) => s + r.amountCents, 0);
  const grossReturnCents = results.reduce((s, r) => s + r.grossReturnCents, 0);
  return {
    results,
    totalStakeCents,
    grossReturnCents,
    netCents: grossReturnCents - totalStakeCents,
    winningPositionIds: [...new Set(results.filter((r) => r.won).map((r) => r.positionId))],
    void: false,
  };
}

/** "No spin" round: stakes are returned, nothing is won or lost. */
export function voidRound(bets: readonly Bet[]): Settlement {
  const total = bets.reduce((s, b) => s + b.amountCents, 0);
  return {
    results: bets.map((b) => ({ positionId: b.positionId, amountCents: b.amountCents, won: false, oddsApplied: 0, netCents: 0, grossReturnCents: b.amountCents })),
    totalStakeCents: total,
    grossReturnCents: total,
    netCents: 0,
    winningPositionIds: [],
    void: true,
  };
}

export function mergeBets(bets: readonly Bet[]): Bet[] {
  const m = new Map<string, number>();
  for (const b of bets) m.set(b.positionId, (m.get(b.positionId) ?? 0) + b.amountCents);
  return [...m].map(([positionId, amountCents]) => ({ positionId, amountCents }));
}

export interface BetValidation { ok: boolean; error?: string }

/** Validate a merged bet list against profile limits and an available balance. */
export function validateBets(profile: PlayableProfile, bets: readonly Bet[], availableCents: number): BetValidation {
  const t = buildPayTable(profile);
  let total = 0;
  for (const b of mergeBets(bets)) {
    if (!t.index.has(b.positionId)) return { ok: false, error: `${b.positionId} is not offered in this profile.` };
    if (!Number.isInteger(b.amountCents) || b.amountCents <= 0) return { ok: false, error: 'Wager amounts must be positive whole cents.' };
    if (b.amountCents < profile.limits.minBetCents) return { ok: false, error: `Minimum wager per position is ${(profile.limits.minBetCents / 100).toFixed(2)}.` };
    if (b.amountCents > profile.limits.maxBetCents) return { ok: false, error: `Maximum wager per position is ${(profile.limits.maxBetCents / 100).toFixed(2)}.` };
    total += b.amountCents;
  }
  if (profile.limits.maxRoundTotalCents !== null && total > profile.limits.maxRoundTotalCents) return { ok: false, error: `Maximum total wager per round is ${(profile.limits.maxRoundTotalCents / 100).toFixed(2)}.` };
  if (total > availableCents) return { ok: false, error: 'Total wager exceeds available virtual balance.' };
  return { ok: true };
}
