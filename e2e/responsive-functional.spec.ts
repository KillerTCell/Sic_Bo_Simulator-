import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { POSITION_IDS, oracleOdds, parseMoney, readDice } from './helpers';
import { hasMenu, isTouch, openContext, watchProblems, type VP } from './layout';

// Representative sizes for the functional suite (the layout suite covers all fifteen).
const FUNC: VP[] = [
  { w: 1920, h: 1080, cat: 'desktop', label: 'desktop' },
  { w: 1366, h: 768, cat: 'desktop', label: 'small laptop' },
  { w: 1024, h: 768, cat: 'tablet', label: 'tablet landscape' },
  { w: 768, h: 1024, cat: 'tablet', label: 'tablet portrait' },
  { w: 390, h: 844, cat: 'mobile', label: 'phone portrait' },
  { w: 360, h: 800, cat: 'mobile', label: 'small phone' },
  { w: 932, h: 430, cat: 'mobile', label: 'phone landscape' },
];

const money = async (page: Page, id: string) => parseMoney((await page.getByTestId(id).textContent())!);
async function go(page: Page, v: VP, route: string) {
  if (route === 'analytics' || route === 'data') { await page.goto(`/#/${route}`); return; }
  if (hasMenu(v)) await page.getByTestId('menu-button').click();
  await page.getByTestId(`nav-${route}`).click();
  await expect(page).toHaveURL(new RegExp(`#/${route}$`));
}
async function start(page: Page, balance = '100') {
  await page.goto('/#/play');
  await page.getByLabel('Starting virtual balance').fill(balance);
  await page.getByTestId('start-session').click();
  await expect(page.getByTestId('balance')).toBeVisible();
}

for (const v of FUNC) {
  test.describe(`${v.w}x${v.h} ${v.label}`, () => {
    test('every betting position takes a chip and the settlement matches the independent oracle (math is size-independent)', async ({ browser }) => {
      const ctx = await openContext(browser, v); const page = await ctx.newPage(); const problems = watchProblems(page);
      await start(page, '100');
      await page.getByTestId('chip-100').click();
      for (const id of POSITION_IDS) await page.getByTestId(`pos-${id}`).click();
      await expect(page.getByTestId('pending')).toHaveText('A$50.00');
      await page.getByTestId('confirm').click();
      await expect(page.getByTestId('round-outcome')).toBeVisible();
      const dice = await readDice(page);
      expect(dice).toHaveLength(3);
      let net = 0;
      for (const id of POSITION_IDS) { const odds = oracleOdds(id, dice); net += odds > 0 ? odds * 100 : -100; }
      expect(await money(page, 'prev-pl'), `net for ${dice.join('-')}`).toBe(net);
      expect(await money(page, 'balance')).toBe(10000 + net);
      expect(await money(page, 'turnover')).toBe(5000);
      expect(problems).toEqual([]);
      await ctx.close();
    });

    test('multiple wagers, Undo, Clear and removing one chip work with the input method of this device', async ({ browser }) => {
      const ctx = await openContext(browser, v); const page = await ctx.newPage();
      await start(page);
      await page.getByTestId('chip-200').click();
      await page.getByTestId('pos-big').click(); await page.getByTestId('pos-big').click(); await page.getByTestId('pos-small').click();
      await expect(page.getByTestId('stake-big')).toHaveText('4');
      await expect(page.getByTestId('pending')).toHaveText('A$6.00');
      await page.getByTestId('undo').click();
      await expect(page.getByTestId('pending')).toHaveText('A$4.00');
      await expect(page.getByTestId('stake-small')).toHaveCount(0);
      // remove ONE chip: press-and-hold on touch screens, right-click with a mouse
      if (isTouch(v)) {
        const big = page.getByTestId('pos-big');
        await big.dispatchEvent('pointerdown', { pointerType: 'touch', pointerId: 7, isPrimary: true, bubbles: true });
        await page.waitForTimeout(700);
        await big.dispatchEvent('pointerup', { pointerType: 'touch', pointerId: 7, isPrimary: true, bubbles: true });
      } else {
        await page.getByTestId('pos-big').click({ button: 'right' });
      }
      await expect(page.getByTestId('stake-big')).toHaveText('2');
      await expect(page.getByTestId('pending')).toHaveText('A$2.00');
      await page.getByTestId('clear').click();
      await expect(page.getByTestId('pending')).toHaveText('A$0.00');
      expect(await money(page, 'balance')).toBe(10000);            // nothing was ever deducted before Confirm
      await ctx.close();
    });

    test('navigation, Settings and the session survive refresh', async ({ browser }) => {
      const ctx = await openContext(browser, v); const page = await ctx.newPage(); const problems = watchProblems(page);
      await start(page, '321');
      await page.getByTestId('chip-500').click(); await page.getByTestId('pos-small').click();
      for (const [route, h] of [['lab', /Strategy Lab/], ['analytics', /Probability research/], ['history', /History/], ['data', /Results Data/], ['rules', /Game Guide/], ['settings', /Settings/], ['play', /Sic Bo table/]] as const) {
        await go(page, v, route);
        if (route !== 'play') await expect(page.locator('main h1').first()).toHaveText(h);
      }
      await expect(page.getByTestId('pending')).toHaveText('A$5.00');          // leaving the page does not lose chips
      await go(page, v, 'settings');
      await page.getByTestId('opt-countdown').check();
      await page.getByTestId('opt-round-cap').fill('7');
      await page.reload();
      await expect(page.getByTestId('opt-countdown')).toBeChecked();
      await expect(page.getByTestId('opt-round-cap')).toHaveValue('7');
      await go(page, v, 'play');
      await expect(page.getByTestId('balance')).toContainText('321.00');
      await expect(page.getByTestId('pending')).toHaveText('A$5.00');
      await expect(page.getByTestId('limits-line')).toContainText('Max total per round A$7.00');
      expect(problems).toEqual([]);
      await ctx.close();
    });

    test('Strategy Lab: run, charts fit the screen and answer taps, tables stay contained, export works, a long run can be cancelled', async ({ browser }) => {
      const ctx = await openContext(browser, v); const page = await ctx.newPage(); const problems = watchProblems(page);
      await page.goto('/#/lab');
      await page.getByTestId('lab-trials').selectOption('10000');
      await page.getByTestId('lab-run').click();
      await expect(page.getByTestId('sim-result')).toBeVisible({ timeout: 60_000 });
      await page.getByTestId('more-stats').locator('> summary').click();
      // charts: drawn at the container's real width, never wider than the screen
      const widths = await page.locator('[data-testid="sim-result"] svg.chart').evaluateAll((els) => els.map((e) => ({ w: e.getBoundingClientRect().width, box: (e.parentElement as HTMLElement).getBoundingClientRect().width })));
      expect(widths.length).toBeGreaterThanOrEqual(3);
      for (const c of widths) { expect(c.w).toBeLessThanOrEqual(v.w); expect(Math.abs(c.w - c.box)).toBeLessThanOrEqual(2); }
      // tap/click a chart: the readout names the value (the touch replacement for a hover tooltip)
      const chart = page.locator('[data-testid="sim-result"] svg.chart').first();
      await chart.scrollIntoViewIfNeeded();
      const b = (await chart.boundingBox())!;
      const tx = b.x + b.width * 0.55, ty = b.y + b.height * 0.4;
      if (isTouch(v)) await page.touchscreen.tap(tx, ty); else await page.mouse.click(tx, ty);
      await expect(page.locator('[data-testid="sim-result"] .chart-readout').first()).not.toContainText('Tap or');
      // the same numbers are available as a table
      await page.locator('[data-testid="sim-result"] .chart-data summary').first().click();
      await expect(page.locator('[data-testid="sim-result"] .chart-data table').first()).toBeVisible();
      // export
      const dl = page.waitForEvent('download');
      await page.getByRole('button', { name: 'Export summary CSV' }).click();
      expect((await readFile((await (await dl).path())!, 'utf8')).length).toBeGreaterThan(100);
      // a very long run: progress and Cancel are reachable, Cancel works, the page stays responsive
      await page.getByTestId('lab-trials').selectOption('1000000');
      await page.getByTestId('lab-run').click();
      await expect(page.getByTestId('lab-cancel')).toBeEnabled();
      await page.getByTestId('lab-cancel').click({ trial: true });
      await page.getByTestId('lab-cancel').click();
      await expect(page.getByText(/Simulation cancelled/)).toBeVisible({ timeout: 20_000 });
      await expect(page.getByTestId('lab-run')).toBeEnabled();
      expect(problems).toEqual([]);
      await ctx.close();
    });

    test('History: session appears, exports download', async ({ browser }) => {
      const ctx = await openContext(browser, v); const page = await ctx.newPage();
      await start(page);
      await page.getByTestId('pos-big').click(); await page.getByTestId('confirm').click();
      await expect(page.getByTestId('round-outcome')).toBeVisible();
      await page.getByTestId('end-session').click(); await page.getByTestId('end-confirm').click(); await page.getByTestId('report-close').click();
      await go(page, v, 'history');
      await expect(page.getByTestId('sessions-table').locator('tbody tr')).toHaveCount(1);
      const csv = page.waitForEvent('download'); await page.getByTestId('export-csv').click();
      expect(await readFile((await (await csv).path())!, 'utf8')).toContain('SIMULATED RESULTS');
      const json = page.waitForEvent('download'); await page.getByTestId('export-json').click();
      expect(JSON.parse(await readFile((await (await json).path())!, 'utf8')).sessions).toHaveLength(1);
      await ctx.close();
    });
  });
}

test.describe('orientation and viewport changes never change game state or accounting', () => {
  for (const [a, b] of [[{ w: 390, h: 844 }, { w: 844, h: 390 }], [{ w: 768, h: 1024 }, { w: 1024, h: 768 }], [{ w: 360, h: 800 }, { w: 800, h: 360 }]] as const) {
    test(`${a.w}x${a.h} <-> ${b.w}x${b.h}`, async ({ browser }) => {
      const v: VP = { ...a, cat: a.w < 700 ? 'mobile' : 'tablet', label: 'rotate' };
      const ctx = await openContext(browser, v); const page = await ctx.newPage(); const problems = watchProblems(page);
      await start(page, '200');
      await page.getByTestId('chip-500').click();
      for (const id of ['big', 'total-10', 'single-4']) await page.getByTestId(`pos-${id}`).click();
      await page.getByTestId('confirm').click();
      await expect(page.getByTestId('round-outcome')).toBeVisible();
      const net1 = await money(page, 'prev-pl'); const bal1 = await money(page, 'balance');
      expect(bal1).toBe(20000 + net1);
      // new chips on the board, then rotate
      for (const id of ['small', 'triple-2']) await page.getByTestId(`pos-${id}`).click();
      const before = { balance: await money(page, 'balance'), pending: await money(page, 'pending'), available: await money(page, 'available'), round: await page.getByTestId('round-no').textContent(), stakes: await page.locator('[data-testid^="stake-"]').allTextContents() };
      expect(before.pending).toBe(1000);
      await page.setViewportSize({ width: b.w, height: b.h });
      await expect(page.getByTestId('pending')).toHaveText('A$10.00');
      const during = { balance: await money(page, 'balance'), pending: await money(page, 'pending'), available: await money(page, 'available'), round: await page.getByTestId('round-no').textContent(), stakes: await page.locator('[data-testid^="stake-"]').allTextContents() };
      expect(during).toEqual(before);
      await page.setViewportSize({ width: a.w, height: a.h });
      expect({ balance: await money(page, 'balance'), pending: await money(page, 'pending'), round: await page.getByTestId('round-no').textContent() }).toEqual({ balance: before.balance, pending: before.pending, round: before.round });
      // confirm and rotate at the same moment: the round must settle exactly once
      await page.getByTestId('confirm').click();
      await page.setViewportSize({ width: b.w, height: b.h });
      await expect(page.getByTestId('round-outcome')).toBeVisible();
      await expect(page.getByTestId('round-no')).toHaveText('3');
      const net2 = await money(page, 'prev-pl');
      expect(await money(page, 'balance')).toBe(20000 + net1 + net2);
      expect(await money(page, 'turnover')).toBe(1500 + 1000);
      await page.setViewportSize({ width: a.w, height: a.h });
      await expect(page.getByTestId('round-no')).toHaveText('3');
      await page.getByTestId('end-session').click(); await page.getByTestId('end-confirm').click();
      await expect(page.getByTestId('session-report')).toContainText('2');   // two rounds, not three
      await page.getByTestId('report-close').click();
      await page.goto('/#/history');
      await expect(page.getByTestId('sessions-table').locator('tbody tr')).toHaveCount(1);
      expect(problems).toEqual([]);
      await ctx.close();
    });
  }

  test('charts re-measure when the window is resized (1280 -> 390 -> 1280)', async ({ browser }) => {
    const v: VP = { w: 1280, h: 800, cat: 'desktop', label: 'resize' };
    const ctx = await openContext(browser, v); const page = await ctx.newPage();
    await page.goto('/#/analytics');
    const chart = page.locator('svg.chart').first();
    await expect(chart).toBeVisible();
    const w1 = (await chart.boundingBox())!.width;
    await page.setViewportSize({ width: 390, height: 844 });
    await expect.poll(async () => (await chart.boundingBox())!.width).toBeLessThan(390);
    const w2 = (await chart.boundingBox())!.width;
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect.poll(async () => Math.round((await chart.boundingBox())!.width)).toBeGreaterThan(w2 + 100);
    expect(w1).toBeGreaterThan(w2 + 100);
    await ctx.close();
  });
});
