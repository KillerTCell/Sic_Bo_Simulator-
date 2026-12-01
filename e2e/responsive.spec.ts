import { expect, test } from '@playwright/test';
import { startSimSession, watchConsole } from './helpers';

const PAGES = ['lab', 'analytics', 'history', 'data', 'rules'] as const;

// Real screenshots of the running app at every required viewport -> delivery/screenshots/<W>x<H>-<name>.png
test('layout has no horizontal overflow or console errors; screenshots captured', async ({ page }, info) => {
  const c = watchConsole(page);
  const vp = page.viewportSize()!;
  const shot = async (name: string) => { await page.evaluate(() => window.scrollTo(0, 0)); await page.screenshot({ path: `delivery/screenshots/${vp.width}x${vp.height}-${name}.png`, fullPage: true }); };
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  const noOverflow = async (what: string) => expect(await overflow(), `${what} overflow at ${vp.width}`).toBeLessThanOrEqual(1);

  await page.goto('/#/play');
  await shot('01-play-setup');
  await noOverflow('setup');

  await startSimSession(page);
  await page.getByTestId('chip-500').click();
  for (const id of ['big', 'anyTriple', 'total-10', 'triple-3', 'pair-1-6', 'single-4']) await page.getByTestId(`pos-${id}`).click();
  await shot('02-play-betting');
  await page.getByTestId('confirm').click();
  await expect(page.getByTestId('round-outcome')).toBeVisible();
  await shot('03-play-settled');
  await noOverflow('play');
  await page.getByTestId('game-rules').click();
  await shot('04-game-rules');
  await page.keyboard.press('Escape');
  await page.getByTestId('end-session').click(); await page.getByTestId('end-confirm').click();
  await shot('05-session-report');
  await noOverflow('report');
  await page.getByTestId('report-close').click();

  // venue profiles
  await page.goto('/#/play');
  await page.getByTestId('casino-select').selectOption('The Star Gold Coast');
  const lucky = await page.getByTestId('variant-select').locator('option', { hasText: 'Lucky Sic Bo' }).first().getAttribute('value');
  await page.getByTestId('variant-select').selectOption(lucky!);
  await shot('06-lucky-sic-bo-setup');
  await page.getByTestId('start-session').click();
  await page.getByTestId('pos-big').click(); await page.getByTestId('confirm').click();
  await shot('07-lucky-sic-bo-shooter');
  await noOverflow('shooter');
  await page.getByTestId('shoot').click();
  await expect(page.getByTestId('round-outcome')).toBeVisible();
  await page.getByTestId('end-session').click(); await page.getByTestId('end-confirm').click(); await page.getByTestId('report-close').click();
  await page.goto('/#/play');
  await page.getByTestId('casino-select').selectOption('The Star Brisbane');
  await shot('08-brisbane-setup');
  await noOverflow('brisbane');
  await page.getByTestId('casino-select').selectOption('Queensland rules simulation');
  await page.getByTestId('variant-select').selectOption('qld-sch8-table');
  await page.getByTestId('start-session').click();
  await shot('09-qld-statutory-table');
  await noOverflow('qld table');
  await page.getByTestId('end-session').click(); await page.getByTestId('end-confirm').click(); await page.getByTestId('report-close').click();

  for (const p of PAGES) {
    await page.goto(`/#/${p}`);
    await expect(page.locator('main h1').first()).toBeVisible();
    await shot(`${p}`);
    await noOverflow(p);
  }
  await page.goto('/#/analytics');
  await page.getByTestId('exact-run').click();
  await expect(page.getByTestId('exact-result')).toBeVisible();
  await shot('analytics-exact');
  await page.goto('/#/lab');
  await page.getByTestId('lab-trials').selectOption('10000');
  await page.getByTestId('lab-run').click();
  await expect(page.getByTestId('sim-result')).toBeVisible({ timeout: 60_000 });
  await shot('lab-results');
  await noOverflow('lab results');
  expect(c.errors, info.project.name).toEqual([]);
});
