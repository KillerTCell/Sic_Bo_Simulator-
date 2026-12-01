import { expect, type Page } from '@playwright/test';

export const POSITION_IDS: string[] = [
  'small', 'big', 'anyTriple',
  ...[1, 2, 3, 4, 5, 6].flatMap((f) => [`double-${f}`, `triple-${f}`, `single-${f}`]),
  ...Array.from({ length: 14 }, (_, i) => `total-${i + 4}`),
  ...[1, 2, 3, 4, 5].flatMap((a) => Array.from({ length: 6 - a }, (_, k) => `pair-${a}-${a + 1 + k}`)),
];

/** Third, independent statement of the Diagram 8(a)/Star-guide pay table (net odds) for cross-checking the UI. */
export function oracleOdds(id: string, d: number[]): number {
  const s = [...d].sort();
  const sum = s[0]! + s[1]! + s[2]!;
  const trip = s[0] === s[2];
  const cnt = (f: number) => s.filter((x) => x === f).length;
  const [k, a, b] = id.split('-');
  const A = Number(a), B = Number(b);
  const totals: Record<number, number> = { 4: 62, 5: 31, 6: 18, 7: 12, 8: 8, 9: 7, 10: 6, 11: 6, 12: 7, 13: 8, 14: 12, 15: 18, 16: 31, 17: 62 };
  switch (k) {
    case 'small': return !trip && sum <= 10 ? 1 : 0;
    case 'big': return !trip && sum >= 11 ? 1 : 0;
    case 'anyTriple': return trip ? 31 : 0;
    case 'triple': return trip && s[0] === A ? 180 : 0;
    case 'double': return cnt(A) >= 2 ? 11 : 0;
    case 'total': return sum === A ? totals[A]! : 0;
    case 'pair': return cnt(A) && cnt(B) ? 6 : 0;
    case 'single': return cnt(A) === 0 ? 0 : [0, 1, 2, 12][cnt(A)]!;
  }
  throw new Error(id);
}

export const parseMoney = (t: string): number => {
  const m = /(−|-|\+)?A\$([\d,]+\.\d{2})/.exec(t.replace(/\s/g, ''));
  if (!m) throw new Error(`no money in "${t}"`);
  const v = Math.round(parseFloat(m[2]!.replace(/,/g, '')) * 100);
  return m[1] === '−' || m[1] === '-' ? -v : v;
};

export async function startSimSession(page: Page, balance = '100') {
  await page.goto('/#/play');
  await page.getByLabel('Starting virtual balance').fill(balance);
  await page.getByTestId('start-session').click();
  await expect(page.getByTestId('balance')).toBeVisible();
}

export const balanceCents = async (page: Page) => parseMoney((await page.getByTestId('balance').textContent())!);

export async function readDice(page: Page): Promise<number[]> {
  const labels = await page.locator('.dice-row [role="img"]').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') ?? ''));
  return labels.map((l) => Number(/(\d)$/.exec(l)![1]));
}

/** Collects uncaught page errors and console errors so tests can assert a clean console. */
export function watchConsole(page: Page): { errors: string[] } {
  const out = { errors: [] as string[] };
  page.on('pageerror', (e) => out.errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') out.errors.push(`console.error: ${m.text()}`); });
  return out;
}

/** Opens a <details> by its test id or summary text if it is closed (the redesign keeps advanced controls in expanders). */
export async function openDetails(page: Page, selector: string | { testId: string }) {
  const d = typeof selector === 'string' ? page.locator('details', { hasText: selector }).first() : page.getByTestId(selector.testId);
  if ((await d.getAttribute('open')) === null) await d.locator('> summary').first().click();
}
