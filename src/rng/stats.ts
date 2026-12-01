/** Small statistics toolkit (no dependencies). */

export const mean = (a: ArrayLike<number>) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]!; return a.length ? s / a.length : 0; };

export function stdDev(a: ArrayLike<number>, m = mean(a)): number {
  if (a.length < 2) return 0;
  let s = 0;
  for (let i = 0; i < a.length; i++) { const d = a[i]! - m; s += d * d; }
  return Math.sqrt(s / (a.length - 1));
}

/** Percentile (linear interpolation) of an already-sorted array. */
export function percentileSorted(sorted: ArrayLike<number>, p: number): number {
  if (!sorted.length) return 0;
  const idx = (p / 100) * (sorted.length - 1);
  const lo = Math.floor(idx), hi = Math.ceil(idx);
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (idx - lo);
}

function lnGamma(x: number): number {
  const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.001208650973866179, -0.000005395239384953];
  let y = x; const tmp = x + 5.5 - (x + 0.5) * Math.log(x + 5.5);
  let ser = 1.000000000190015;
  for (const cj of c) ser += cj / ++y;
  return -tmp + Math.log((2.5066282746310005 * ser) / x);
}

/** Regularised upper incomplete gamma Q(a, x) (Numerical Recipes gser/gcf). */
function gammaQ(a: number, x: number): number {
  if (x <= 0) return 1;
  if (x < a + 1) {
    let ap = a, del = 1 / a, sum = del;
    for (let n = 0; n < 1000; n++) { ap++; del *= x / ap; sum += del; if (Math.abs(del) < Math.abs(sum) * 1e-15) break; }
    return 1 - sum * Math.exp(-x + a * Math.log(x) - lnGamma(a));
  }
  let b = x + 1 - a, c = 1 / 1e-300, d = 1 / b, h = d;
  for (let i = 1; i < 1000; i++) {
    const an = -i * (i - a); b += 2;
    d = an * d + b; if (Math.abs(d) < 1e-300) d = 1e-300;
    c = b + an / c; if (Math.abs(c) < 1e-300) c = 1e-300;
    d = 1 / d; const del = d * c; h *= del;
    if (Math.abs(del - 1) < 1e-15) break;
  }
  return Math.exp(-x + a * Math.log(x) - lnGamma(a)) * h;
}

/** Upper-tail p-value of a chi-square statistic. */
export const chiSquarePValue = (stat: number, df: number) => gammaQ(df / 2, stat / 2);

export function chiSquareGof(observed: ArrayLike<number>, expected: ArrayLike<number>): { stat: number; df: number; p: number } {
  let stat = 0;
  for (let i = 0; i < observed.length; i++) { const d = observed[i]! - expected[i]!; stat += (d * d) / expected[i]!; }
  const df = observed.length - 1;
  return { stat, df, p: chiSquarePValue(stat, df) };
}

/** Chi-square test of independence for an r×c table (row-major counts). */
export function chiSquareIndependence(table: number[][]): { stat: number; df: number; p: number } {
  const r = table.length, c = table[0]!.length;
  const rows = table.map((row) => row.reduce((a, b) => a + b, 0));
  const cols = Array.from({ length: c }, (_, j) => table.reduce((s, row) => s + row[j]!, 0));
  const n = rows.reduce((a, b) => a + b, 0);
  let stat = 0;
  for (let i = 0; i < r; i++) for (let j = 0; j < c; j++) { const e = (rows[i]! * cols[j]!) / n; stat += (table[i]![j]! - e) ** 2 / e; }
  const df = (r - 1) * (c - 1);
  return { stat, df, p: chiSquarePValue(stat, df) };
}

export const normalCdf = (z: number) => 0.5 * erfc(-z / Math.SQRT2);
function erfc(x: number): number {
  const z = Math.abs(x), t = 1 / (1 + 0.5 * z);
  const r = t * Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))));
  return x >= 0 ? r : 2 - r;
}

/** Two-sided z-test p-value for an observed binomial count. */
export function binomialZ(successes: number, n: number, p: number): { z: number; p: number } {
  const z = (successes - n * p) / Math.sqrt(n * p * (1 - p));
  return { z, p: 2 * (1 - normalCdf(Math.abs(z))) };
}

/** Wilson score interval for a proportion (95% by default). */
export function wilson(successes: number, n: number, z = 1.959964): [number, number] {
  if (n === 0) return [0, 1];
  const p = successes / n, d = 1 + (z * z) / n;
  const centre = (p + (z * z) / (2 * n)) / d;
  const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [Math.max(0, centre - half), Math.min(1, centre + half)];
}

/** Normal-approximation 95% CI for a mean. */
export function meanCI(a: ArrayLike<number>, z = 1.959964): [number, number] {
  const m = mean(a), se = stdDev(a, m) / Math.sqrt(a.length || 1);
  return [m - z * se, m + z * se];
}

export function lag1Autocorrelation(a: ArrayLike<number>): number {
  const m = mean(a); let num = 0, den = 0;
  for (let i = 0; i < a.length; i++) { const d = a[i]! - m; den += d * d; if (i + 1 < a.length) num += d * (a[i + 1]! - m); }
  return den ? num / den : 0;
}
