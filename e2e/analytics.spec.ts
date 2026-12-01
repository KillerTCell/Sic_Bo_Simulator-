import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { openDetails, startSimSession } from './helpers';

test.describe('Analytics: exact calculator, observed frequencies, validation against Monte Carlo', () => {
  test('exact exhaustion calculator reproduces the independent Python results (five triples, Gold Coast table, 100 rounds, A$100)', async ({ page }) => {
    await page.goto('/#/analytics');
    await page.getByTestId('an-profile').selectOption('star-goldcoast-sic-bo-table');
    await expect(page.getByTestId('exact-calculator')).toBeVisible();
    await page.getByTestId('exact-plan').selectOption('five-triples');
    await page.getByTestId('exact-bankroll').fill('100');
    await page.getByTestId('exact-rounds').fill('100');
    await page.getByTestId('exact-run').click();
    await expect(page.getByTestId('exact-profit')).toContainText('18.707%');
    await expect(page.getByTestId('exact-exhausted')).toContainText('81.293%');
    await expect(page.getByTestId('exact-mean')).toContainText('A$64.49');
  });

  test('exact calculator rejects invalid input without throwing', async ({ page }) => {
    await page.goto('/#/analytics');
    await page.getByTestId('exact-bankroll').fill('abc');
    await page.getByTestId('exact-run').click();
    await expect(page.getByTestId('exact-error')).toBeVisible();
    await page.getByTestId('exact-bankroll').fill('100');
    await page.getByTestId('exact-rounds').fill('-5');
    await page.getByTestId('exact-run').click();
    await expect(page.getByTestId('exact-error')).toBeVisible();
  });

  test('observed frequencies: sources are separate, live is disabled, N is shown, no predictions, CSV export', async ({ page }) => {
    await startSimSession(page);
    for (let i = 0; i < 3; i++) { await page.getByTestId('pos-big').click(); await page.getByTestId('confirm').click(); await expect(page.getByTestId('round-outcome')).toBeVisible(); }
    await page.goto('/#/analytics');
    await expect(page.getByTestId('no-prediction')).toContainText('not a prediction system');
    await expect(page.getByTestId('observed-source').locator('option', { hasText: 'Verified Live Results' })).toBeDisabled();
    await page.getByTestId('observed-source').selectOption('simulated');
    await expect(page.getByTestId('observed-n')).toContainText('N = 3');
    await page.getByTestId('observed-source').selectOption('manual');
    await expect(page.getByTestId('observed-n')).toContainText('N = 0');
    await page.getByTestId('observed-source').selectOption('simulated');
    const dl = page.waitForEvent('download');
    await page.getByTestId('observed-csv').click();
    const csv = await readFile((await (await dl).path())!, 'utf8');
    expect(csv.length).toBeGreaterThan(50);
    await expect(page.getByTestId('observed-table')).toBeVisible();
  });

  test('bankroll performance panel lists the session by source', async ({ page }) => {
    await startSimSession(page);
    await page.getByTestId('pos-big').click(); await page.getByTestId('confirm').click();
    await expect(page.getByTestId('round-outcome')).toBeVisible();
    await page.getByTestId('end-session').click(); await page.getByTestId('end-confirm').click(); await page.getByTestId('report-close').click();
    await page.goto('/#/analytics');
    await expect(page.getByTestId('bankroll-panel')).toBeVisible();
    await expect(page.getByTestId('bankroll-panel')).toContainText(/SIMULATED|Simulated/);
  });

  test('Lab: Monte Carlo agrees with the exact calculation (|z| < 4 on every metric) and states that positive sessions are not positive EV', async ({ page }) => {
    await page.goto('/#/lab');
    await openDetails(page, { testId: 'lab-advanced' });
    await page.getByTestId('lab-profile').selectOption('star-goldcoast-sic-bo-table');
    await page.getByTestId('lab-trials').selectOption('10000');
    await page.getByTestId('lab-run').click();
    await expect(page.getByTestId('sim-result')).toBeVisible({ timeout: 60_000 });
    await expect(page.getByTestId('ev-note')).toContainText('Positive sessions are not positive expectation');
    await openDetails(page, { testId: 'more-stats' });
    await page.getByTestId('exact-compare-run').click();
    const rows = page.getByTestId('exact-compare-table').locator('tbody tr');
    await expect(rows).toHaveCount(4);
    for (let i = 0; i < 4; i++) {
      const z = Number(await rows.nth(i).locator('td').nth(3).textContent());
      expect(Math.abs(z), `row ${i}`).toBeLessThan(4);
    }
  });

  test('Lab: a progression plan is not eligible for the exact comparison and says so', async ({ page }) => {
    await page.goto('/#/lab');
    await page.getByTestId('lab-strategy').selectOption('martingale-big');
    await page.getByTestId('lab-trials').selectOption('1000');
    await page.getByTestId('lab-run').click();
    await expect(page.getByTestId('sim-result')).toBeVisible({ timeout: 60_000 });
    await openDetails(page, { testId: 'more-stats' });
    await expect(page.getByTestId('exact-unavailable')).toBeVisible();
  });
});
