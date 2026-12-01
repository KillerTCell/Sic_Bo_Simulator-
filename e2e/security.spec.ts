import { expect, test, type Page } from '@playwright/test';
import { watchConsole } from './helpers';

const importStrategy = async (page: Page, content: string, name = 'strategy.json') => {
  await page.getByLabel('Import strategy JSON').setInputFiles({ name, mimeType: 'application/json', buffer: Buffer.from(content) });
};
const good = { name: 'Imported test plan', kind: 'fixed', allocation: [{ positionId: 'big', amountCents: 100 }], progression: { type: 'none', maxSteps: 0 } };

test.describe('Imported data is validated at the trust boundary', () => {
  test('a valid strategy file imports and is selectable', async ({ page }) => {
    await page.goto('/#/lab');
    await importStrategy(page, JSON.stringify(good));
    await expect(page.getByTestId('lab-strategy').locator('option:checked')).toContainText('Imported test plan');
  });

  const bad: [string, unknown, RegExp][] = [
    ['not JSON', 'this is not json {', /Import failed/],
    ['wrong shape', { hello: 'world' }, /Not a valid strategy file/],
    ['unknown position', { ...good, allocation: [{ positionId: 'jackpot', amountCents: 100 }] }, /Unknown position/],
    ['negative amount', { ...good, allocation: [{ positionId: 'big', amountCents: -5 }] }, /positive whole number/],
    ['fractional cents', { ...good, allocation: [{ positionId: 'big', amountCents: 10.5 }] }, /positive whole number/],
    ['absurd amount', { ...good, allocation: [{ positionId: 'big', amountCents: 1e12 }] }, /positive whole number/],
    ['unknown progression', { ...good, progression: { type: 'run-the-casino', maxSteps: 3 } }, /Unknown progression/],
    ['too many steps', { ...good, progression: { type: 'martingale', maxSteps: 9999 } }, /Progression steps/],
    ['empty allocation', { ...good, allocation: [] }, /between 1 and 100/],
    ['oversized name', { ...good, name: 'x'.repeat(500) }, /Not a valid strategy file/],
  ];
  for (const [label, payload, msg] of bad) {
    test(`rejects: ${label}`, async ({ page }) => {
      await page.goto('/#/lab');
      await expect(page.getByTestId('lab-strategy')).toBeVisible();   // pages load on demand
      const before = await page.getByTestId('lab-strategy').locator('option').count();
      await importStrategy(page, typeof payload === 'string' ? payload : JSON.stringify(payload));
      await expect(page.getByText(msg).first()).toBeVisible();
      expect(await page.getByTestId('lab-strategy').locator('option').count()).toBe(before);
    });
  }

  test('rejects an oversized strategy file', async ({ page }) => {
    await page.goto('/#/lab');
    await importStrategy(page, JSON.stringify({ ...good, description: 'x'.repeat(200_000) }));
    await expect(page.getByText(/larger than 100 kB/)).toBeVisible();
  });

  test('markup in an imported strategy name is rendered as text, never executed', async ({ page }) => {
    const c = watchConsole(page);
    let dialogs = 0; page.on('dialog', (d) => { dialogs++; void d.dismiss(); });
    await page.goto('/#/lab');
    await importStrategy(page, JSON.stringify({ ...good, name: '<img src=x onerror="alert(1)"><script>alert(2)</script>' }));
    await expect(page.getByTestId('lab-strategy').locator('option:checked')).toContainText('<img src=x');
    await page.getByTestId('lab-trials').selectOption('1000');
    await page.getByTestId('lab-run').click();
    await expect(page.getByTestId('sim-result')).toBeVisible();
    expect(await page.locator('main img').count()).toBe(0);
    expect(dialogs).toBe(0);
    expect(c.errors).toEqual([]);
  });

  test('production build ships a strict Content-Security-Policy and the page still works under it', async ({ page }) => {
    const violations: string[] = [];
    page.on('console', (m) => { if (/Content Security Policy/i.test(m.text())) violations.push(m.text()); });
    await page.goto('/#/play');
    const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain("connect-src 'self'");
    expect(csp).not.toContain('unsafe-eval');
    await page.getByTestId('start-session').click();
    await page.getByTestId('pos-big').click(); await page.getByTestId('confirm').click();
    await expect(page.getByTestId('round-outcome')).toBeVisible();
    await page.goto('/#/lab'); await page.getByTestId('lab-trials').selectOption('1000'); await page.getByTestId('lab-run').click();
    await expect(page.getByTestId('sim-result')).toBeVisible();          // the Web Worker runs under worker-src 'self'
    expect(violations).toEqual([]);
  });

  test('no real-money functionality: no payment, deposit or withdrawal controls, no card or password inputs', async ({ page }) => {
    for (const route of ['play', 'lab', 'analytics', 'history', 'data', 'rules']) {
      await page.goto(`/#/${route}`);
      await expect(page.locator('main h1').first()).toBeVisible();
      expect(await page.locator('input[type="password"], input[autocomplete^="cc-"], input[name*="card" i]').count(), route).toBe(0);
      const buttons = (await page.getByRole('button').allTextContents()).join(' | ');
      expect(buttons, route).not.toMatch(/\b(deposit|withdraw|cash ?out|pay now|top.?up|buy credits)\b/i);
    }
  });
});
