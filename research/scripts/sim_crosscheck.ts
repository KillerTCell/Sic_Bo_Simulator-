// Read-only use of the application's simulator: runs fixed-seed backtests and writes their outputs to JSON
// so verify_math.py can compare them with exact dynamic-programming results. Does not modify the application.
// Run from the project root:  npx vite-node research/scripts/sim_crosscheck.ts
import { writeFileSync } from 'node:fs';
import { simulateSync } from '../../src/sim/summary';
import { PRESET_STRATEGIES } from '../../src/strategy/presets';

const cases: [string, string, number][] = [
  ['qld-sch8a-electronic-diagram', 'five-triples', 100],
  ['qld-sch8a-electronic-diagram', 'six-triples', 100],
  ['qld-sch8a-electronic-diagram', 'six-mixed-a6', 100],
  ['qld-sch8a-electronic-diagram', 'any-triple', 100],
  ['qld-sch8a-electronic-diagram', 'big-flat', 100],
  ['qld-sch8a-electronic-clause', 'five-triples', 100],
  ['qld-sch8a-electronic-clause', 'six-triples', 100],
];
const out = cases.map(([profileId, id, rounds]) => {
  const strategy = PRESET_STRATEGIES.find((s) => s.id === id)!;
  const s = simulateSync({ profileId, strategy, startingCents: 10_000, rounds, lossLimitCents: null, profitTargetCents: null, maxStakeCents: null, trials: 1_000_000, seed: 'research-crosscheck-1' });
  return {
    profileId, strategy: id, rounds, trials: s.trials, seed: 'research-crosscheck-1',
    mean_ending: s.meanEndingCents / 100, p_profitable: s.pProfitableSession.p, p_any_win: s.pAtLeastOneWinningRound.p,
    p_cannot_fund: s.pExhausted.p, p_double: s.pDoubled.p, sd_ending: s.sdEndingCents / 100,
  };
});
writeFileSync('research/verification/simulator_outputs.json', JSON.stringify(out, null, 1));
console.log(`wrote ${out.length} simulator cases`);
