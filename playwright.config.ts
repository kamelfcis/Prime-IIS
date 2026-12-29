import { defineConfig, devices } from '@playwright/test';

const WEB = 'http://localhost:5173';
const GALLERY = 'http://localhost:5174';
const API = 'http://127.0.0.1:4000';
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_PATH;

// "pnpm test:e2e" builds first, then runs this against the built files.
export default defineConfig({
  testDir: './tests/e2e',
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  // Fonts are drawn slightly differently on each system, so pictures come from Linux only
  snapshotPathTemplate: '{testDir}/__screenshots__/{arg}{ext}',
  ignoreSnapshots: process.platform !== 'linux',
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.02, animations: 'disabled' } },
  use: {
    ...devices['Desktop Chrome'],
    baseURL: WEB,
    trace: 'retain-on-failure',
    ...(executablePath ? { launchOptions: { executablePath } } : {}),
  },
  webServer: [
    {
      command: 'pnpm start:api',
      url: `${API}/health`,
      env: {
        NODE_ENV: 'test',
        HOST: '127.0.0.1',
        PORT: '4000',
        WEB_ORIGINS: WEB,
        DATABASE_URL: 'file:./apps/api/data/e2e.db',
      },
      reuseExistingServer: !process.env.CI,
    },
    {
      command: 'pnpm --filter @prime/web run preview:gallery',
      url: GALLERY,
      reuseExistingServer: !process.env.CI,
    },
    {
      command: 'pnpm --filter @prime/web run preview',
      url: WEB,
      reuseExistingServer: !process.env.CI,
    },
  ],
});
