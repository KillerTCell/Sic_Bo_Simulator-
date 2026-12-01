import { expect, test } from '@playwright/test';
import { POSITION_IDS, balanceCents, oracleOdds, parseMoney, readDice, startSimSession, watchConsole } from './helpers';

test.describe('Play: session, betting board and settlement', () => {
  test('setup defaults: A$100 virtual balance, simulated label, live mode disabled, honest profile facts', async ({ page }) => {
    const c = watchConsole(page);
    await page.goto('/#/play');
    await expect(page.getByLabel('Starting virtual balance')).toHaveValue('100');
    await expect(page.locator('option', { hasText: 'Verified Live Results — unavailable' })).toBeDisabled();
    await expect(page.getByTestId('profile-facts')).toContainText('VERIFIED');
    await expect(page.getByTestId('casino-select')).toHaveValue('The Star Gold Coast');
    await expect(page.getByTestId('variant-select')).toContainText('Sic Bo — dealer table');
    await expect(page.getByText('Virtual money · educational only')).toBeVisible();
    // the unavailable live mode is explained, not hidden
    await page.getByText('Why is “Verified Live Results” unavailable?').click();
    await expect(page.getByTestId('live-status')).toContainText('no authorised result feed');
    await page.getByTestId('start-session').click();
    await expect(page.getByTestId('data-label')).toHaveText('SIMULATED RESULTS');
    await expect(page.getByTestId('virtual-flag')).toContainText('no monetary value');
    await expect(page.getByTestId('balance')).toHaveText('A$100.00');
    await expect(page.getByTestId('bet-state')).toHaveText('Betting open');
    expect(c.errors).toEqual([]);
  });

  test('rejects an invalid starting balance and enforces the minimum', async ({ page }) => {
    await page.goto('/#/play');
    await page.getByLabel('Starting virtual balance').fill('0.50');
    await page.getByTestId('start-session').click();
    await expect(page.getByRole('alert')).toContainText('at least');
    await page.getByLabel('Starting virtual balance').fill('abc');
    await page.getByTestId('start-session').click();
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(page.getByTestId('balance')).toHaveCount(0);
  });

  test('chip placement, per-position totals, Undo and Clear Bets', async ({ page }) => {
    await startSimSession(page);
    await page.getByTestId('chip-500').click();
    await expect(page.getByTestId('chip-500')).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('pos-big').click();
    await page.getByTestId('pos-big').click();
    await page.getByTestId('chip-100').click();
    await page.getByTestId('pos-total-10').click();
    await expect(page.getByTestId('stake-big')).toHaveText('10');
    await expect(page.getByTestId('stake-total-10')).toHaveText('1');
    await expect(page.getByTestId('pending')).toHaveText('A$11.00');
    await expect(page.getByTestId('available')).toHaveText('A$89.00');
    await expect(page.getByTestId('balance')).toHaveText('A$100.00');
    await expect(page.getByTestId('bet-summary')).toContainText('Big');
    await page.getByTestId('undo').click();
    await expect(page.getByTestId('pending')).toHaveText('A$10.00');
    await expect(page.getByTestId('stake-total-10')).toHaveCount(0);
    await page.getByTestId('clear').click();
    await expect(page.getByTestId('pending')).toHaveText('A$0.00');
    await expect(page.getByTestId('confirm')).toBeDisabled();
    await expect(page.getByTestId('undo')).toBeDisabled();
  });

  test('right-click and Delete remove one chip; keyboard Enter places one', async ({ page }) => {
    await startSimSession(page);
    const cell = page.getByTestId('pos-double-3');
    await cell.click(); await cell.click(); await cell.click();
    await expect(page.getByTestId('stake-double-3')).toHaveText('3');
    await cell.click({ button: 'right' });
    await expect(page.getByTestId('stake-double-3')).toHaveText('2');
    await cell.focus();
    await page.keyboard.press('Delete');
    await expect(page.getByTestId('stake-double-3')).toHaveText('1');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('stake-double-3')).toHaveText('2');
  });

  test('cannot wager more than the available virtual balance', async ({ page }) => {
    await startSimSession(page, '3');
    await page.getByTestId('chip-100').click();
    for (let i = 0; i < 3; i++) await page.getByTestId('pos-small').click();
    await expect(page.getByTestId('available')).toHaveText('A$0.00');
    await page.getByTestId('pos-big').click();
    await expect(page.getByTestId('notice')).toContainText('Not enough virtual balance');
    await expect(page.getByTestId('pending')).toHaveText('A$3.00');
  });

  test('EVERY betting position can take a chip, and settlement matches the independent oracle', async ({ page }) => {
    const c = watchConsole(page);
    await startSimSession(page, '500');
    expect(POSITION_IDS.length).toBe(50);
    for (let round = 0; round < 4; round++) {
      const before = await balanceCents(page);
      for (const id of POSITION_IDS) await page.getByTestId(`pos-${id}`).click();
      await expect(page.getByTestId('pending')).toHaveText('A$50.00');
      await page.getByTestId('confirm').click();
      await expect(page.getByTestId('round-outcome')).toBeVisible();
      const dice = await readDice(page);
      expect(dice).toHaveLength(3);
      // net = Σ (win ? odds : -1) over 50 A$1 positions
      let expectedNet = 0;
      for (const id of POSITION_IDS) {
        const o = oracleOdds(id, dice);
        expectedNet += o > 0 ? o : -1;
        const cell = page.getByTestId(`pos-${id}`);
        if (o > 0) await expect(cell, `${id} should be highlighted for ${dice}`).toHaveClass(/\bwin\b/);
        else await expect(cell, `${id} should not be highlighted for ${dice}`).not.toHaveClass(/\bwin\b/);
      }
      const after = await balanceCents(page);
      expect(after - before, `round ${round + 1} dice ${dice}`).toBe(expectedNet * 100);
      await expect(page.getByTestId('prev-pl')).toContainText(String(Math.abs(expectedNet)));
    }
    expect(c.errors).toEqual([]);
  });

  test('settlement reconciles across rounds: balance = start + Σ net; turnover matches', async ({ page }) => {
    await startSimSession(page, '200');
    let turnover = 0;
    for (let i = 0; i < 5; i++) {
      await page.getByTestId('chip-200').click();
      await page.getByTestId('pos-small').click();
      await page.getByTestId('chip-100').click();
      await page.getByTestId('pos-anyTriple').click();
      turnover += 300;
      await page.getByTestId('confirm').click();
      await expect(page.getByTestId('round-outcome')).toBeVisible();
    }
    const bal = await balanceCents(page);
    const net = parseMoney((await page.getByTestId('net').textContent())!);
    expect(bal).toBe(20_000 + net);
    expect(parseMoney((await page.getByTestId('turnover').textContent())!)).toBe(turnover);
    expect(bal).toBeGreaterThanOrEqual(0);
  });

  test('Repeat Previous Bets requires deliberate confirmation', async ({ page }) => {
    await startSimSession(page);
    await page.getByTestId('chip-200').click();
    await page.getByTestId('pos-big').click();
    await page.getByTestId('confirm').click();
    await expect(page.getByTestId('round-outcome')).toBeVisible();
    await page.getByTestId('repeat').click();
    await expect(page.getByRole('dialog', { name: 'Repeat previous bets?' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('pending')).toHaveText('A$0.00');
    await page.getByTestId('repeat').click();
    await page.getByTestId('repeat-confirm').click();
    await expect(page.getByTestId('pending')).toHaveText('A$2.00');
    await expect(page.getByTestId('stake-big')).toHaveText('2');
    // loading the bets does not place them: round number is unchanged until Confirm
    await expect(page.getByTestId('round-no')).toHaveText('2');
  });

  test('End Session: confirmation, final report, history entry, new session is explicit', async ({ page }) => {
    await startSimSession(page);
    await page.getByTestId('pos-big').click();
    await page.getByTestId('confirm').click();
    await expect(page.getByTestId('round-outcome')).toBeVisible();
    await page.getByTestId('end-session').click();
    await expect(page.getByRole('dialog', { name: 'End this session?' })).toBeVisible();
    await page.getByRole('button', { name: 'Keep playing' }).click();
    await expect(page.getByTestId('balance')).toBeVisible();
    await page.getByTestId('end-session').click();
    await page.getByTestId('end-confirm').click();
    const report = page.getByTestId('session-report');
    await expect(report).toContainText('SIMULATED RESULTS');
    await expect(report).toContainText('Total wagered');
    await page.getByTestId('report-close').click();
    await expect(page.getByTestId('setup')).toBeVisible(); // no auto-restart
    await page.goto('/#/history');
    await expect(page.getByTestId('sessions-table').locator('tbody tr')).toHaveCount(1);
  });

  test('budget exhaustion stops the session and shows the final report (no credit, no top-up)', async ({ page }) => {
    await startSimSession(page, '1');
    for (let i = 0; i < 400; i++) {
      if (await page.getByTestId('session-report').isVisible()) break;
      await page.getByTestId('chip-100').click();
      await page.getByTestId('pos-total-4').click();
      await page.getByTestId('confirm').click();
      await expect(page.getByTestId('round-outcome').or(page.getByTestId('session-report'))).toBeVisible();
    }
    await expect(page.getByTestId('session-report')).toBeVisible();
    await expect(page.getByText(/virtual budget is exhausted/)).toBeVisible();
    await page.getByTestId('report-close').click();
    await expect(page.getByTestId('setup')).toBeVisible();
  });

  test('data persists across a browser refresh: active session, chips and history', async ({ page }) => {
    await startSimSession(page);
    await page.getByTestId('chip-500').click();
    await page.getByTestId('pos-small').click();
    await page.getByTestId('confirm').click();
    await expect(page.getByTestId('round-outcome')).toBeVisible();
    const bal = await page.getByTestId('balance').textContent();
    await page.getByTestId('chip-200').click();
    await page.getByTestId('pos-anyTriple').click();
    await expect(page.getByTestId('stake-anyTriple')).toHaveText('2');
    await page.reload();
    await expect(page.getByTestId('balance')).toHaveText(bal!);
    await expect(page.getByTestId('stake-anyTriple')).toHaveText('2');
    await expect(page.getByTestId('round-no')).toHaveText('2');
    await expect(page.getByTestId('history-strip')).toBeVisible();
    // finish and make sure history survives another refresh
    await page.getByTestId('clear').click();
    await page.getByTestId('end-session').click();
    await page.getByTestId('end-confirm').click();
    await page.getByTestId('report-close').click();
    await page.goto('/#/history');
    await page.reload();
    await expect(page.getByTestId('sessions-table').locator('tbody tr')).toHaveCount(1);
  });

  test('manual result mode: validation, labelled retrospective settlement, void round', async ({ page }) => {
    await page.goto('/#/play');
    await page.getByLabel('Result source').selectOption('manual');
    await page.getByTestId('start-session').click();
    await expect(page.getByTestId('data-label')).toContainText('MANUALLY ENTERED');
    await expect(page.getByText('Retrospective mode')).toBeVisible();
    await page.getByTestId('chip-500').click();
    await page.getByTestId('pos-big').click();
    await page.getByTestId('pos-total-10').click();
    await page.getByTestId('confirm').click();
    await expect(page.getByTestId('bet-state')).toHaveText('Bets locked');
    await expect(page.getByTestId('manual-form')).toBeVisible();
    await page.getByTestId('manual-submit').click();
    await expect(page.getByRole('alert')).toContainText('Each die must be a whole number from 1 to 6');
    await page.getByTestId('manual-d1').fill('7'); await page.getByTestId('manual-d2').fill('3'); await page.getByTestId('manual-d3').fill('4');
    await page.getByTestId('manual-casino').fill('Observed venue');
    await page.getByTestId('manual-submit').click();
    await expect(page.getByRole('alert')).toContainText('1 to 6');
    await page.getByTestId('manual-d1').fill('3');
    await page.getByTestId('manual-submit').click();
    await expect(page.getByTestId('round-outcome')).toContainText('3-3-4 (total 10');
    // small (not offered) … Big loses, Total 10 wins 6:1 → +30 −5 = +25
    expect(await balanceCents(page)).toBe(10_000 + 3000 - 500);
    // void round returns stakes
    await page.getByTestId('pos-small').click();
    await page.getByTestId('confirm').click();
    await page.getByTestId('manual-void').click();
    await expect(page.getByTestId('round-outcome')).toContainText('No spin');
    expect(await balanceCents(page)).toBe(10_000 + 3000 - 500);
  });

  test('console stays clean while navigating every page', async ({ page }) => {
    const c = watchConsole(page);
    await startSimSession(page);
    for (const p of ['lab', 'analytics', 'history', 'data', 'rules', 'play']) {
      await page.getByTestId(`nav-${p}`).click();
      await expect(page.locator('main h1, main h2').first()).toBeVisible();
    }
    expect(c.errors).toEqual([]);
  });
});
