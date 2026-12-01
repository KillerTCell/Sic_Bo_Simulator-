import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { exactFlatSession, roundDistribution } from '../src/engine/exact';
import { positionStats } from '../src/engine/probability';
import { PLAYABLE_PROFILES, getPlayable } from '../src/rules';
import { PRESET_STRATEGIES } from '../src/strategy/presets';
import { simulateSync } from '../src/sim/summary';

// Values produced by the independent Python implementation (research/verification/math_verification.json).
const py = JSON.parse(readFileSync(new URL('../research/verification/math_verification.json', import.meta.url), 'utf8'));
const KEYS: Record<string, string> = { 'five-triples': 'five_specific_triples_A$1', 'six-triples': 'six_specific_triples_A$1', 'any-triple': 'any_triple_A$1', 'big-flat': 'big_A$1' };
const slipOf = (id: string) => PRESET_STRATEGIES.find((s) => s.id === id)!.allocation.map((a) => ({ positionId: a.positionId, amountCents: a.amountCents }));

describe('exact session calculator (TypeScript) equals the independent Python dynamic programme', () => {
  const cases: [string, string, string][] = [['star-goldcoast-sic-bo-table', 'venue_table_guide_180_11', 'five-triples'], ['star-goldcoast-sic-bo-table', 'venue_table_guide_180_11', 'six-triples'], ['star-goldcoast-sic-bo-table', 'venue_table_guide_180_11', 'any-triple'], ['star-goldcoast-sic-bo-table', 'venue_table_guide_180_11', 'big-flat'],
    ['qld-sch8a-electronic-clause', 'electronic_clause_190_12', 'five-triples'], ['qld-sch8a-electronic-clause', 'electronic_clause_190_12', 'six-triples']];
  for (const [profileId, pyKey, strat] of cases) for (const rounds of [20, 50, 100, 200]) {
    it(`${profileId} · ${strat} · ${rounds} rounds`, () => {
      const r = exactFlatSession(getPlayable(profileId), slipOf(strat), 10_000, rounds);
      if (!r.ok) throw new Error(r.error);
      const e = py.strategies[pyKey][KEYS[strat]!][`rounds_${rounds}`];
      expect(r.meanEndingCents / 100).toBeCloseTo(e.mean_ending, 6);
      expect(r.pProfitable).toBeCloseTo(e.p_profitable, 9);
      expect(r.pCannotFund).toBeCloseTo(e.p_cannot_fund, 9);
      expect(r.pAtLeastOneWinningRound).toBeCloseTo(e.p_any_winning_round, 9);
      expect(r.pDoubled).toBeCloseTo(e.p_double, 9);
    });
  }
  it('rejects empty slips, bad round counts, and oversized calculations instead of freezing', () => {
    const p = getPlayable('star-goldcoast-sic-bo-table');
    expect(exactFlatSession(p, [], 10_000, 10).ok).toBe(false);
    expect(exactFlatSession(p, slipOf('big-flat'), 10_000, 0).ok).toBe(false);
    expect(exactFlatSession(p, slipOf('big-flat'), 10_000, 5000).ok).toBe(false);
    const big = exactFlatSession(p, slipOf('six-triples'), 10_000_000, 2000);   // huge bankroll, many rounds -> state explosion guard
    expect(big.ok === false || big.states > 0).toBe(true);
  });
});

describe('exact results validate the Monte Carlo engine (same engine as interactive play)', () => {
  it('flat plans: MC mean/probabilities within 4 standard errors of the exact DP, for each verified profile', () => {
    for (const profileId of ['star-goldcoast-sic-bo-table', 'star-brisbane-sic-bo-table', 'star-goldcoast-lucky-sic-bo']) {
      for (const id of ['five-triples', 'any-triple', 'big-flat']) {
        const strategy = PRESET_STRATEGIES.find((s) => s.id === id)!;
        const ex = exactFlatSession(getPlayable(profileId), slipOf(id), 10_000, 60); if (!ex.ok) throw new Error(ex.error);
        const sim = simulateSync({ profileId, strategy, startingCents: 10_000, rounds: 60, lossLimitCents: null, profitTargetCents: null, maxStakeCents: null, trials: 100_000, seed: `exact-${profileId}-${id}` });
        const se = sim.sdEndingCents / Math.sqrt(sim.trials);
        expect(Math.abs(sim.meanEndingCents - ex.meanEndingCents), `${profileId}/${id} mean`).toBeLessThan(4 * se);
        for (const [k, p, q] of [['profit', sim.pProfitableSession.p, ex.pProfitable], ['cannot fund', sim.pExhausted.p, ex.pCannotFund], ['any win', sim.pAtLeastOneWinningRound.p, ex.pAtLeastOneWinningRound]] as const)
          expect(Math.abs(p - q), `${profileId}/${id} ${k}`).toBeLessThan(4 * Math.sqrt(Math.max(q * (1 - q), 1e-9) / sim.trials) + 1e-6);
      }
    }
  });
});

describe('per-position statistics: exact variance, gross/net, EV against closed forms (every playable profile)', () => {
  it('variance, standard deviation, gross and net per unit', () => {
    for (const profile of PLAYABLE_PROFILES) {
      const s = new Map(positionStats(profile).map((x) => [x.position.id, x]));
      const big = s.get('big')!; // m = +1 (105/216), −1 (111/216)
      expect(big.variance).toBeCloseTo(1 - (-6 / 216) ** 2, 12);
      const any = s.get('anyTriple')!, o = profile.payouts.anyTriple;
      const eAny = (6 * o - 210) / 216, e2 = (6 * o * o + 210) / 216;
      expect(any.variance).toBeCloseTo(e2 - eAny * eAny, 10); expect(any.stdDev).toBeCloseTo(Math.sqrt(e2 - eAny * eAny), 10);
      expect(any.netIfWin).toBe(o); expect(any.grossIfWin).toBe(o + 1);
      const tr = s.get('triple-4')!; expect(tr.netIfWin).toBe(profile.payouts.triple); expect(tr.grossIfWin).toBe(profile.payouts.triple + 1);
      for (const x of s.values()) { expect(x.variance).toBeGreaterThan(0); expect(x.sumSq).toBeGreaterThanOrEqual(x.winCount); }
    }
  });
  it('round distribution probabilities sum to exactly 1 and its mean equals the sum of per-position EVs', () => {
    const p = getPlayable('star-goldcoast-sic-bo-table');
    const slip = [{ positionId: 'big', amountCents: 500 }, { positionId: 'anyTriple', amountCents: 100 }, { positionId: 'total-10', amountCents: 100 }, { positionId: 'single-3', amountCents: 200 }];
    const d = roundDistribution(p, slip);
    expect([...d.values()].reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
    const mean = [...d].reduce((a, [n, q]) => a + n * q, 0);
    const st = new Map(positionStats(p).map((x) => [x.position.id, x]));
    expect(mean).toBeCloseTo(slip.reduce((a, b) => a + b.amountCents * st.get(b.positionId)!.evPerUnit, 0), 8);
  });
});
