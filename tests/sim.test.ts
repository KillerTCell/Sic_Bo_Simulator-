import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { simulateSync } from '../src/sim/summary';
import { runTrials, END } from '../src/sim/engine';
import { trialRng } from '../src/rng';
import { settleRound, buildPayTable, OUTCOME_COUNT } from '../src/engine/core';
import { exactNetDistribution, positionStats } from '../src/engine/probability';
import { getPlayable } from '../src/rules';
import { PRESET_STRATEGIES } from '../src/strategy/presets';
import { validateSimConfig, type SimConfig, type Strategy } from '../src/strategy/types';

const PROFILE = 'qld-sch8a-electronic-diagram';
const preset = (id: string): Strategy => structuredClone(PRESET_STRATEGIES.find((s) => s.id === id)!);
const cfg = (strategy: Strategy, o: Partial<SimConfig> = {}): SimConfig => ({
  profileId: PROFILE, strategy, startingCents: 10_000, rounds: 50, lossLimitCents: null, profitTargetCents: null, maxStakeCents: null, trials: 2000, seed: 'unit', ...o,
});

describe('reproducibility', () => {
  it('same seed ⇒ identical results; different seed ⇒ different', () => {
    const c = cfg(preset('big-flat'));
    const a = simulateSync(c), b = simulateSync(c), d = simulateSync({ ...c, seed: 'other' });
    expect(a.meanEndingCents).toBe(b.meanEndingCents);
    expect(a.netPctiles).toEqual(b.netPctiles);
    expect(a.histogram).toEqual(b.histogram);
    expect(d.meanEndingCents).not.toBe(a.meanEndingCents);
  });
  it('results do not depend on how trials are split across workers/chunks', () => {
    const c = cfg(preset('martingale-big'), { trials: 3001 });
    const one = simulateSync(c, 1), many = simulateSync(c, 7);
    expect(many.meanEndingCents).toBe(one.meanEndingCents);
    expect(many.sdEndingCents).toBe(one.sdEndingCents);
    expect(many.pExhausted.count).toBe(one.pExhausted.count);
    expect(many.path.meanBankrollCents).toEqual(one.path.meanBankrollCents);
  });
});

/** Independent reference: plain loop using the real settlement engine and the same per-trial RNG stream. */
function reference(c: SimConfig, trial: number): number {
  const profile = getPlayable(c.profileId);
  const rng = trialRng(c.seed, trial);
  const s = c.strategy;
  let bal = c.startingCents, step = 0;
  const fib = [1, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144, 233];
  for (let r = 0; r < c.rounds; r++) {
    let m = 1;
    if (s.progression.type === 'martingale' || s.progression.type === 'reverse-martingale') m = 2 ** step;
    if (s.progression.type === 'dalembert') m = 1 + step;
    if (s.progression.type === 'fibonacci') m = fib[step]!;
    const bets = s.allocation.map((a) => ({ positionId: a.positionId, amountCents: a.amountCents * m }));
    const total = bets.reduce((t, b) => t + b.amountCents, 0);
    if (total > bal) break;
    const st = settleRound(profile, bets, rng.dice());
    bal += st.netCents;
    const p = s.progression;
    if (p.type === 'martingale') step = st.netCents < 0 ? Math.min(step + 1, p.maxSteps) : st.netCents > 0 ? 0 : step;
    if (p.type === 'reverse-martingale') step = st.netCents > 0 ? (step + 1 > p.maxSteps ? 0 : step + 1) : st.netCents < 0 ? 0 : step;
    if (p.type === 'dalembert') step = st.netCents < 0 ? Math.min(step + 1, p.maxSteps) : st.netCents > 0 ? Math.max(0, step - 1) : step;
    if (p.type === 'fibonacci') step = st.netCents < 0 ? Math.min(step + 1, p.maxSteps) : st.netCents > 0 ? Math.max(0, step - 2) : step;
  }
  return bal;
}

describe('fast engine matches an independent reference simulator trial-by-trial', () => {
  for (const id of ['five-triples', 'six-mixed-a6', 'any-triple', 'big-flat', 'mixed-payout', 'martingale-big', 'dalembert-big', 'fibonacci-big', 'paroli-big']) {
    it(id, () => {
      const c = cfg(preset(id), { startingCents: 3_000, rounds: 60, trials: 150 });
      const a = runTrials(c, 0, c.trials);
      for (let t = 0; t < c.trials; t++) expect(a.ending[t], `${id} trial ${t}`).toBe(reference(c, t));
    });
  }
});

describe('Monte Carlo vs exact probability', () => {
  it('Any Triple A$1 × 40 rounds (no stops): mean, P(profitable session), P(≥1 winning round) match exact values', () => {
    const profile = getPlayable(PROFILE);
    const t = buildPayTable(profile);
    const base = t.index.get('anyTriple')! * OUTCOME_COUNT;
    const R = 40; // one 31:1 win nets 31 − 39 < 0 here, so "≥1 win" ≠ "profitable"
    const dist = exactNetDistribution(t.mult, base, R); // keys: net units (A$1 each)
    let exactMean = 0, exactProfit = 0;
    for (const [u, p] of dist) { exactMean += u * 100 * p; if (u > 0) exactProfit += p; }
    const exactAtLeastOne = 1 - Math.pow(35 / 36, R);
    const c = cfg(preset('any-triple'), { startingCents: 100_000, rounds: R, trials: 200_000, seed: 'exact-check' });
    const s = simulateSync(c);
    const se = s.sdEndingCents / Math.sqrt(s.trials);
    expect(Math.abs(s.meanEndingCents - 100_000 - exactMean)).toBeLessThan(4 * se);
    expect(Math.abs(s.pProfitableSession.p - exactProfit)).toBeLessThan(4 * Math.sqrt((exactProfit * (1 - exactProfit)) / s.trials));
    expect(Math.abs(s.pAtLeastOneWinningRound.p - exactAtLeastOne)).toBeLessThan(4 * Math.sqrt((exactAtLeastOne * (1 - exactAtLeastOne)) / s.trials));
    // the two probabilities are genuinely different quantities
    expect(exactAtLeastOne - exactProfit).toBeGreaterThan(0.05);
    expect(s.pProfitableSession.p).toBeLessThan(s.pAtLeastOneWinningRound.p);
    // theoretical expected net per round matches the closed form
    const ev = positionStats(profile).find((x) => x.position.id === 'anyTriple')!.evPerUnit * 100;
    expect(s.theoretical.evPerRoundCents).toBeCloseTo(ev, 10);
    expect(s.theoretical.meanNetIfNoStopsCents).toBeCloseTo(R * ev, 8);
  });

  it('Five triples A$1: simulated mean net converges to rounds × exact EV', () => {
    const c = cfg(preset('five-triples'), { startingCents: 1_000_000, rounds: 30, trials: 100_000, seed: 'five' });
    const s = simulateSync(c);
    const se = s.sdEndingCents / Math.sqrt(s.trials);
    expect(Math.abs(s.meanEndingCents - c.startingCents - s.theoretical.meanNetIfNoStopsCents!)).toBeLessThan(4 * se);
  });

  it('1-round Big A$1: P(win)=105/216 exactly within CI; Wilson CI covers it', () => {
    const s = simulateSync(cfg(preset('big-flat'), { rounds: 1, trials: 100_000, seed: 'big1' }));
    expect(s.pProfitableSession.lo).toBeLessThanOrEqual(105 / 216);
    expect(s.pProfitableSession.hi).toBeGreaterThanOrEqual(105 / 216);
  });
});

describe('stop rules, caps and funding', () => {
  it('loss limit and profit target stop the session; ending never below start − limit − one round max loss', () => {
    const c = cfg(preset('five-triples'), { lossLimitCents: 2_000, profitTargetCents: 5_000, rounds: 500, trials: 3000 });
    const a = runTrials(c, 0, c.trials);
    let hitLoss = 0, hitTarget = 0;
    for (let i = 0; i < c.trials; i++) {
      if (a.endReason[i] === END.LOSS_LIMIT) { hitLoss++; expect(a.ending[i]! - c.startingCents).toBeLessThanOrEqual(-2_000); expect(a.ending[i]!).toBeGreaterThanOrEqual(c.startingCents - 2_000 - 500); }
      if (a.endReason[i] === END.PROFIT_TARGET) { hitTarget++; expect(a.ending[i]! - c.startingCents).toBeGreaterThanOrEqual(5_000); }
    }
    expect(hitLoss).toBeGreaterThan(0);
    expect(hitTarget).toBeGreaterThan(0);
  });
  it('max stake caps the martingale', () => {
    const c = cfg(preset('martingale-big'), { maxStakeCents: 400, rounds: 200, trials: 500, startingCents: 100_000 });
    const a = runTrials(c, 0, c.trials);
    expect(a.turnover.every((t, i) => t <= 400 * a.roundsPlayed[i]!)).toBe(true);
  });
  it('martingale with a small bankroll ends with could-not-fund, never a negative balance', () => {
    const s = simulateSync(cfg(preset('martingale-big'), { startingCents: 1_000, rounds: 300, trials: 5000 }));
    expect(s.pExhausted.p).toBeGreaterThan(0);
    const a = runTrials(cfg(preset('martingale-big'), { startingCents: 1_000, rounds: 300, trials: 5000 }), 0, 5000);
    expect(a.ending.every((x) => x >= 0)).toBe(true);
  });
  it('property: for random fixed strategies the balance is never negative and the stake never exceeds funds', () => {
    const profile = getPlayable(PROFILE);
    const ids = buildPayTable(profile).positions.map((p) => p.id);
    fc.assert(
      fc.property(
        fc.array(fc.record({ i: fc.integer({ min: 0, max: ids.length - 1 }), a: fc.integer({ min: 1, max: 20 }) }), { minLength: 1, maxLength: 6 }),
        fc.constantFrom('none', 'martingale', 'dalembert', 'fibonacci', 'reverse-martingale'),
        fc.integer({ min: 200, max: 5_000 }),
        (raw, type, bankroll) => {
          const seen = new Set<string>();
          const allocation = raw.filter((r) => !seen.has(ids[r.i]!) && seen.add(ids[r.i]!)).map((r) => ({ positionId: ids[r.i]!, amountCents: r.a * 100 }));
          if (allocation.reduce((t, a) => t + a.amountCents, 0) > bankroll) return;
          const strategy: Strategy = { id: 'p', name: 'p', kind: 'fixed', allocation, progression: { type: type as Strategy['progression']['type'], maxSteps: 5 } };
          const c = cfg(strategy, { startingCents: bankroll, rounds: 40, trials: 60, seed: 'prop' });
          expect(validateSimConfig(profile, c)).toEqual([]);
          const a = runTrials(c, 0, 60);
          for (let t = 0; t < 60; t++) { expect(a.ending[t]!).toBeGreaterThanOrEqual(0); expect(a.maxDrawdown[t]!).toBeLessThanOrEqual(c.startingCents + 10_000_000); }
        },
      ),
      { numRuns: 40 },
    );
  });
});

describe('summary fields', () => {
  it('reports percentiles in order, CIs bracket the mean, drawdown ≥ 0, and survival curve is monotone', () => {
    const s = simulateSync(cfg(preset('martingale-big'), { startingCents: 5_000, rounds: 200, trials: 4000 }));
    const p = s.netPctiles;
    expect([p.p1, p.p5, p.p10, p.p25, p.p50, p.p75, p.p90, p.p95, p.p99].every((v, i, a) => i === 0 || v >= a[i - 1]!)).toBe(true);
    expect(s.meanEndingCI[0]).toBeLessThanOrEqual(s.meanEndingCents);
    expect(s.meanEndingCI[1]).toBeGreaterThanOrEqual(s.meanEndingCents);
    expect(s.maxDrawdown.meanCents).toBeGreaterThan(0);
    for (let i = 1; i < s.path.ruinFraction.length; i++) expect(s.path.ruinFraction[i]!).toBeGreaterThanOrEqual(s.path.ruinFraction[i - 1]!);
    expect(s.endReasons.reduce((t, r) => t + r.count, 0)).toBe(s.trials);
    expect(s.histogram.counts.reduce((a, b) => a + b, 0)).toBe(s.trials);
  });
  it('validateSimConfig rejects unsafe or inconsistent configs', () => {
    const profile = getPlayable(PROFILE);
    const bad = (o: Partial<SimConfig>) => validateSimConfig(profile, cfg(preset('big-flat'), o)).length > 0;
    expect(bad({ trials: 0 })).toBe(true);
    expect(bad({ trials: 1_000_001 })).toBe(true);
    expect(bad({ rounds: 0 })).toBe(true);
    expect(bad({ startingCents: 50 })).toBe(true);
    expect(bad({ seed: ' ' })).toBe(true);
    expect(bad({ lossLimitCents: -5 })).toBe(true);
    expect(validateSimConfig(profile, cfg({ ...preset('big-flat'), allocation: [{ positionId: 'odd', amountCents: 100 }] })).length).toBeGreaterThan(0);
    expect(validateSimConfig(profile, cfg(preset('big-flat'))).length).toBe(0);
  });
});
