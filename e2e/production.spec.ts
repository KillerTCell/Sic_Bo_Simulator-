import { execSync } from 'node:child_process';
import { expect, test } from '@playwright/test';
import { startSimSession } from './helpers';

// These run only against the production server (`npm start`, or the Linux container), selected with PW_BASE_URL.
// The static-site / vite-preview run skips them because those hosts have no /health route.
const prod = !!process.env.PW_BASE_URL;
test.skip(!prod, 'needs PW_BASE_URL pointing at the production server (server/index.mjs)');

test.describe('production server', () => {
  test('GET /health is healthy, fast, JSON and non-sensitive', async ({ request }) => {
    const t0 = Date.now();
    const r = await request.get('/health');
    expect(Date.now() - t0).toBeLessThan(1000);
    expect(r.status()).toBe(200);
    expect(r.headers()['content-type']).toContain('application/json');
    const j = await r.json();
    expect(j).toMatchObject({ status: 'ok', service: 'sic-bo-simulator', mode: 'virtual-money-simulation', liveApi: 'not-configured' });
    expect(JSON.stringify(j)).not.toMatch(/key|secret|token|password/i);
    expect((await request.head('/health')).status()).toBe(200);
  });

  test('app shell and assets: security headers, caching, compression', async ({ request }) => {
    const index = await request.get('/');
    expect(index.status()).toBe(200);
    const h = index.headers();
    expect(h['content-security-policy']).toContain("default-src 'none'");
    expect(h['x-content-type-options']).toBe('nosniff');
    expect(h['x-frame-options']).toBe('DENY');
    expect(h['cache-control']).toBe('no-cache');
    const html = await index.text();
    const asset = /\/assets\/index-[\w-]+\.js/.exec(html)?.[0];
    expect(asset, 'entry script referenced from index.html').toBeTruthy();
    const js = await request.get(asset!);
    expect(js.status()).toBe(200);
    expect(js.headers()['cache-control']).toBe('public, max-age=31536000, immutable');
    expect(js.headers()['content-type']).toContain('javascript');
    expect(['br', 'gzip']).toContain(js.headers()['content-encoding']);
  });

  test('missing files are 404, other methods are 405, nothing outside dist is reachable', async ({ request }) => {
    expect((await request.get('/assets/does-not-exist.js')).status()).toBe(404);
    expect((await request.post('/')).status()).toBe(405);
    for (const p of ['/package.json', '/server/index.mjs', '/.env', '/.git/config', '/render.yaml', '/..%2fpackage.json']) {
      const r = await request.get(p);
      expect(await r.text(), p).not.toMatch(/"scripts"|createServer|\[core\]|services:/);   // never a repo file, whatever the status
    }
  });

  test('server console and browser console are clean while using the production build', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await startSimSession(page);
    await page.getByTestId('pos-big').click(); await page.getByTestId('confirm').click();
    await expect(page.getByTestId('round-outcome')).toBeVisible();
    for (const r of ['lab', 'analytics', 'history', 'data', 'rules']) { await page.goto(`/#/${r}`); await expect(page.locator('main h1').first()).toBeVisible(); }
    expect(errors).toEqual([]);
  });

  test('statistical simulation runs in a Web Worker on the production build', async ({ page }) => {
    await page.goto('/#/lab');
    await page.getByTestId('lab-trials').selectOption('100000');
    await page.getByTestId('lab-run').click();
    await expect(page.getByTestId('sim-result')).toBeVisible({ timeout: 60_000 });
    await expect(page.getByTestId('sim-result')).toContainText('SIMULATED RESULTS');
  });

  test('recovery: the server is restarted and the browser keeps the virtual session', async ({ page, request }) => {
    const restart = process.env.PW_RESTART_CMD;
    test.skip(!restart, 'set PW_RESTART_CMD (e.g. "docker restart sicbo-prod") to exercise a restart');
    await startSimSession(page, '175');
    await page.getByTestId('chip-500').click(); await page.getByTestId('pos-big').click();
    execSync(restart!, { stdio: 'inherit', timeout: 60_000 });
    await expect.poll(async () => (await request.get('/health').then((r) => r.status()).catch(() => 0)), { timeout: 45_000 }).toBe(200);
    await page.reload();
    await expect(page.getByTestId('balance')).toContainText('175.00');
    await expect(page.getByTestId('pending')).toContainText('A$5.00');
  });
});
