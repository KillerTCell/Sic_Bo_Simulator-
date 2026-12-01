import { runTrials } from './engine';
import type { SimConfig } from '../strategy/types';

export interface WorkerRequest { cfg: SimConfig; from: number; to: number }
export type WorkerMessage =
  | { type: 'progress'; done: number }
  | { type: 'done'; arrays: ReturnType<typeof runTrials> }
  | { type: 'error'; message: string };

self.onmessage = (e: MessageEvent<WorkerRequest>) => {
  try {
    const { cfg, from, to } = e.data;
    const arrays = runTrials(cfg, from, to, (done) => (self as unknown as Worker).postMessage({ type: 'progress', done } satisfies WorkerMessage));
    const transfer = [arrays.ending.buffer, arrays.maxDrawdown.buffer, arrays.turnover.buffer, arrays.roundsPlayed.buffer, arrays.longestLoseStreak.buffer, arrays.endReason.buffer, arrays.doubled.buffer, arrays.anyWinRound.buffer, arrays.pathSum.buffer, arrays.checkpointRounds.buffer];
    (self as unknown as Worker).postMessage({ type: 'done', arrays } satisfies WorkerMessage, transfer);
  } catch (err) {
    (self as unknown as Worker).postMessage({ type: 'error', message: (err as Error).message } satisfies WorkerMessage);
  }
};
