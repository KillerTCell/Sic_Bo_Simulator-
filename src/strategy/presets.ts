import type { Strategy } from './types';

const flat = (positionIds: string[], cents = 100) => positionIds.map((positionId) => ({ positionId, amountCents: cents }));
const none = { type: 'none' as const, maxSteps: 0 };

/**
 * Editable starting points. The user's earlier research report was NOT supplied to this project, so these are
 * generic implementations of the strategy families named in the brief — not claims about any report's contents.
 */
export const PRESET_STRATEGIES: Strategy[] = [
  { id: 'five-triples', name: 'Five specific triples, A$1 each', kind: 'fixed', allocation: flat(['triple-1', 'triple-2', 'triple-3', 'triple-4', 'triple-5']), progression: none },
  { id: 'six-triples', name: 'Six specific triples, A$1 each', kind: 'fixed', allocation: flat(['triple-1', 'triple-2', 'triple-3', 'triple-4', 'triple-5', 'triple-6']), progression: none },
  {
    id: 'six-mixed-a6', name: 'Six different positions, A$6 total', kind: 'fixed',
    description: 'Any Triple, Total 4, Total 17, Double Six, Pair 1&6, Single One — A$1 each.',
    allocation: flat(['anyTriple', 'total-4', 'total-17', 'double-6', 'pair-1-6', 'single-1']), progression: none,
  },
  { id: 'any-triple', name: 'Any Triple, A$1', kind: 'fixed', allocation: flat(['anyTriple']), progression: none },
  { id: 'big-flat', name: 'Big, A$1 flat', kind: 'fixed', allocation: flat(['big']), progression: none },
  { id: 'small-flat', name: 'Small, A$1 flat', kind: 'fixed', allocation: flat(['small']), progression: none },
  { id: 'big-1pct', name: 'Big, 1% of bankroll (fixed percentage)', kind: 'percent', percentOfBankroll: 1, allocation: [{ positionId: 'big', amountCents: 0 }], progression: none },
  {
    id: 'mixed-payout', name: 'Mixed payout: Big A$4 + Any Triple A$1 + Total 10 A$1', kind: 'fixed',
    allocation: [{ positionId: 'big', amountCents: 400 }, { positionId: 'anyTriple', amountCents: 100 }, { positionId: 'total-10', amountCents: 100 }], progression: none,
  },
  { id: 'martingale-big', name: 'Martingale on Big (base A$1, max 6 doublings)', kind: 'fixed', allocation: flat(['big']), progression: { type: 'martingale', maxSteps: 6 } },
  { id: 'dalembert-big', name: "D'Alembert on Big (base A$1)", kind: 'fixed', allocation: flat(['big']), progression: { type: 'dalembert', maxSteps: 10 } },
  { id: 'fibonacci-big', name: 'Fibonacci on Big (base A$1)', kind: 'fixed', allocation: flat(['big']), progression: { type: 'fibonacci', maxSteps: 12 } },
  { id: 'paroli-big', name: 'Reverse Martingale (Paroli) on Big, 3 steps', kind: 'fixed', allocation: flat(['big']), progression: { type: 'reverse-martingale', maxSteps: 3 } },
];

export function newCustomStrategy(): Strategy {
  return { id: `custom-${Date.now().toString(36)}`, name: 'Custom allocation', kind: 'fixed', allocation: flat(['big', 'anyTriple']), progression: none };
}
