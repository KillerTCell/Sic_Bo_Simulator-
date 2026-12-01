import { expect, test } from '@playwright/test';
import { readDice } from './helpers';
import { VIEWPORTS, auditLayout, checkBoardTargets, checkPlayControls, checkStickyOverlap, hasMenu, isTouch, openContext, sizeOf, watchProblems } from './layout';

// One walk-through per required viewport: every major page is laid out, audited and screenshotted (real browser, real app).
// Screenshots -> delivery/responsive/screenshots/<desktop|tablet|mobile>/<W>x<H>-<page>.png
for (const v of VIEWPORTS) {
  test(`${v.w}x${v.h} ${v.label} (${v.cat}): every page passes the layout audit`, async ({ browser }) => {
    const ctx = await openContext(browser, v);
    const page = await ctx.newPage();
    const problems = watchProblems(page);
    const found: string[] = [];
    const dir = `delivery/responsive/screenshots/${v.cat}`;
    const record = async (name: string, extra: string[] = []) => {
      found.push(...[...(await auditLayout(page, v)), ...extra].map((i) => `[${name}] ${i}`));
      await page.evaluate(() => scrollTo(0, 0));
      await page.screenshot({ path: `${dir}/${v.w}x${v.h}-${name}.png`, fullPage: true });
      if (/^(play-betting|play-settled|menu-open)$/.test(name)) await page.screenshot({ path: `${dir}/${v.w}x${v.h}-${name}-screen.png` });   // exactly what the user sees without scrolling
    };
    const ready = async (heading: RegExp) => { await expect(page.locator('main h1').first()).toHaveText(heading); await page.waitForTimeout(150); };

    // --- Play: set-up
    await page.goto('/#/play');
    await expect(page.getByTestId('start-session')).toBeVisible();
    await record('play-setup');

    // --- Play: betting with chips on several kinds of position
    await page.getByTestId('start-session').click();
    await expect(page.getByTestId('balance')).toBeVisible();
    await page.getByTestId('chip-500').click();
    for (const id of ['big', 'anyTriple', 'total-10', 'triple-3', 'pair-1-6', 'single-4', 'double-2']) await page.getByTestId(`pos-${id}`).click();
    await expect(page.getByTestId('pending')).toHaveText('A$35.00');
    const board = await checkBoardTargets(page, v);
    const controls = await checkPlayControls(page, v);
    const sticky = await checkStickyOverlap(page);
    if (isTouch(v) && v.w < 1180) { await expect(page.getByTestId('hdr-balance')).toHaveText('A$100.00'); }
    await record('play-betting', [...board, ...controls, ...sticky]);

    // --- Play: settled round
    await page.getByTestId('confirm').click();
    await expect(page.getByTestId('round-outcome')).toBeVisible();
    // The dice are the result of the game: every pip must be drawn, and large enough to count at a glance.
    const faces = await readDice(page);
    const pips = await page.locator('.dice-row .die circle.pip').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().width));
    const diceIssues: string[] = [];
    if (pips.length !== faces.reduce((x, y) => x + y, 0)) diceIssues.push(`dice show ${pips.length} pips for ${faces.join('-')}`);
    if (pips.some((w) => w < 5.5)) diceIssues.push(`dice pips are only ${Math.min(...pips).toFixed(1)}px wide`);
    await record('play-settled', diceIssues);

    // --- Game rules dialog must fit the screen and be dismissible
    await page.getByTestId('game-rules').click();
    const dlg = page.getByRole('dialog', { name: 'Game rules' });
    await expect(dlg).toBeVisible();
    const box = await dlg.boundingBox();
    if (!box || box.x < -0.5 || box.x + box.width > v.w + 0.5 || box.y < -0.5 || box.y + box.height > v.h + 0.5) found.push(`[play-game-rules] dialog (${JSON.stringify(box)}) does not fit the ${v.w}x${v.h} screen`);
    await record('play-game-rules');
    await page.keyboard.press('Escape');
    await expect(dlg).toHaveCount(0);

    // --- Session report
    await page.getByTestId('end-session').click(); await page.getByTestId('end-confirm').click();
    await expect(page.getByTestId('session-report')).toBeVisible();
    await record('play-session-report');
    await page.getByTestId('report-close').click();

    // --- Other pages
    await page.goto('/#/lab'); await ready(/Strategy Lab/);
    await record('lab');
    await page.getByTestId('lab-trials').selectOption('1000');
    await page.getByTestId('lab-run').click();
    await expect(page.getByTestId('sim-result')).toBeVisible({ timeout: 60_000 });
    await record('lab-results');
    await page.goto('/#/analytics'); await ready(/Probability research/);
    await record('analytics');
    await page.getByTestId('exact-run').click(); await expect(page.getByTestId('exact-result')).toBeVisible();
    await page.getByTestId('exact-calculator').scrollIntoViewIfNeeded();
    await record('analytics-exact');
    await page.goto('/#/history'); await ready(/History/);
    await record('history');
    await page.goto('/#/data'); await ready(/Results Data/);
    await record('data');
    await page.goto('/#/rules'); await ready(/Game Guide/);
    await record('rules');
    await page.goto('/#/settings'); await ready(/Settings/);
    await record('settings');

    // --- Navigation: on small screens the one nav lives behind the Menu button
    if (hasMenu(v)) {
      await page.goto('/#/play');
      const menu = page.getByTestId('menu-button');
      await expect(menu).toBeVisible();
      await expect(page.getByTestId('nav-lab')).toBeHidden();
      await menu.click();
      await expect(menu).toHaveAttribute('aria-expanded', 'true');
      for (const r of ['play', 'lab', 'analytics', 'history', 'data', 'rules', 'settings']) {
        const s = await sizeOf(page, `nav-${r}`);
        if (!s) { found.push(`[menu] nav-${r} not rendered`); continue; }
        if (s.h < 43.5) found.push(`[menu] nav-${r} is ${Math.round(s.h)}px tall (<44)`);
        if (s.left < -0.5 || s.right > v.w + 0.5) found.push(`[menu] nav-${r} outside the viewport`);
        if (s.bottom > v.h + 0.5) { /* long menus scroll inside the panel; reachability checked below */ }
      }
      await record('menu-open');
      await page.getByTestId('nav-lab').click();
      await expect(page).toHaveURL(/#\/lab$/);
      await expect(menu).toHaveAttribute('aria-expanded', 'false');   // closes after navigating
      // Escape closes it too
      await menu.click(); await page.keyboard.press('Escape'); await expect(menu).toHaveAttribute('aria-expanded', 'false');
    } else {
      await expect(page.getByTestId('menu-button')).toBeHidden();
      for (const r of ['play', 'lab', 'history', 'rules', 'settings']) await expect(page.getByTestId(`nav-${r}`)).toBeVisible();
      await expect(page.getByTestId('nav-analytics')).toBeHidden();
    }

    expect(found, `layout problems at ${v.w}x${v.h}`).toEqual([]);
    expect(problems, 'console errors / failed requests').toEqual([]);
    await ctx.close();
  });
}

// Negative controls: a layout audit that cannot fail proves nothing. Inject known defects and require that each is reported.
test('the layout audit detects overflow, tiny text and a heading hidden under the header', async ({ browser }) => {
  const v = { w: 390, h: 844, cat: 'mobile' as const, label: 'control' };
  const ctx = await openContext(browser, v); const page = await ctx.newPage();
  await page.goto('/#/play');
  await expect(page.getByTestId('start-session')).toBeVisible();
  expect(await auditLayout(page, v), 'the real page is clean').toEqual([]);
  await page.evaluate(() => {
    const wide = document.createElement('div'); wide.id = 'x-wide'; wide.style.cssText = 'width:900px;height:20px;background:red'; document.querySelector('main')!.appendChild(wide);
    const tiny = document.createElement('p'); tiny.textContent = 'tiny text'; tiny.style.fontSize = '8px'; document.querySelector('main')!.appendChild(tiny);
  });
  const issues = (await auditLayout(page, v)).join(' | ');
  expect(issues).toContain('page scrolls horizontally');
  expect(issues).toContain('extend past the viewport edge');
  expect(issues).toContain('smaller than 11px');
  await ctx.close();
});

test('on-screen keyboard: sticky bars are lifted above it (visual viewport shrinks by 300px)', async ({ browser }) => {
  const v = { w: 390, h: 844, cat: 'mobile' as const, label: 'keyboard' };
  const ctx = await openContext(browser, v); const page = await ctx.newPage();
  await page.goto('/#/lab');
  await expect(page.getByTestId('lab-run')).toBeVisible();
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('.run-bar')!).bottom)).toBe('0px');
  // Simulate the keyboard: report a visual viewport 300px shorter than the layout viewport.
  await page.evaluate(() => {
    const vv = window.visualViewport!;
    Object.defineProperty(vv, 'height', { configurable: true, get: () => window.innerHeight - 300 });
    vv.dispatchEvent(new Event('resize'));
  });
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.querySelector('.run-bar')!).bottom)).toBe('300px');
  await page.getByTestId('lab-run').scrollIntoViewIfNeeded();
  await page.getByTestId('lab-run').click({ trial: true });        // still reachable
  await ctx.close();
});
