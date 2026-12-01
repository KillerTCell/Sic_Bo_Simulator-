import { defineConfig } from '@playwright/test';

// Uses the locally installed Microsoft Edge (Chromium) so no browser download is needed.
// Change `channel` to 'chrome' or remove it (after `npx playwright install chromium`) on other machines.
const channel = process.env.PW_CHANNEL ?? 'msedge';
// Point the suite at an already-running server (e.g. the production server in a Linux container) instead of building one.
const externalBase = process.env.PW_BASE_URL;

export default defineConfig({
  testDir: 'e2e',
  timeout: 90_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  workers: 4,
  reporter: [['list'], ['json', { outputFile: 'test-results/e2e.json' }]],
  use: { baseURL: externalBase ?? 'http://localhost:4173', channel, reducedMotion: 'reduce', trace: 'retain-on-failure' },
  webServer: externalBase ? undefined : {
    command: 'npm run build && npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: false,
    timeout: 120_000,
  },
  projects: [
    { name: 'desktop', testIgnore: /responsive/, use: { viewport: { width: 1440, height: 900 } } },
    // Required viewports; the responsive spec writes real screenshots to delivery/screenshots/.
    { name: 'v1920', testMatch: /responsive/, use: { viewport: { width: 1920, height: 1080 } } },
    { name: 'v1440', testMatch: /responsive/, use: { viewport: { width: 1440, height: 900 } } },
    { name: 'v1280', testMatch: /responsive/, use: { viewport: { width: 1280, height: 800 } } },
    { name: 'v768', testMatch: /responsive/, use: { viewport: { width: 768, height: 1024 } } },
    { name: 'v390', testMatch: /responsive/, use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
  ],
});
