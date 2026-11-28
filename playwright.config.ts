import { defineConfig, devices } from '@playwright/test';

/**
 * E2E runs against the STATIC EXPORT, not the dev server, so the tests
 * exercise exactly what gets deployed.
 *
 * Uses the locally installed Chrome and the system WebKit/Firefox only when
 * available, so no browser download is required to run the suite.
 */
/**
 * Locally we drive the installed Chrome so nothing has to be downloaded.
 * In CI there is no system Chrome, so Playwright's own Chromium is used.
 */
const CHANNEL = process.env.CI ? {} : { channel: 'chrome' as const };

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['json', { outputFile: 'output/reports/e2e-results.json' }]],
  use: {
    baseURL: 'http://localhost:4321',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'desktop-chrome',
      use: { ...devices['Desktop Chrome'], ...CHANNEL },
    },
    {
      name: 'mobile-chrome',
      use: { ...devices['Pixel 7'], ...CHANNEL },
    },
  ],
  webServer: {
    command: 'npx serve apps/web/out -l 4321 --no-clipboard',
    url: 'http://localhost:4321',
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
