import { defineConfig, devices } from '@playwright/test';

const WEB = 'http://localhost:5173';
const API = 'http://127.0.0.1:4000';
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_PATH;

// Runs against the production builds: run "pnpm build" first.
export default defineConfig({
  testDir: './tests/e2e',
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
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
      env: { NODE_ENV: 'test', HOST: '127.0.0.1', PORT: '4000', WEB_ORIGINS: WEB },
      reuseExistingServer: !process.env.CI,
    },
    {
      command: 'pnpm --filter @prime/web run preview',
      url: WEB,
      reuseExistingServer: !process.env.CI,
    },
  ],
});
