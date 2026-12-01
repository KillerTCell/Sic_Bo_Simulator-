// Benchmark: 1,000,000 independent sessions on a single thread (the browser splits this across workers). Run: npx vite-node scripts/bench-million.ts
import { simulateSync } from '../src/sim/summary';
import { PRESET_STRATEGIES } from '../src/strategy/presets';

for (const [id, rounds] of [['big-flat', 100], ['five-triples', 100], ['martingale-big', 100]] as const) {
  const strategy = PRESET_STRATEGIES.find((s) => s.id === id)!;
  const t0 = performance.now();
  const s = simulateSync({ profileId: 'qld-sch8a-electronic-diagram', strategy, startingCents: 10_000, rounds, lossLimitCents: null, profitTargetCents: null, maxStakeCents: null, trials: 1_000_000, seed: 'million' });
  console.log(`${id}: 1,000,000 sessions × ${rounds} rounds in ${((performance.now() - t0) / 1000).toFixed(1)}s single-thread; mean ending A$${(s.meanEndingCents / 100).toFixed(2)}, P(profit) ${(s.pProfitableSession.p * 100).toFixed(2)}%, P(exhausted) ${(s.pExhausted.p * 100).toFixed(2)}%, heap ${(process.memoryUsage().heapUsed / 1e6).toFixed(0)} MB`);
}
