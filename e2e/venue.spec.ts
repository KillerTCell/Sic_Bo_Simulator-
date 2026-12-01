import { expect, test } from '@playwright/test';
import { balanceCents, parseMoney, readDice, startSimSession, watchConsole } from './helpers';

const startWith = async (page: import('@playwright/test').Page, casino: string, variantContains: string, balance = '100') => {
  await page.goto('/#/play');
  await page.getByTestId('casino-select').selectOption(casino);
  const v = page.getByTestId('variant-select');
  const value = await v.locator('option', { hasText: variantContains }).first().getAttribute('value');
  await v.selectOption(value!);
  await page.getByLabel('Starting virtual balance').fill(balance);
};

test.describe('Casino and game-variant profiles', () => {
  test('Gold Coast: dealer table VERIFIED, Lucky Sic Bo PROVISIONAL (190:1 / 12:1), electronic terminal contested', async ({ page }) => {
    await startWith(page, 'The Star Gold Coast', 'Lucky Sic Bo');
    await expect(page.getByTestId('profile-facts')).toContainText('PROVISIONAL');
    await expect(page.getByTestId('profile-facts')).toContainText('190:1 / 12:1');
    await expect(page.getByTestId('profile-facts')).toContainText('Aruze');
    await expect(page.getByTestId('profile-warning')).toContainText('inferred');
    await page.getByTestId('start-session').click();
    await expect(page.getByTestId('profile-name')).toContainText('Lucky Sic Bo');
    await expect(page.getByTestId('pos-triple-3')).toContainText('1 wins 190');
    await expect(page.getByTestId('pos-double-3')).toContainText('1 wins 12');
    await expect(page.getByTestId('pos-triple-3')).toHaveAttribute('aria-label', /pays 190 to 1/);
    // verified-table profile for the same casino keeps 180/11
    await page.getByTestId('end-session').click(); await page.getByTestId('end-confirm').click(); await page.getByTestId('report-close').click();
    await startWith(page, 'The Star Gold Coast', 'dealer table');
    await page.getByTestId('start-session').click();
    await expect(page.getByTestId('pos-triple-3')).toContainText('1 wins 180');
    await expect(page.getByTestId('pos-double-3')).toContainText('1 wins 11');
    await expect(page.getByTestId('badge-VERIFIED').first()).toBeVisible();
  });

  test('Brisbane: dealer table VERIFIED; electronic terminal listed but unavailable with an honest reason', async ({ page }) => {
    await page.goto('/#/play');
    await page.getByTestId('casino-select').selectOption('The Star Brisbane');
    const opts = page.getByTestId('variant-select').locator('option');
    await expect(opts).toHaveCount(2);
    await expect(opts.filter({ hasText: 'unavailable' })).toBeDisabled();
    await expect(opts.filter({ hasText: 'dealer table' })).toBeEnabled();
    await page.getByTestId('start-session').click();
    await expect(page.getByTestId('profile-name')).toContainText('The Star Brisbane');
    await expect(page.getByTestId('pos-triple-1')).toContainText('1 wins 180');
    await expect(page.getByTestId('pos-odd')).toHaveCount(0);   // neither venue lists odd/even
    await page.goto('/#/rules');
    await page.getByLabel('Profile to inspect').selectOption('star-brisbane-electronic-sic-bo');
    await expect(page.getByTestId('unavailable-reason')).toContainText('Queensland rules simulation');
  });

  test('Queensland rules simulation profiles: clause 190/12, diagram 180/11, statutory table with Odd/Even and four-number', async ({ page }) => {
    await page.goto('/#/play');
    await page.getByTestId('casino-select').selectOption('Queensland rules simulation');
    await expect(page.getByTestId('variant-select').locator('option')).toHaveCount(3);
    await page.getByTestId('variant-select').selectOption('qld-sch8-table');
    await expect(page.getByTestId('profile-warning')).toContainText('not a claim about any casino');
    await page.getByTestId('start-session').click();
    for (const id of ['pos-odd', 'pos-even', 'pos-four-1234', 'pos-four-3456']) await expect(page.getByTestId(id)).toBeVisible();
    await expect(page.getByTestId('pos-four-1234')).toContainText('1 wins 7');
  });

  test('Game Rules dialog shows provenance, pay table, and what is NOT modelled', async ({ page }) => {
    await startSimSession(page);
    await page.getByTestId('game-rules').click();
    const d = page.getByRole('dialog', { name: 'Game rules' });
    await expect(d).toContainText('VERIFIED');
    await expect(d.getByTestId('paytable')).toContainText('180:1');
    await expect(d).toContainText('lose on any triple');
    await expect(d).toContainText('NOT modelled');
    await expect(d).toContainText('E031');
    await page.keyboard.press('Escape');
    await expect(d).toHaveCount(0);
  });

  test('limits and chip values are shown on the play screen labelled as configurable defaults', async ({ page }) => {
    await startSimSession(page);
    await expect(page.getByTestId('limits-line')).toContainText('Min A$1.00');
    await expect(page.getByTestId('limits-line')).toContainText('Max A$5,000.00 per position');
    await expect(page.getByTestId('limits-line')).toContainText('configurable defaults');
    await expect(page.getByTestId('limits-line')).toContainText('not published');
  });
});

test.describe('Terminal behaviours', () => {
  test('every chip denomination places exactly its value; Undo removes it', async ({ page }) => {
    await startSimSession(page, '1000');
    let total = 0;
    for (const c of [100, 200, 500, 1000, 2500, 10000]) {
      await page.getByTestId(`chip-${c}`).click();
      await expect(page.getByTestId('denomination')).toContainText(`A$${(c / 100).toFixed(2)}`);
      await page.getByTestId('pos-small').click();
      total += c;
      await expect(page.getByTestId('pending')).toHaveText(`A$${(total / 100).toFixed(2)}`);
    }
    await expect(page.getByTestId('stake-small')).toHaveText('143.00'.replace(/\.00$/, '') as string);
    for (let i = 0; i < 6; i++) await page.getByTestId('undo').click();
    await expect(page.getByTestId('pending')).toHaveText('A$0.00');
  });

  test('betting cutoff: once bets are locked nothing can be placed, changed or withdrawn', async ({ page }) => {
    await page.goto('/#/play');
    await page.getByLabel('Result source').selectOption('manual');
    await page.getByTestId('start-session').click();
    await page.getByTestId('pos-big').click();
    await page.getByTestId('confirm').click();
    await expect(page.getByTestId('bet-state')).toHaveText('Bets locked');
    await expect(page.getByTestId('message-board')).toContainText('NO MORE BETS');
    await page.getByTestId('pos-small').click({ force: true });
    await page.getByTestId('pos-big').click({ force: true });
    await page.getByTestId('pos-big').click({ button: 'right', force: true });
    await expect(page.getByTestId('stake-big')).toHaveText('1');
    await expect(page.getByTestId('stake-small')).toHaveCount(0);
    for (const t of ['undo', 'clear', 'repeat', 'double', 'end-session']) await expect(page.getByTestId(t)).toBeDisabled();
    await page.getByTestId('chip-500').click();
    await page.getByTestId('pos-big').click({ force: true });
    await expect(page.getByTestId('stake-big')).toHaveText('1');
  });

  test('Double Bet doubles every wager, respects balance, and is disabled with an empty slip', async ({ page }) => {
    await startSimSession(page, '20');
    await expect(page.getByTestId('double')).toBeDisabled();
    await page.getByTestId('chip-200').click();
    await page.getByTestId('pos-big').click(); await page.getByTestId('pos-small').click();
    await page.getByTestId('double').click();
    await expect(page.getByTestId('stake-big')).toHaveText('4'); await expect(page.getByTestId('pending')).toHaveText('A$8.00');
    await page.getByTestId('double').click();
    await expect(page.getByTestId('pending')).toHaveText('A$16.00');
    await page.getByTestId('double').click();   // would need A$32 of A$20
    await expect(page.getByTestId('notice')).toContainText('Double Bet not possible');
    await expect(page.getByTestId('pending')).toHaveText('A$16.00');
  });

  test('previous-round meters equal the settled round; winning positions clear losing wagers (terminal behaviour)', async ({ page }) => {
    await startSimSession(page);
    await page.getByTestId('chip-500').click();
    for (const id of ['big', 'small', 'anyTriple']) await page.getByTestId(`pos-${id}`).click();
    await page.getByTestId('confirm').click();
    await expect(page.getByTestId('round-outcome')).toBeVisible();
    const dice = await readDice(page);
    await expect(page.getByTestId('prev-bet')).toHaveText('A$15.00');
    await expect(page.getByTestId('prev-result')).toContainText(dice.join('-'));
    const won = parseMoney((await page.getByTestId('prev-won').textContent())!);
    expect(won).toBe(dice[0] === dice[1] && dice[1] === dice[2] ? 5 * 100 * 32 : 1000);   // exactly one of big/small wins unless a triple
    await expect(page.getByTestId('win-meter')).toHaveText(`A$${(won / 100).toFixed(2)}`);
    // losing wagers are cleared: only winners keep a stake marker
    const marked = await page.locator('[data-testid^="stake-"]').count();
    expect(marked).toBe(1);
  });

  test('option "keep losing wagers" leaves all stakes visible after settlement', async ({ page }) => {
    await page.goto('/#/play');
    await page.getByText('Session options').click();
    await page.getByTestId('opt-keep-losing').check();
    await page.getByTestId('start-session').click();
    for (const id of ['big', 'small']) await page.getByTestId(`pos-${id}`).click();
    await page.getByTestId('confirm').click();
    await expect(page.getByTestId('round-outcome')).toBeVisible();
    await expect(page.locator('[data-testid^="stake-"]')).toHaveCount(2);
  });

  test('maximum total wager per round option is enforced', async ({ page }) => {
    await page.goto('/#/play');
    await page.getByText('Session options').click();
    await page.getByTestId('opt-round-cap').fill('3');
    await page.getByTestId('start-session').click();
    await expect(page.getByTestId('limits-line')).toContainText('Max total per round A$3.00');
    for (const id of ['big', 'small', 'total-10']) await page.getByTestId(`pos-${id}`).click();
    await page.getByTestId('pos-total-9').click();
    await expect(page.getByTestId('notice')).toContainText('Maximum total wager per round is A$3.00');
    await expect(page.getByTestId('pending')).toHaveText('A$3.00');
  });

  test('shooter step (Lucky Sic Bo): Confirm locks bets, Shoot rolls; the dice are shown only after Shoot', async ({ page }) => {
    await startWith(page, 'The Star Gold Coast', 'Lucky Sic Bo');
    await page.getByTestId('start-session').click();
    await page.getByTestId('pos-big').click();
    await page.getByTestId('confirm').click();
    await expect(page.getByTestId('bet-state')).toHaveText('Bets locked');
    await expect(page.getByTestId('message-board')).toContainText('press SHOOT');
    await expect(page.locator('.dice-row .die.empty')).toHaveCount(3);
    await page.getByTestId('shoot').click();
    await expect(page.getByTestId('round-outcome')).toBeVisible();
    expect((await readDice(page))).toHaveLength(3);
    await expect(page.getByTestId('bet-state')).toHaveText('Betting open');
  });

  test('shooter auto-roll after 10 seconds (fake clock)', async ({ page }) => {
    await page.clock.install();
    await startWith(page, 'The Star Gold Coast', 'Lucky Sic Bo');
    await page.getByTestId('start-session').click();
    await page.getByTestId('pos-big').click();
    await page.getByTestId('confirm').click();
    await expect(page.getByTestId('time-limit')).toHaveText('SHOOT 10');
    await page.clock.runFor(4000);
    await expect(page.getByTestId('time-limit')).toHaveText('SHOOT 6');
    await expect(page.getByTestId('round-outcome')).toHaveCount(0);
    await page.clock.runFor(7000);
    await expect(page.getByTestId('round-outcome')).toBeVisible();
  });

  test('"roll immediately" option skips the shooter step', async ({ page }) => {
    await startWith(page, 'The Star Gold Coast', 'Lucky Sic Bo');
    await page.getByText('Session options').click();
    await page.getByTestId('opt-autoshoot').check();
    await page.getByTestId('start-session').click();
    await page.getByTestId('pos-big').click(); await page.getByTestId('confirm').click();
    await expect(page.getByTestId('round-outcome')).toBeVisible();
    await expect(page.getByTestId('shoot')).toHaveCount(0);
  });

  test('optional countdown: off by default; when on, it expires, locks bets and plays the round; with no chips it restarts', async ({ page }) => {
    await page.clock.install();
    await page.goto('/#/play');
    await page.getByText('Session options').click();
    await page.getByTestId('opt-countdown').check();
    await page.getByTestId('opt-countdown-seconds').fill('5');
    await page.getByTestId('start-session').click();
    await expect(page.getByTestId('time-limit')).toHaveText('5 s');
    await page.clock.runFor(2000);
    await expect(page.getByTestId('time-limit')).toHaveText('3 s');
    await page.getByTestId('pos-big').click();                       // chips down
    await page.clock.runFor(3500);
    await expect(page.getByTestId('round-outcome')).toBeVisible();   // wagering period closed → round played
    await expect(page.getByTestId('round-no')).toHaveText('2');
    await page.clock.runFor(6000);                                   // no chips this period
    await expect(page.getByTestId('notice')).toContainText('No bets placed');
    await expect(page.getByTestId('round-no')).toHaveText('2');      // nothing was wagered or settled
    expect(await balanceCents(page)).toBeGreaterThan(0);
  });

  test('countdown is off by default (no artificial urgency)', async ({ page }) => {
    await startSimSession(page);
    await expect(page.getByTestId('time-limit')).toHaveText('off');
  });
});

test.describe('Result modes, errors and offline operation', () => {
  test('live mode is disabled with an explanation and never active; active source is always displayed', async ({ page }) => {
    await page.goto('/#/play');
    await expect(page.locator('option', { hasText: 'Verified Live Results — unavailable' })).toBeDisabled();
    await expect(page.getByTestId('live-status')).toBeVisible();
    for (const [mode, label] of [['simulated', 'SIMULATED RESULTS'], ['manual', 'MANUALLY ENTERED RESULTS']] as const) {
      await page.getByLabel('Result source').selectOption(mode);
      await page.getByTestId('start-session').click();
      await expect(page.getByTestId('data-label')).toContainText(label);
      await page.getByTestId('end-session').click(); await page.getByTestId('end-confirm').click(); await page.getByTestId('report-close').click();
    }
  });

  test('local-storage failure is reported, not hidden, and the app still works in memory', async ({ page }) => {
    await page.addInitScript(() => { Object.defineProperty(window, 'indexedDB', { value: { open() { throw new Error('IndexedDB blocked (test)'); } } }); });
    await page.goto('/#/play');
    await expect(page.getByRole('alert').first()).toContainText('Local storage problem');
    await page.getByTestId('start-session').click();
    await page.getByTestId('pos-big').click(); await page.getByTestId('confirm').click();
    await expect(page.getByTestId('round-outcome')).toBeVisible();
  });

  test('works completely offline (no network needed to play, simulate or analyse)', async ({ page, context }) => {
    await startSimSession(page);
    // Pages other than Play download on first visit (code splitting), so visit the ones used offline first.
    await page.getByTestId('nav-analytics').click(); await expect(page.getByTestId('position-table')).toBeVisible();
    await page.getByTestId('nav-history').click(); await expect(page.getByTestId('storage-notice')).toBeVisible();
    await page.getByTestId('nav-play').click(); await expect(page.getByTestId('balance')).toBeVisible();
    await context.setOffline(true);
    await page.getByTestId('pos-big').click(); await page.getByTestId('confirm').click();
    await expect(page.getByTestId('round-outcome')).toBeVisible();
    // (the Lab's worker script is fetched when a run starts, so Lab runs need the local server; see KNOWN_LIMITATIONS)
    await page.getByTestId('nav-analytics').click();
    await expect(page.getByTestId('position-table')).toBeVisible();
    await page.getByTestId('nav-history').click();
    await context.setOffline(false);
  });

  test('console stays clean through a full venue-profile session', async ({ page }) => {
    const c = watchConsole(page);
    await startWith(page, 'The Star Gold Coast', 'Lucky Sic Bo');
    await page.getByText('Session options').click();
    await page.getByTestId('opt-autoshoot').check();
    await page.getByTestId('start-session').click();
    for (let i = 0; i < 3; i++) { await page.getByTestId('pos-small').click(); await page.getByTestId('confirm').click(); await expect(page.getByTestId('round-outcome')).toBeVisible(); }
    await page.getByTestId('game-rules').click(); await page.keyboard.press('Escape');
    expect(c.errors).toEqual([]);
  });

  test('session report chart: round axis shows whole numbers only (no float noise)', async ({ page }) => {
    await startSimSession(page);
    await page.getByTestId('pos-big').click(); await page.getByTestId('confirm').click();
    await expect(page.getByTestId('round-outcome')).toBeVisible();
    await page.getByTestId('end-session').click(); await page.getByTestId('end-confirm').click();
    const labels = await page.getByTestId('session-report').locator('svg.chart text').allTextContents();
    for (const l of labels.filter((t) => /^[\d.]+$/.test(t))) expect(l, `axis label ${l}`).toMatch(/^\d{1,4}$/);
  });
});
