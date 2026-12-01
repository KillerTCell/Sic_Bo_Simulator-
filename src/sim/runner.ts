import { mergeTrialArrays, type TrialArrays } from './engine';
import { summarize, type SimSummary } from './summary';
import type { SimConfig } from '../strategy/types';
import type { WorkerMessage, WorkerRequest } from './worker';

export interface RunOptions {
  onProgress?: (fraction: number) => void;
  signal?: AbortSignal;
  workers?: number;
}

/** Runs the Monte Carlo in Web Workers so the UI thread never blocks. Cancel via AbortSignal. */
export function runSimulation(cfg: SimConfig, opts: RunOptions = {}): Promise<SimSummary> {
  const t0 = performance.now();
  const hw = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4;
  const W = Math.max(1, Math.min(opts.workers ?? Math.max(1, hw - 1), 8, cfg.trials));
  const per = Math.ceil(cfg.trials / W);
  const ranges: [number, number][] = [];
  for (let from = 0; from < cfg.trials; from += per) ranges.push([from, Math.min(cfg.trials, from + per)]);

  return new Promise<SimSummary>((resolve, reject) => {
    const workers: Worker[] = [];
    const done = new Array<number>(ranges.length).fill(0);
    const results: TrialArrays[] = [];
    const killAll = () => workers.forEach((w) => w.terminate());
    const onAbort = () => { killAll(); reject(new DOMException('Simulation cancelled', 'AbortError')); };
    if (opts.signal?.aborted) return onAbort();
    opts.signal?.addEventListener('abort', onAbort, { once: true });

    ranges.forEach(([from, to], i) => {
      const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
      workers.push(w);
      w.onmessage = (e: MessageEvent<WorkerMessage>) => {
        const m = e.data;
        if (m.type === 'progress') {
          done[i] = m.done;
          opts.onProgress?.(done.reduce((a, b) => a + b, 0) / cfg.trials);
        } else if (m.type === 'done') {
          results.push(m.arrays); done[i] = to - from; w.terminate();
          opts.onProgress?.(done.reduce((a, b) => a + b, 0) / cfg.trials);
          if (results.length === ranges.length) {
            opts.signal?.removeEventListener('abort', onAbort);
            resolve(summarize(cfg, mergeTrialArrays(results), performance.now() - t0, W));
          }
        } else { killAll(); reject(new Error(m.message)); }
      };
      w.onerror = (ev) => { killAll(); reject(new Error(ev.message || 'Worker failed')); };
      w.postMessage({ cfg, from, to } satisfies WorkerRequest);
    });
  });
}
