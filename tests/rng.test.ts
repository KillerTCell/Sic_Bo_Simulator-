import { describe, expect, it } from 'vitest';
import { CryptoRng, SeededRng, trialRng } from '../src/rng';
import { runBattery as battery } from '../src/rng/battery';
import { chiSquarePValue, mean, normalCdf, percentileSorted, stdDev, wilson } from '../src/rng/stats';
import { isTriple } from '../src/engine/core';

describe('statistics toolkit sanity (known reference values)', () => {
  it('chi-square p-values', () => {
    expect(chiSquarePValue(3.841459, 1)).toBeCloseTo(0.05, 4);
    expect(chiSquarePValue(18.307038, 10)).toBeCloseTo(0.05, 4);
    expect(chiSquarePValue(249.445, 215)).toBeCloseTo(0.05, 2); // df=215 5% critical ≈ 249.4
    expect(chiSquarePValue(0, 5)).toBe(1);
  });
  it('normal cdf, wilson, summaries', () => {
    expect(normalCdf(1.959964)).toBeCloseTo(0.975, 4);
    const [lo, hi] = wilson(50, 100);
    expect(lo).toBeCloseTo(0.4038, 3); expect(hi).toBeCloseTo(0.5962, 3);
    expect(mean([1, 2, 3, 4])).toBe(2.5);
    expect(stdDev([2, 4, 4, 4, 5, 5, 7, 9])).toBeCloseTo(2.138, 3);
    expect(percentileSorted([1, 2, 3, 4, 5], 50)).toBe(3);
  });
});

describe('seeded RNG', () => {
  it('is deterministic for the same seed and differs across seeds / trials', () => {
    const a = new SeededRng('abc'), b = new SeededRng('abc'), c = new SeededRng('abd');
    const sa = Array.from({ length: 50 }, () => a.die()).join('');
    expect(Array.from({ length: 50 }, () => b.die()).join('')).toBe(sa);
    expect(Array.from({ length: 50 }, () => c.die()).join('')).not.toBe(sa);
    expect(trialRng('s', 1).dice()).not.toEqual(trialRng('s', 2).dice());
    expect(trialRng('s', 7).dice()).toEqual(trialRng('s', 7).dice());
  });
  it('uniformInt stays in range for awkward moduli', () => {
    const r = new SeededRng('range');
    for (const n of [1, 2, 3, 6, 7, 216, 1000003]) for (let i = 0; i < 2000; i++) { const x = r.uniformInt(n); expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThan(n); }
  });
});

const N = 2_160_000; // 10,000 expected observations per outcome

describe('statistical validation of the seeded generator (fixed seeds ⇒ deterministic)', () => {
  for (const seed of ['validation-1', 'validation-2', 'validation-3', 'validation-4', 'validation-5']) {
    it(`seed ${seed}: joint(216), faces, per-die position, sums, triples, independence, autocorrelation`, () => {
      const r = battery(new SeededRng(seed), N);
      // With 5 seeds × ~9 tests, a 0.001 threshold gives ~4% chance of a spurious failure for a perfect generator;
      // seeds are fixed, so the outcome is deterministic and recorded in STATISTICAL_VALIDATION.md.
      expect(r.joint).toBeGreaterThan(0.001);
      expect(r.faces).toBeGreaterThan(0.001);
      r.perPosition.forEach((p) => expect(p).toBeGreaterThan(0.001));
      expect(r.sums).toBeGreaterThan(0.001);
      expect(r.triples).toBeGreaterThan(0.001);
      expect(r.independence).toBeGreaterThan(0.001);
      expect(Math.abs(r.autocorr)).toBeLessThan(4 / Math.sqrt(N));
    });
  }
  it('across 20 seeds the joint-outcome p-values look uniform (not systematically small or large)', () => {
    const ps = Array.from({ length: 20 }, (_, i) => battery(new SeededRng(`uniformity-${i}`), 432_000).joint);
    const below = ps.filter((p) => p < 0.05).length;
    expect(below).toBeLessThanOrEqual(5); // expected 1; P(>5) is < 0.001 under uniformity
    expect(mean(ps)).toBeGreaterThan(0.25); expect(mean(ps)).toBeLessThan(0.75);
  });
});

import { runExtendedBattery as extended } from '../src/rng/battery';
import type { DiceRng } from '../src/rng';
import type { Dice } from '../src/engine/types';

describe('extended battery: poker, gap, runs, coupon collector, grouped, sub-sequence, two-tailed', () => {
  for (const seed of ['ext-1', 'ext-2', 'ext-3', 'ext-4', 'ext-5']) {
    it(`seed ${seed}: every p-value is non-extreme in BOTH tails (rules out "too uniform" as well as "too lumpy")`, () => {
      const r = extended(new SeededRng(seed), 2_160_000);
      for (const k of ['poker', 'gap', 'runs', 'coupon', 'grouped', 'subsequence'] as const) {
        // two-tailed 1e-4: ~0.02% false-alarm chance per test for a perfect generator (6 tests × 5 fixed seeds)
        expect(r[k], k).toBeGreaterThan(1e-4); expect(r[k], k).toBeLessThan(1 - 1e-4);
      }
      expect(r.worstTail).toBeGreaterThan(1e-4);
    });
  }
  it('the CSPRNG passes the extended battery at a strict threshold', () => {
    const r = extended(new CryptoRng(), 1_080_000);
    for (const k of ['poker', 'gap', 'runs', 'coupon', 'grouped', 'subsequence'] as const) expect(r[k], k).toBeGreaterThan(1e-5);
  });

  // Negative controls: the tests must be able to FAIL. A battery that cannot detect a bad generator proves nothing.
  const wrap = (f: (inner: SeededRng) => Dice): DiceRng => { const inner = new SeededRng('control'); return { kind: 'seeded', uniformInt: (n) => inner.uniformInt(n), die: () => inner.die(), dice: () => f(inner) }; };
  it('detects a biased generator (six comes up 18% of the time)', () => {
    const biased = wrap((g) => [0, 1, 2].map(() => (g.uniformInt(100) < 18 ? 6 : g.uniformInt(5) + 1)) as unknown as Dice);
    const b = battery(biased, 216_000);
    expect(Math.min(b.faces, b.joint)).toBeLessThan(1e-6);
  });
  it('detects a correlated generator (a round repeats the previous round 10% of the time)', () => {
    let prev: Dice | null = null;
    const corr = wrap((g) => { const d: Dice = prev && g.uniformInt(10) === 0 ? prev : [g.die(), g.die(), g.die()] as unknown as Dice; prev = d; return d; });
    const r = extended(corr, 1_080_000);
    expect(Math.min(r.gap, r.subsequence, r.runs, r.coupon)).toBeLessThan(1e-3);
  });
  it('detects a "too uniform" generator that cycles through all 216 outcomes in order (two-tailed check)', () => {
    let i = 0;
    const cyc = wrap(() => { const k = i++ % 216; return [Math.floor(k / 36) + 1, Math.floor(k / 6) % 6 + 1, (k % 6) + 1] as unknown as Dice; });
    const b = battery(cyc, 216_000);
    expect(b.joint).toBeGreaterThan(0.999);                       // perfectly even ⇒ p ≈ 1, which a one-tailed test would accept
    expect(extended(cyc, 216_000).worstTail).toBeLessThan(1e-3);
  });
});

describe('statistical validation of the CSPRNG (non-deterministic)', () => {
  it('passes the same battery at a very strict threshold (false-failure chance ≈ 1e-5 per check)', () => {
    const r = battery(new CryptoRng(), 1_080_000);
    for (const p of [r.joint, r.faces, ...r.perPosition, r.sums, r.triples, r.independence]) expect(p).toBeGreaterThan(1e-5);
    expect(Math.abs(r.autocorr)).toBeLessThan(5 / Math.sqrt(1_080_000));
  });
  it('produces values in range', () => {
    const r = new CryptoRng();
    for (let i = 0; i < 10000; i++) { const d = r.die(); expect(d).toBeGreaterThanOrEqual(1); expect(d).toBeLessThanOrEqual(6); }
  });
});

describe('Monte Carlo convergence', () => {
  it('sample mean of an any-triple bet approaches the exact EV as N grows, within 4 standard errors', () => {
    const odds = 31, p = 6 / 216, exact = p * odds - (1 - p); // net per unit
    const r = new SeededRng('convergence');
    let sum = 0, sumSq = 0, n = 0;
    for (const target of [10_000, 100_000, 1_000_000, 4_000_000]) {
      while (n < target) { const m = isTriple(r.dice()) ? odds : -1; sum += m; sumSq += m * m; n++; }
      const mu = sum / n, se = Math.sqrt((sumSq / n - mu * mu) / n);
      expect(Math.abs(mu - exact)).toBeLessThan(4 * se);
    }
  });
});
