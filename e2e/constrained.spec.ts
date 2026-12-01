import { expect, test } from '@playwright/test';

// Free hosting means small servers - but this app does its heavy work in the visitor's browser (Web Workers), so the real
// risk is a weak visitor device. Emulate one: Chromium CPU throttled 6x, then run the largest interactive simulation.
test.describe('constrained CPU', () => {
  test('100,000 simulated sessions on a 6x-throttled CPU: completes, never blocks the main thread for long, and Cancel works', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'CPU throttling uses the Chromium DevTools protocol');
    const cdp = await page.context().newCDPSession(page);
    await page.goto('/#/lab');
    await expect(page.getByTestId('lab-run')).toBeVisible();
    await page.evaluate(() => {
      (window as unknown as { __long: number[] }).__long = [];
      new PerformanceObserver((l) => l.getEntries().forEach((e) => (window as unknown as { __long: number[] }).__long.push(e.duration))).observe({ entryTypes: ['longtask'] });
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
    await page.getByTestId('lab-trials').selectOption('100000');
    await page.getByTestId('lab-run').click();
    await expect(page.getByTestId('sim-result')).toBeVisible({ timeout: 80_000 });
    const longest = Math.max(0, ...(await page.evaluate(() => (window as unknown as { __long: number[] }).__long)));
    expect(longest, `longest main-thread task ${Math.round(longest)} ms`).toBeLessThan(1000);

    // Cancel a second run mid-way: the page stays responsive and nothing is saved for the cancelled run.
    await page.getByTestId('lab-trials').selectOption('1000000');
    await page.getByTestId('lab-run').click();
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByText(/Simulation cancelled/)).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId('lab-run')).toBeEnabled();
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  });
});
