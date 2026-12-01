import { expect, test } from '@playwright/test';
import { openDetails } from './helpers';
import { readDice, watchConsole } from './helpers';

const HEAD = 'roundId,timestamp,casino,gameProfile,table,dice1,dice2,dice3,dataSource';
const GOOD = [
  HEAD,
  'H1,2026-01-01T10:00:00Z,Test Venue,Profile A,T1,1,2,3,user file',
  'H2,2026-01-01T10:01:00Z,Test Venue,Profile A,T1,6,6,6,user file',
  'H2,2026-01-01T10:01:00Z,Test Venue,Profile A,T1,6,6,6,user file', // exact duplicate
  'H3,not-a-date,Test Venue,Profile A,T1,1,1,1,user file', // malformed
  'H4,2026-01-01T10:03:00Z,Test Venue,Profile A,T1,9,1,1,user file', // invalid dice
  'H5,2026-01-01T10:04:00Z,Test Venue,Profile A,T1,3,3,4,user file',
].join('\n');

test.describe('Historical import, replay and manual log', () => {
  test('import validation reports duplicates and malformed rows; saved dataset is labelled user-supplied', async ({ page }) => {
    const c = watchConsole(page);
    await page.goto('/#/data');
    await expect(page.getByTestId('no-datasets')).toBeVisible();
    await openDetails(page, 'Advanced import');
    await page.getByTestId('import-paste').fill(GOOD);
    await page.getByTestId('import-parse').click();
    const res = page.getByTestId('import-result');
    await expect(res).toContainText('3 rounds ready to import');
    await expect(res).toContainText('2 rows skipped');
    await expect(res).toContainText('1 duplicates removed');
    await expect(res).toContainText('Malformed timestamp');
    await expect(res).toContainText('Invalid dice');
    await page.getByLabel('Dataset name').fill('Unit data');
    await page.getByTestId('import-save').click();
    await expect(page.getByTestId('import-msg')).toContainText('3 rounds');
    await expect(page.getByTestId('dataset-table')).toContainText('Source not independently verified');
    await page.getByRole('button', { name: 'Frequency check' }).click();
    await expect(page.getByText(/Not a prediction system/)).toBeVisible();
    expect(c.errors).toEqual([]);
  });

  test('file upload of JSON works', async ({ page }) => {
    await page.goto('/#/data');
    const json = JSON.stringify([{ roundId: 'J1', timestamp: '2026-02-01T00:00:00Z', casino: 'C', gameProfile: 'P', dice: [2, 3, 4], dataSource: 'file' }]);
    await page.getByTestId('import-file').setInputFiles({ name: 'rounds.json', mimeType: 'application/json', buffer: Buffer.from(json) });
    await expect(page.getByTestId('import-result')).toContainText('1 rounds ready to import');
  });

  test('bad files produce errors and cannot be saved', async ({ page }) => {
    await page.goto('/#/data');
    await openDetails(page, 'Advanced import');
    await page.getByTestId('import-paste').fill('hello,world\n1,2');
    await page.getByTestId('import-parse').click();
    await expect(page.getByTestId('import-result')).toContainText('lacks required');
    await expect(page.getByTestId('import-save')).toBeDisabled();
  });

  test('historical replay reveals recorded outcomes only after lock, in original order, with source ids', async ({ page }) => {
    await page.goto('/#/data');
    await openDetails(page, 'Advanced import');
    await page.getByTestId('import-paste').fill(GOOD);
    await page.getByTestId('import-parse').click();
    await page.getByLabel('Dataset name').fill('Replay set');
    await page.getByTestId('import-save').click();
    await page.goto('/#/play');
    await page.getByLabel('Result source').selectOption('historical');
    await page.getByLabel('Imported dataset').selectOption({ label: 'Replay set (3 rounds)' });
    await page.getByTestId('start-session').click();
    await expect(page.getByTestId('data-label')).toContainText('USER-SUPPLIED');
    await expect(page.getByText('Retrospective mode')).toBeVisible();
    await expect(page.locator('.dice-row .die.empty')).toHaveCount(3); // nothing revealed before lock
    await page.getByTestId('pos-anyTriple').click();
    await page.getByTestId('confirm').click();
    await expect(page.getByTestId('round-outcome')).toContainText('1-2-3');
    expect(await readDice(page)).toEqual([1, 2, 3]);
    await expect(page.getByTestId('round-outcome')).toContainText('Source round H1');
    await page.getByTestId('pos-anyTriple').click();
    await page.getByTestId('confirm').click();
    await expect(page.getByTestId('round-outcome')).toContainText('6-6-6');
    await expect(page.getByTestId('round-outcome')).toContainText('Winning positions: Any Triple');
    await page.getByTestId('pos-small').click();
    await page.getByTestId('confirm').click();
    await expect(page.getByTestId('round-outcome')).toContainText('3-3-4');
    // dataset exhausted
    await page.getByTestId('pos-small').click();
    await expect(page.getByTestId('confirm')).toBeDisabled();
    await expect(page.getByTestId('notice')).toContainText('Dataset exhausted');
  });

  test('historical mode without a dataset cannot start', async ({ page }) => {
    await page.goto('/#/play');
    await page.getByLabel('Result source').selectOption('historical');
    await page.getByTestId('start-session').click();
    await expect(page.getByRole('alert')).toContainText('Choose an imported dataset');
  });

  test('manual observation log: validation, save, CSV export, delete, convert to dataset', async ({ page }) => {
    await page.goto('/#/data');
    await page.getByTestId('obs-add').click();
    await expect(page.getByTestId('obs-errors')).toContainText('1 to 6');
    await page.getByTestId('obs-d1-2').click(); await page.getByTestId('obs-d2-5').click(); await page.getByTestId('obs-d3-5').click();
    await openDetails(page, 'More details');
    await page.getByTestId('obs-casino').fill('Venue X'); await page.getByTestId('obs-game').fill('Game Y');
    await page.getByLabel('Observation notes').fill('seen on terminal, row 3');
    await page.getByTestId('obs-add').click();
    await expect(page.getByTestId('obs-table')).toContainText('2-5-5');
    await expect(page.getByTestId('obs-table')).toContainText('seen on terminal');
    const dl = page.waitForEvent('download');
    await page.getByTestId('obs-export').click();
    const d = await dl;
    expect(d.suggestedFilename()).toBe('manual-observations.csv');
    const text = await (await import('node:fs/promises')).readFile((await d.path())!, 'utf8');
    expect(text).toContain('manual observation (user-entered)');
    expect(text).toContain('2,5,5,12');
    await page.getByRole('button', { name: 'Use these for replay' }).click();
    await expect(page.getByTestId('dataset-table')).toContainText('Entered results');
    await page.getByRole('button', { name: /Delete observation/ }).click();
    await expect(page.getByTestId('obs-table')).toHaveCount(0);
  });

  test('manual observation rejects future times', async ({ page }) => {
    await page.goto('/#/data');
    await page.getByTestId('obs-d1-1').click(); await page.getByTestId('obs-d2-1').click(); await page.getByTestId('obs-d3-1').click();
    await openDetails(page, 'More details');
    await page.getByTestId('obs-casino').fill('V'); await page.getByTestId('obs-game').fill('G');
    await page.getByLabel('Observation date and time').fill('2999-01-01T10:00');
    await page.getByTestId('obs-add').click();
    await expect(page.getByTestId('obs-errors')).toContainText('future');
  });
});
