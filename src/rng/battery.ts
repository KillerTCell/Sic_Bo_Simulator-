import { diceTotal, isTriple, outcomeIndex } from '../engine/core';
import { sumDistribution } from '../engine/probability';
import type { Dice } from '../engine/types';
import type { DiceRng } from './index';
import { binomialZ, chiSquareGof, chiSquareIndependence, lag1Autocorrelation, normalCdf } from './stats';

export interface BatteryResult {
  rounds: number;
  /** Chi-square p-value over the 216 ordered outcomes (df 215). */
  joint: number;
  /** Chi-square p-value over pooled face frequencies (df 5). */
  faces: number;
  /** Per-die-position face frequency p-values (df 5 each). */
  perPosition: number[];
  /** Chi-square p-value of the sum distribution 3..18 (df 15). */
  sums: number;
  /** Two-sided z-test p-value of the triple frequency against 1/36. */
  triples: number;
  /** Chi-square independence p-value of die-1 of round t vs die-1 of round t+1 (df 25). */
  independence: number;
  /** Lag-1 autocorrelation of the round totals. */
  autocorr: number;
}

export interface ExtendedBatteryResult {
  rounds: number;
  /** Poker test: number of distinct faces per roll (1: 6/216, 2: 90/216, 3: 120/216), df 2. */
  poker: number;
  /** Gap test: rounds between successive triples ~ Geometric(1/36), binned, df = bins-1. */
  gap: number;
  /** Wald–Wolfowitz runs test on above/below-median (Big vs Small, triples skipped) sequence; two-sided. */
  runs: number;
  /** Coupon collector on the single die stream: rolls needed to see all six faces, binned vs exact distribution. */
  coupon: number;
  /** Grouped result: Small(105) / Big(105) / Triple(6) of 216, df 2. */
  grouped: number;
  /** First half vs second half of the stream: homogeneity of the 216-outcome frequencies (df 215). */
  subsequence: number;
  /** Smallest tail-aware p-value across all of the above: min(p, 1-p) — flags "too uniform" as well as "too lumpy". */
  worstTail: number;
}

/** Exact distribution of the number of rolls to collect all 6 faces: P(T = n) via the Markov chain on #faces seen. */
function couponPmf(maxN: number): number[] {
  let state = new Array<number>(7).fill(0); state[1] = 1;       // after the first roll we have 1 face; P(T=1)=0
  const pmf = new Array<number>(maxN + 1).fill(0);
  for (let n = 2; n <= maxN; n++) {
    const next = new Array<number>(7).fill(0);
    for (let k = 1; k <= 6; k++) { if (k === 6) continue; next[k]! += state[k]! * (k / 6); next[k + 1]! += state[k]! * ((6 - k) / 6); }
    pmf[n] = next[6]!; state = next;                             // mass reaching 6 at step n is absorbed
  }
  return pmf;
}

/** Further generator checks (poker, gap, runs, coupon collector, grouped, sub-sequence). Pure; returns p-values. */
export function runExtendedBattery(rng: DiceRng, rounds: number): ExtendedBatteryResult {
  const poker = [0, 0, 0];
  const grouped = [0, 0, 0];                                      // small, big, triple
  const half = [new Array<number>(216).fill(0), new Array<number>(216).fill(0)];
  const GAP_BINS = 12; const gaps = new Array<number>(GAP_BINS).fill(0);
  let sinceTriple = 0, gapCount = 0;
  let nAbove = 0, nBelow = 0, runs = 0, last = 0;
  const COUPON_MAX = 40; const coupon = new Array<number>(COUPON_MAX + 1).fill(0);
  let seen = 0, couponRolls = 0, couponTrials = 0;
  for (let i = 0; i < rounds; i++) {
    const d = rng.dice();
    poker[new Set(d).size - 1]!++;
    half[i < rounds / 2 ? 0 : 1]![outcomeIndex(d)]!++;
    const t = diceTotal(d), trip = isTriple(d);
    grouped[trip ? 2 : t <= 10 ? 0 : 1]!++;
    sinceTriple++;
    if (trip) { gaps[Math.min(GAP_BINS - 1, sinceTriple - 1)]!++; gapCount++; sinceTriple = 0; }
    if (!trip) { const s = t >= 11 ? 1 : -1; if (s > 0) nAbove++; else nBelow++; if (s !== last) runs++; last = s; }
    for (const f of d) {                                         // coupon collector over the flattened die stream
      seen |= 1 << (f - 1); couponRolls++;
      if (seen === 63) { coupon[Math.min(COUPON_MAX, couponRolls)]!++; couponTrials++; seen = 0; couponRolls = 0; }
    }
  }
  const q = 35 / 36;
  const gapExp = gaps.map((_, k) => gapCount * (k < GAP_BINS - 1 ? Math.pow(q, k) / 36 : Math.pow(q, GAP_BINS - 1)));
  const pmf = couponPmf(COUPON_MAX);
  const cOb: number[] = [], cEx: number[] = [];                   // merge tails so every expected count ≥ 5
  let accO = 0, accE = 0;
  for (let n = 6; n <= COUPON_MAX; n++) {
    accO += coupon[n]!; accE += (n === COUPON_MAX ? 1 - pmf.slice(6, COUPON_MAX).reduce((a, b) => a + b, 0) : pmf[n]!) * couponTrials;
    if (accE >= 10 || n === COUPON_MAX) { cOb.push(accO); cEx.push(accE); accO = 0; accE = 0; }
  }
  if (cEx.length > 1 && cEx[cEx.length - 1]! < 5) { cOb[cOb.length - 2]! += cOb.pop()!; cEx[cEx.length - 2]! += cEx.pop()!; }
  const n1 = nAbove, n2 = nBelow, N = n1 + n2;
  const runsMu = 1 + (2 * n1 * n2) / N, runsVar = (2 * n1 * n2 * (2 * n1 * n2 - N)) / (N * N * (N - 1));
  const runsZ = (runs - runsMu) / Math.sqrt(runsVar);
  const pHalf = chiSquareIndependence(half).p;
  const res = {
    poker: chiSquareGof(poker, [6 / 216, 90 / 216, 120 / 216].map((x) => x * rounds)).p,
    gap: chiSquareGof(gaps, gapExp).p,
    runs: 2 * (1 - normalCdf(Math.abs(runsZ))),
    coupon: chiSquareGof(cOb, cEx).p,
    grouped: chiSquareGof(grouped, [105 / 216, 105 / 216, 6 / 216].map((x) => x * rounds)).p,
    subsequence: pHalf,
  };
  const worstTail = Math.min(...Object.values(res).map((p) => Math.min(p, 1 - p)));
  return { rounds, ...res, worstTail };
}

/** Statistical battery run on `rounds` rolls from `rng`. Pure; returns p-values so callers choose thresholds. */
export function runBattery(rng: DiceRng, rounds: number): BatteryResult {
  const joint = new Array<number>(216).fill(0);
  const faces = new Array<number>(6).fill(0);
  const sums = new Map<number, number>();
  const pos = [0, 1, 2].map(() => new Array<number>(6).fill(0));
  let triples = 0;
  const cont: number[][] = Array.from({ length: 6 }, () => new Array<number>(6).fill(0));
  const totals = new Float64Array(rounds);
  let prev: Dice | null = null;
  for (let i = 0; i < rounds; i++) {
    const d = rng.dice();
    joint[outcomeIndex(d)]!++;
    d.forEach((f, k) => { faces[f - 1]!++; pos[k]![f - 1]!++; });
    const t = diceTotal(d);
    sums.set(t, (sums.get(t) ?? 0) + 1);
    if (isTriple(d)) triples++;
    totals[i] = t;
    if (prev) cont[prev[0] - 1]![d[0] - 1]!++;
    prev = d;
  }
  const dist = sumDistribution();
  return {
    rounds,
    joint: chiSquareGof(joint, new Array<number>(216).fill(rounds / 216)).p,
    faces: chiSquareGof(faces, new Array<number>(6).fill((rounds * 3) / 6)).p,
    perPosition: pos.map((p) => chiSquareGof(p, new Array<number>(6).fill(rounds / 6)).p),
    sums: chiSquareGof(dist.map((x) => sums.get(x.total) ?? 0), dist.map((x) => x.probability * rounds)).p,
    triples: binomialZ(triples, rounds, 1 / 36).p,
    independence: chiSquareIndependence(cont).p,
    autocorr: lag1Autocorrelation(totals),
  };
}
