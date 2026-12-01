import { expect, test } from '@playwright/test';
import { openDetails, startSimSession, watchConsole } from './helpers';

test.describe('Navigation, analytics, rules, history', () => {
  test('five primary destinations; Probability and Data are sections of Strategy Lab and History', async ({ page }) => {
    const c = watchConsole(page);
    await page.goto('/');
    await expect(page.locator('nav[aria-label="Main navigation"] a:visible')).toHaveText(['Play', 'Strategy Lab', 'History', 'Game Guide', 'Settings']);
    const primary: [string, RegExp][] = [['lab', /Strategy Lab/], ['history', /History/], ['rules', /Game Guide/], ['settings', /Settings/], ['play', /Sic Bo table/]];
    for (const [route, h] of primary) {
      await page.getByTestId(`nav-${route}`).click();
      await expect(page.getByTestId(`nav-${route}`)).toHaveAttribute('aria-current', 'page');
      if (route !== 'play') await expect(page.locator('main h1').first()).toHaveText(h);
      await expect(page).toHaveURL(new RegExp(`#/${route}$`));
    }
    // secondary sections keep their parent highlighted
    await page.getByTestId('nav-lab').click();
    await page.getByTestId('sub-analytics').click();
    await expect(page.locator('main h1').first()).toHaveText(/Probability research/);
    await expect(page.getByTestId('nav-lab')).toHaveAttribute('aria-current', 'page');
    await page.getByTestId('nav-history').click();
    await page.getByTestId('sub-data').click();
    await expect(page.locator('main h1').first()).toHaveText(/Results Data/);
    await expect(page.getByTestId('nav-history')).toHaveAttribute('aria-current', 'page');
    expect(c.errors).toEqual([]);
  });

  test('the app makes no external network requests while playing, simulating and navigating', async ({ page }) => {
    const external: string[] = [];
    page.on('request', (r) => { const u = new URL(r.url()); if (!['localhost', '127.0.0.1'].includes(u.hostname) && u.protocol.startsWith('http')) external.push(r.url()); });
    await startSimSession(page);
    await page.getByTestId('pos-big').click(); await page.getByTestId('confirm').click();
    await expect(page.getByTestId('round-outcome')).toBeVisible();
    await page.goto('/#/lab');
    await page.getByTestId('lab-trials').selectOption('1000');
    await page.getByTestId('lab-run').click();
    await expect(page.getByTestId('sim-result')).toBeVisible();
    for (const p of ['analytics', 'history', 'data', 'rules']) await page.goto(`/#/${p}`);
    expect(external).toEqual([]);
  });

  test('deep links and refresh keep the current page', async ({ page }) => {
    await page.goto('/#/analytics');
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Probability research' })).toBeVisible();
  });

  test('every enabled button and control has an accessible name', async ({ page }) => {
    await startSimSession(page);
    for (const route of ['play', 'lab', 'analytics', 'history', 'data', 'rules', 'settings']) {
      await page.goto(`/#/${route}`); await page.waitForTimeout(150);
      const bad = await page.evaluate(() => [...document.querySelectorAll('button, select, input:not([type="hidden"]), textarea, a[href]')].filter((e) => {
        const el = e as HTMLElement;
        const label = el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || (el as HTMLInputElement).labels?.[0]?.textContent || el.textContent || el.getAttribute('title') || el.getAttribute('placeholder');
        return !label || !label.trim();
      }).map((e) => e.outerHTML.slice(0, 120)));
      expect(bad, `unnamed controls on ${route}`).toEqual([]);
    }
  });

  test('probability tables: 50 positions (electronic) / 56 (physical table), 216 outcomes, filters and calculators', async ({ page }) => {
    await page.goto('/#/analytics');
    await expect(page.getByTestId('independence-note')).toContainText('Past results never change future probabilities');
    await expect(page.getByTestId('position-table').locator('tbody tr')).toHaveCount(50);
    await page.getByTestId('an-profile').selectOption('qld-sch8-table');
    await expect(page.getByTestId('position-table').locator('tbody tr')).toHaveCount(56);
    await page.getByTestId('an-profile').selectOption('qld-sch8a-electronic-clause');
    await expect(page.getByTestId('position-table').locator('tbody tr')).toHaveCount(50);
    // known exact figures: Big wins 105/216
    const bigRow = page.getByTestId('position-table').locator('tr', { hasText: 'Big (11–17)' });
    await expect(bigRow).toContainText('105');
    await expect(bigRow).toContainText('48.611%');
    await expect(page.getByTestId('outcome-table').locator('tbody tr')).toHaveCount(216);
    await page.getByTestId('outcome-total').selectOption('10');
    await expect(page.getByTestId('outcome-table').locator('tbody tr')).toHaveCount(27);
    await page.getByTestId('outcome-total').selectOption('all');
    await page.getByTestId('outcome-triples').check();
    await expect(page.getByTestId('outcome-table').locator('tbody tr')).toHaveCount(6);
    await page.getByTestId('calc-n').fill('36');
    await expect(page.getByTestId('calc-triple-result')).toContainText(`${(100 * (1 - Math.pow(35 / 36, 36))).toFixed(3)}%`);
    await page.getByTestId('calc-k').fill('5');
    await expect(page.getByTestId('calc-loss-result')).toContainText(`${(100 * Math.pow(1 - 105 / 216, 5)).toFixed(4)}%`);
  });

  test('position table sorts by house edge', async ({ page }) => {
    await page.goto('/#/analytics');
    const head = page.getByRole('columnheader', { name: /House edge/ });
    await head.click(); await head.click(); // descending
    const first = await page.getByTestId('position-table').locator('tbody tr').first().locator('td').nth(7).textContent();
    const last = await page.getByTestId('position-table').locator('tbody tr').last().locator('td').nth(7).textContent();
    expect(parseFloat(first!)).toBeGreaterThan(parseFloat(last!));
  });

  test('reference simulations populate survival and distribution charts', async ({ page }) => {
    await page.goto('/#/analytics');
    await expect(page.getByText('No backtests yet')).toBeVisible();
    await page.getByTestId('run-reference').click();
    await expect(page.getByTestId('strategy-charts')).toBeVisible({ timeout: 90_000 });
    await expect(page.getByTestId('strategy-charts').locator('svg.chart')).toHaveCount(4);
  });

  test('rules page: evidence for every payout; unavailable venue profiles state why', async ({ page }) => {
    await page.goto('/#/rules');
    await openDetails(page, { testId: 'research' });
    await expect(page.getByTestId('evidence-table')).toBeVisible();
    expect(await page.getByTestId('evidence-table').locator('tbody tr').count()).toBeGreaterThan(10);
    await expect(page.getByTestId('evidence-table')).toContainText('Specific triple');
    await expect(page.getByTestId('evidence-table')).toContainText('E031');
    await page.getByLabel('Profile to inspect').selectOption('star-goldcoast-lucky-sic-bo');
    await expect(page.getByTestId('profile-facts')).toContainText('PROVISIONAL');
    await expect(page.getByTestId('profile-facts')).toContainText('Aruze');
    await page.getByLabel('Profile to inspect').selectOption('star-brisbane-electronic-sic-bo');
    await expect(page.getByTestId('unavailable-reason')).toContainText('Queensland rules simulation');
    await expect(page.getByText('Verified live results are unavailable').first()).toBeVisible();
    // evidence register: 67 entries with classification filter and search
    await expect(page.getByTestId('evidence-count')).toHaveText('67 shown');
    await page.getByTestId('evidence-class').selectOption('CONTRADICTED');
    await expect(page.getByTestId('evidence-count')).toHaveText('1 shown');
    await page.getByTestId('evidence-class').selectOption('all');
    await page.getByTestId('evidence-search').fill('Brisbane');
    await expect(page.getByTestId('register-table')).toContainText('E032');
  });

  test('history: filters by source and search; JSON/CSV exports; delete', async ({ page }) => {
    // one simulated and one manual session
    await startSimSession(page);
    await page.getByTestId('pos-big').click(); await page.getByTestId('confirm').click();
    await expect(page.getByTestId('round-outcome')).toBeVisible();
    await page.getByTestId('end-session').click(); await page.getByTestId('end-confirm').click(); await page.getByTestId('report-close').click();
    await page.getByLabel('Strategy label').fill('findable-strategy-xyz');
    await page.getByLabel('Result source').selectOption('manual');
    await page.getByTestId('start-session').click();
    await page.getByTestId('end-session').click(); await page.getByTestId('end-confirm').click(); await page.getByTestId('report-close').click();
    await page.getByTestId('nav-history').click();
    await expect(page.getByTestId('sessions-table').locator('tbody tr')).toHaveCount(2);
    await page.getByTestId('history-source').selectOption('manual');
    await expect(page.getByTestId('sessions-table').locator('tbody tr')).toHaveCount(1);
    await page.getByTestId('history-source').selectOption('all');
    await page.getByTestId('history-search').fill('findable-strategy-xyz');
    await expect(page.getByTestId('sessions-table').locator('tbody tr')).toHaveCount(1);
    await page.getByTestId('history-search').fill('nothing-matches');
    await expect(page.getByTestId('no-sessions')).toContainText('No sessions match');
    await page.getByTestId('history-search').fill('');
    const dl = page.waitForEvent('download');
    await page.getByTestId('export-csv').click();
    const csv = await (await import('node:fs/promises')).readFile((await (await dl).path())!, 'utf8');
    expect(csv.split('\n')[0]).toContain('data_label');
    expect(csv).toContain('SIMULATED RESULTS');
    expect(csv).toContain('MANUALLY ENTERED RESULTS');
    const dl2 = page.waitForEvent('download');
    await page.getByTestId('export-json').click();
    const json = JSON.parse(await (await import('node:fs/promises')).readFile((await (await dl2).path())!, 'utf8'));
    expect(json.sessions).toHaveLength(2);
    await page.getByRole('button', { name: /View session/ }).first().click();
    await expect(page.getByRole('dialog')).toContainText('Every wager, result and settlement');
    await page.keyboard.press('Escape');
    page.once('dialog', (d) => d.accept());
    await page.getByRole('button', { name: /Delete session/ }).first().click();
    await expect(page.getByTestId('sessions-table').locator('tbody tr')).toHaveCount(1);
  });

  test('empty states: history, datasets, backtests', async ({ page }) => {
    await page.goto('/#/history');
    await expect(page.getByTestId('no-sessions')).toBeVisible();
    await page.getByTestId('tab-backtests').click();
    await expect(page.getByTestId('no-backtests')).toBeVisible();
  });
});
