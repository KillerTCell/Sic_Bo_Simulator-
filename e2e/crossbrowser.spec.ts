import { expect, test, type Page } from '@playwright/test';
import { POSITION_IDS, oracleOdds, parseMoney, readDice } from './helpers';
import { auditLayout, watchProblems, type VP } from './layout';

// Runs once per browser project (see playwright.config.ts): Firefox, WebKit (Safari engine), iPhone and iPad (WebKit emulation),
// Pixel (Chromium emulation). Emulated devices reproduce viewport, user agent and touch, NOT physical hardware.
const vpOf = (page: Page): VP => { const s = page.viewportSize()!; return { w: s.width, h: s.height, cat: s.width < 700 ? 'mobile' : s.width < 1180 ? 'tablet' : 'desktop', label: 'project' }; };
const money = async (page: Page, id: string) => parseMoney((await page.getByTestId(id).textContent())!);
const touch = (page: Page) => vpOf(page).cat !== 'desktop';

test('layout is sound on every page in this browser (no overflow, nothing past the edge, no tiny text)', async ({ page }) => {
  const problems = watchProblems(page); const v = vpOf(page); const found: string[] = [];
  for (const route of ['play', 'lab', 'analytics', 'history', 'data', 'rules', 'settings']) {
    await page.goto(`/#/${route}`); await expect(page.locator('main h1').first()).toBeVisible(); await page.waitForTimeout(200);
    found.push(...(await auditLayout(page, v)).map((i) => `[${route}] ${i}`));
  }
  await page.goto('/#/play'); await page.getByTestId('start-session').click(); await page.getByTestId('chip-500').click();
  for (const id of ['big', 'total-10', 'triple-3', 'pair-1-6', 'single-4']) await page.getByTestId(`pos-${id}`).click();
  found.push(...(await auditLayout(page, v)).map((i) => `[play-betting] ${i}`));
  expect(found).toEqual([]);
  expect(problems).toEqual([]);
});

test('container queries work: the board picks its layout from the space it has', async ({ page }) => {
  await page.goto('/#/play'); await page.getByTestId('start-session').click();
  const cols = (sel: string) => page.locator(sel).first().evaluate((e) => getComputedStyle(e).gridTemplateColumns.split(' ').length);
  const w = vpOf(page).w;
  if (w >= 1180) { expect(await cols('.totals')).toBe(14); expect(await cols('.pairs')).toBe(15); expect(await cols('.singles')).toBe(6); }
  else if (w < 600) { expect(await cols('.totals')).toBe(7); expect(await cols('.pairs')).toBe(5); expect(await cols('.singles')).toBe(3); }
  else { expect([7, 14]).toContain(await cols('.totals')); expect(await cols('.pairs')).toBe(8); }
});

test('essential flow: navigate, bet on every position, settle against the oracle, balance reconciles, session survives reload', async ({ page }) => {
  const problems = watchProblems(page);
  await page.goto('/#/play');
  await page.getByLabel('Starting virtual balance').fill('100');
  await page.getByTestId('start-session').click();
  await page.getByTestId('chip-100').click();
  for (const id of POSITION_IDS) await page.getByTestId(`pos-${id}`).click();
  await expect(page.getByTestId('pending')).toHaveText('A$50.00');
  await page.getByTestId('confirm').click();
  await expect(page.getByTestId('round-outcome')).toBeVisible();
  const dice = await readDice(page);
  let net = 0; for (const id of POSITION_IDS) { const o = oracleOdds(id, dice); net += o > 0 ? o * 100 : -100; }
  expect(await money(page, 'prev-pl')).toBe(net);
  expect(await money(page, 'balance')).toBe(10000 + net);
  // one more round's chips, then reload: stored in this browser's IndexedDB
  await page.getByTestId('chip-500').click(); await page.getByTestId('pos-big').click();
  const balance = await money(page, 'balance');
  await page.reload();
  await expect(page.getByTestId('pending')).toHaveText('A$5.00');
  expect(await money(page, 'balance')).toBe(balance);
  expect(problems).toEqual([]);
});

test('navigation works (inline nav on wide screens, one menu on small ones)', async ({ page }) => {
  await page.goto('/#/play');
  const menu = page.getByTestId('menu-button');
  for (const [route, h] of [['lab', /Strategy Lab/], ['analytics', /Probability research/], ['history', /History/], ['settings', /Settings/]] as const) {
    if (route === 'analytics') await page.goto('/#/analytics');
    else {
      if (await menu.isVisible()) await menu.click();
      await page.getByTestId(`nav-${route}`).click();
    }
    await expect(page.locator('main h1').first()).toHaveText(h);
  }
});

test('touch and mouse removal of a chip, Undo and Clear', async ({ page }) => {
  await page.goto('/#/play'); await page.getByTestId('start-session').click();
  await page.getByTestId('chip-200').click();
  await page.getByTestId('pos-big').click(); await page.getByTestId('pos-big').click(); await page.getByTestId('pos-small').click();
  await expect(page.getByTestId('pending')).toHaveText('A$6.00');
  await page.getByTestId('undo').click(); await expect(page.getByTestId('pending')).toHaveText('A$4.00');
  if (touch(page)) {
    const big = page.getByTestId('pos-big');
    await big.dispatchEvent('pointerdown', { pointerType: 'touch', pointerId: 3, isPrimary: true, bubbles: true });
    await page.waitForTimeout(700);
    await big.dispatchEvent('pointerup', { pointerType: 'touch', pointerId: 3, isPrimary: true, bubbles: true });
  } else await page.getByTestId('pos-big').click({ button: 'right' });
  await expect(page.getByTestId('pending')).toHaveText('A$2.00');
  await page.getByTestId('clear').click(); await expect(page.getByTestId('pending')).toHaveText('A$0.00');
});

test('Strategy Lab runs a simulation in a Web Worker and draws charts that fit the screen', async ({ page }) => {
  const problems = watchProblems(page);
  await page.goto('/#/lab');
  await page.getByTestId('lab-trials').selectOption('10000');
  await page.getByTestId('lab-run').click();
  await expect(page.getByTestId('sim-result')).toBeVisible({ timeout: 90_000 });
  const widths = await page.locator('[data-testid="sim-result"] svg.chart').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().width));
  expect(widths.length).toBeGreaterThanOrEqual(3);
  for (const w of widths) expect(w).toBeLessThanOrEqual(vpOf(page).w);
  expect(problems).toEqual([]);
});
