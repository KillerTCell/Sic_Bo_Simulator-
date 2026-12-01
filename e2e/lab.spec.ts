import { expect, test, type Page } from '@playwright/test';
import { openDetails, watchConsole } from './helpers';

const openAll = async (page: Page) => { for (const testId of ['lab-advanced', 'customise', 'compare-card']) await openDetails(page, { testId }); };
const moreStats = async (page: Page) => openDetails(page, { testId: 'more-stats' });
const configure = async (page: Page, o: { bankroll?: string; rounds?: string; trials?: string; seed?: string } = {}) => {
  await openDetails(page, { testId: 'lab-advanced' });
  if (o.bankroll) await page.getByTestId('lab-bankroll').fill(o.bankroll);
  if (o.rounds) await page.getByTestId('lab-rounds').fill(o.rounds);
  if (o.trials) await page.getByTestId('lab-trials').selectOption(o.trials);
  if (o.seed) await page.getByTestId('lab-seed').fill(o.seed);
};

test.describe('Strategy Lab and Monte Carlo backtesting', () => {
  test('runs a preset, shows probabilities, charts and the exact-probability cross-check; same seed reproduces exactly', async ({ page }) => {
    const c = watchConsole(page);
    await page.goto('/#/lab'); await openAll(page);
    await configure(page, { bankroll: '100', rounds: '50', trials: '1000', seed: 'e2e-seed' });
    await page.getByTestId('lab-run').click();
    await expect(page.getByTestId('sim-result')).toBeVisible();
    await expect(page.getByTestId('sim-result')).toContainText('SIMULATED RESULTS');
    await moreStats(page);
    await expect(page.getByText('Two different probabilities')).toBeVisible();
    await expect(page.getByTestId('exact-check')).toContainText('Exact expected net per round');
    await expect(page.locator('[data-testid="sim-result"] svg.chart')).toHaveCount(4);
    const first = await page.getByTestId('r-mean').textContent();
    const pp = await page.getByTestId('r-pprofit').textContent();
    await page.getByTestId('lab-run').click();
    await expect(page.getByTestId('r-mean')).toHaveText(first!);
    await expect(page.getByTestId('r-pprofit')).toHaveText(pp!);
    expect(c.errors).toEqual([]);
  });

  test('different seed gives different numbers', async ({ page }) => {
    await page.goto('/#/lab'); await openAll(page);
    await configure(page, { rounds: '60', trials: '1000', seed: 'aaa' });
    await page.getByTestId('lab-run').click();
    await expect(page.getByTestId('r-mean')).toBeVisible();
    const a = await page.getByTestId('r-mean').textContent();
    await configure(page, { seed: 'bbb' });
    await page.getByTestId('lab-run').click();
    await expect.poll(async () => page.getByTestId('r-mean').textContent(), { timeout: 15000 }).not.toBe(a);
  });

  test('100,000 independent sessions complete in a worker with progress and a reported execution time', async ({ page }) => {
    await page.goto('/#/lab'); await openAll(page);
    await page.getByTestId('lab-strategy').selectOption('any-triple');
    await configure(page, { bankroll: '100', rounds: '100', trials: '100000', seed: 'big-run' });
    await page.getByTestId('lab-run').click();
    await expect(page.getByTestId('sim-result')).toBeVisible({ timeout: 80_000 });
    await expect(page.getByTestId('sim-result')).toContainText('Run time');
    await expect(page.getByTestId('sim-result')).toContainText('worker');
  });

  test('UI stays responsive and Cancel stops a long simulation', async ({ page }) => {
    await page.goto('/#/lab'); await openAll(page);
    await configure(page, { bankroll: '1000', rounds: '5000', trials: '1000000', seed: 'cancel-me' });
    await page.getByTestId('lab-run').click();
    await expect(page.getByTestId('lab-progress')).toBeVisible();
    await expect(page.getByTestId('lab-run')).toBeDisabled();
    // main thread is free: another control responds while the simulation runs
    await page.getByTestId('nav-rules').hover();
    await page.getByTestId('lab-cancel').click();
    await expect(page.getByTestId('lab-errors')).toContainText('cancelled');
    await expect(page.getByTestId('lab-run')).toBeEnabled();
    await expect(page.getByTestId('lab-progress')).toHaveCount(0);
  });

  test('configuration errors are explained, not silently accepted', async ({ page }) => {
    await page.goto('/#/lab'); await openAll(page);
    await configure(page, { rounds: '0' });
    await page.getByTestId('lab-run').click();
    await expect(page.getByTestId('lab-errors')).toContainText('Rounds must be');
    await configure(page, { rounds: '10', bankroll: '0.50' });
    await page.getByTestId('lab-run').click();
    await expect(page.getByTestId('lab-errors')).toContainText('bankroll');
    await configure(page, { bankroll: '100', seed: '  ' });
    await page.getByTestId('lab-run').click();
    await expect(page.getByTestId('lab-errors')).toContainText('seed');
  });

  test('custom strategy: create, edit allocation, progression, save, run and find in the selector', async ({ page }) => {
    await page.goto('/#/lab'); await openAll(page);
    await page.getByTestId('lab-new').click();
    await page.getByTestId('lab-name').fill('My two-position plan');
    await page.getByLabel('Position 1', { exact: true }).selectOption('small');
    await page.getByLabel('Wager 1').fill('2');
    await page.getByTestId('lab-add-position').click();
    await page.getByLabel('Position 3', { exact: true }).selectOption('total-10');
    await page.getByLabel('Wager 3').fill('1');
    await page.getByTestId('lab-progression').selectOption('dalembert');
    await page.getByTestId('lab-save').click();
    await expect(page.getByTestId('lab-strategy').locator('option', { hasText: 'My two-position plan' })).toHaveCount(1);
    await configure(page, { rounds: '40', trials: '1000', seed: 'custom' });
    await page.getByTestId('lab-run').click();
    await expect(page.getByTestId('sim-result')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Results — My two-position plan' })).toBeVisible();
    // survives refresh
    await page.reload();
    await expect(page.getByTestId('lab-strategy').locator('option', { hasText: 'My two-position plan' })).toHaveCount(1);
  });

  test('invalid custom allocation (same position twice) is rejected', async ({ page }) => {
    await page.goto('/#/lab'); await openAll(page);
    await page.getByTestId('lab-new').click();
    await page.getByLabel('Position 2', { exact: true }).selectOption({ index: 0 });
    await page.getByLabel('Position 1', { exact: true }).selectOption({ index: 0 });
    await page.getByTestId('lab-run').click();
    await expect(page.getByTestId('lab-errors')).toContainText('twice');
  });

  test('compare strategies on equal terms; backtests are saved and exportable', async ({ page }) => {
    await page.goto('/#/lab'); await openAll(page);
    await configure(page, { bankroll: '100', rounds: '60', trials: '1000', seed: 'cmp' });
    await page.getByLabel('Compare Big, A$1 flat').check();
    await page.getByLabel('Compare Any Triple, A$1').check();
    await page.getByLabel('Compare Martingale on Big (base A$1, max 6 doublings)').check();
    await page.getByTestId('lab-compare').click();
    await expect(page.getByTestId('comparison-table').locator('tbody tr')).toHaveCount(3, { timeout: 60_000 });
    await expect(page.getByTestId('compare-result')).toContainText('Loss per A$100 wagered');
    const dl = page.waitForEvent('download');
    await page.getByTestId('export-run-csv').click();
    expect((await dl).suggestedFilename()).toMatch(/backtest-cmp\.csv/);
    const dl2 = page.waitForEvent('download');
    await page.getByTestId('export-run-json').click();
    expect((await dl2).suggestedFilename()).toMatch(/\.json$/);
    await page.goto('/#/history');
    await page.getByTestId('tab-backtests').click();
    await expect(page.getByTestId('backtests-table').locator('tbody tr')).toHaveCount(3);
    await page.getByLabel('Select backtest Big, A$1 flat').check();
    await page.getByLabel('Select backtest Any Triple, A$1').check();
    await expect(page.getByTestId('comparison-table')).toBeVisible();
  });

  test('a martingale with small bankroll reports a positive chance of exhausting the bankroll', async ({ page }) => {
    await page.goto('/#/lab'); await openAll(page);
    await page.getByTestId('lab-strategy').selectOption('martingale-big');
    await configure(page, { bankroll: '20', rounds: '200', trials: '10000', seed: 'ruin' });
    await page.getByTestId('lab-run').click();
    await expect(page.getByTestId('r-exhaust')).toBeVisible();
    const txt = await page.getByTestId('r-exhaust').textContent();
    expect(parseFloat(txt!)).toBeGreaterThan(10);
  });

  test('stop rules: loss limit and profit target are honoured and reported', async ({ page }) => {
    await page.goto('/#/lab'); await openAll(page);
    await page.getByTestId('lab-strategy').selectOption('five-triples');
    await configure(page, { bankroll: '200', rounds: '300', trials: '10000', seed: 'stops' });
    await page.getByLabel('Loss limit').fill('50');
    await page.getByLabel('Profit target').fill('100');
    await page.getByTestId('lab-run').click();
    await expect(page.getByTestId('sim-result')).toBeVisible({ timeout: 60_000 });
    await moreStats(page);
    await expect(page.getByText(/loss limit reached/)).toBeVisible();
    await expect(page.getByText('Chance of reaching the profit target')).toBeVisible();
  });
});
