import { defineConfig, devices } from '@playwright/test';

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
  use: { baseURL: externalBase ?? 'http://localhost:4173', reducedMotion: 'reduce', trace: 'retain-on-failure' },
  webServer: externalBase ? undefined : {
    command: 'npm run build && npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: false,
    timeout: 120_000,
  },
  projects: [
    // Functional + visual suite on Microsoft Edge (Chromium) at a laptop size.
    { name: 'desktop', testIgnore: /(responsive|crossbrowser)/, use: { viewport: { width: 1440, height: 900 }, channel } },
    // Every required viewport (each test opens its own context with the right size, touch and orientation) and the functional-at-every-size suite.
    { name: 'responsive', testMatch: /responsive-/, use: { channel } },
    // Real browser engines. Mobile/tablet projects are Playwright device EMULATION (viewport, user agent, touch), not physical devices.
    { name: 'firefox', testMatch: /crossbrowser/, use: { ...devices['Desktop Firefox'], viewport: { width: 1280, height: 800 } } },
    { name: 'webkit', testMatch: /crossbrowser/, use: { ...devices['Desktop Safari'], viewport: { width: 1280, height: 800 } } },
    { name: 'iphone-safari', testMatch: /crossbrowser/, use: { ...devices['iPhone 14'] } },
    { name: 'android-chrome', testMatch: /crossbrowser/, use: { ...devices['Pixel 7'], channel } },
    { name: 'ipad', testMatch: /crossbrowser/, use: { ...devices['iPad (gen 7)'] } },
  ],
});
