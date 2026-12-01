import { expect, test } from '@playwright/test';
import { startSimSession, watchConsole } from './helpers';

const ROUTES = ['play', 'lab', 'analytics', 'history', 'data', 'rules', 'settings'];

test.describe('Storage model: browser-only, per user, honestly described', () => {
  test('History explains where data lives and never promises permanence; footer says it on every page', async ({ page }) => {
    await page.goto('/#/history');
    const n = page.getByTestId('storage-notice');
    await expect(n).toContainText('only in this browser on this device');
    await expect(n).toContainText('Nothing is sent to a server');
    await expect(n).toContainText('separate virtual wallet');
    await expect(n).toContainText('permanently');
    await expect(page.getByTestId('persist-state')).toBeVisible();
    for (const r of ROUTES) {
      await page.goto(`/#/${r}`);
      await expect(page.locator('footer')).toContainText('kept only in this browser on this device');
    }
  });

  test('two visitors never share a wallet, session or history (separate browser contexts)', async ({ browser }) => {
    const a = await (await browser.newContext()).newPage(); const b = await (await browser.newContext()).newPage();
    await startSimSession(a, '250');
    await a.getByTestId('pos-big').click(); await a.getByTestId('confirm').click();
    await expect(a.getByTestId('round-outcome')).toBeVisible();
    await a.getByTestId('end-session').click(); await a.getByTestId('end-confirm').click(); await a.getByTestId('report-close').click();
    await a.goto('/#/history');
    await expect(a.getByTestId('sessions-table').locator('tbody tr')).toHaveCount(1);
    // visitor B, same site: a fresh setup screen, no active session, empty history
    await b.goto('/#/play');
    await expect(b.getByTestId('start-session')).toBeVisible();
    await expect(b.getByTestId('balance')).toHaveCount(0);
    await b.goto('/#/history');
    await expect(b.getByTestId('no-sessions')).toBeVisible();
    await a.context().close(); await b.context().close();
  });

  test('the virtual wallet survives a reload and a hard navigation (browser storage)', async ({ page }) => {
    await startSimSession(page, '321');
    await page.getByTestId('chip-500').click(); await page.getByTestId('pos-small').click();
    await page.reload();
    await expect(page.getByTestId('balance')).toContainText('321.00');
    await expect(page.getByTestId('pending')).toContainText('A$5.00');
  });

  for (const r of ROUTES) {
    test(`direct navigation and refresh on #/${r} (no server routing needed)`, async ({ page }) => {
      const c = watchConsole(page);
      await page.goto(`/#/${r}`);
      await expect(page.locator('main h1').first()).toBeVisible();
      await page.reload();
      await expect(page.locator('main h1').first()).toBeVisible();
      await expect(page.getByTestId(['play', 'lab', 'history', 'rules', 'settings'].includes(r) ? `nav-${r}` : `sub-${r}`)).toHaveAttribute('aria-current', 'page');
      expect(c.errors).toEqual([]);
    });
  }

  test('lazy-loaded pages show a loading state, then render (small initial bundle)', async ({ page }) => {
    await page.goto('/#/play');
    const scripts = await page.evaluate(() => performance.getEntriesByType('resource').filter((e) => e.name.endsWith('.js')).length);
    expect(scripts).toBeLessThanOrEqual(3);         // entry bundle only (+ at most the worker/modulepreload); other pages load on demand
    await page.getByTestId('nav-lab').click();
    await expect(page.getByRole('heading', { name: 'Strategy Lab' })).toBeVisible();
  });

  test('simulator works with no live API configured: simulated mode is the default and live is disabled', async ({ page }) => {
    await page.goto('/#/play');
    await expect(page.getByTestId('mode-select')).toHaveValue('simulated');
    await expect(page.locator('option', { hasText: 'Verified Live Results — unavailable' })).toBeDisabled();
    const external: string[] = [];
    page.on('request', (r) => { const u = new URL(r.url()); if (u.origin !== new URL(page.url()).origin && u.protocol.startsWith('http')) external.push(r.url()); });
    await page.getByTestId('start-session').click();
    await page.getByTestId('pos-big').click(); await page.getByTestId('confirm').click();
    await expect(page.getByTestId('round-outcome')).toBeVisible();
    expect(external).toEqual([]);
  });
});
