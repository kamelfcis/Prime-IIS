import { chromium, defineConfig, devices } from '@playwright/test';
import { OWNER, OWNER_STATE } from './tests/e2e/accounts';

const WEB = 'http://localhost:5173';
const GALLERY = 'http://localhost:5174';
const API = 'http://127.0.0.1:4000';
const DATABASE = 'apps/api/data/e2e.db';
const STORAGE = 'apps/api/data/e2e-storage';
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_PATH;
/** The same journeys in another browser, for example E2E_BROWSER=webkit, the one inside Safari. */
const OTHERS = { firefox: devices['Desktop Firefox'], webkit: devices['Desktop Safari'] };
const wanted = process.env.E2E_BROWSER || 'chromium';
const other = wanted === 'chromium' ? undefined : (wanted as keyof typeof OTHERS);
if (other && !OTHERS[other]) throw new Error(`E2E_BROWSER cannot be ${other}`);

// "pnpm test:e2e" builds first, then runs this against the built files.
export default defineConfig({
  testDir: './tests/e2e',
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  // Fonts are drawn slightly differently on each system, so pictures come from Linux only
  snapshotPathTemplate: '{testDir}/__screenshots__/{arg}{ext}',
  ignoreSnapshots: process.platform !== 'linux' || other !== undefined,
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.02, animations: 'disabled' } },
  use: {
    ...(other ? OTHERS[other] : devices['Desktop Chrome']),
    baseURL: WEB,
    trace: 'retain-on-failure',
    ...(executablePath && !other ? { launchOptions: { executablePath } } : {}),
  },
  projects: [
    { name: 'sign in', testMatch: 'sign-in.setup.ts' },
    {
      name: other ?? 'chromium',
      testIgnore: [
        'switching.spec.ts',
        'content.spec.ts',
        // Pictures and buttons are the same everywhere, so one browser is enough
        ...(other ? ['visual.spec.ts', 'components.spec.ts'] : []),
      ],
      use: { storageState: OWNER_STATE },
      dependencies: ['sign in'],
    },
    // These change what every visitor sees, so they run at the end, one after the other
    {
      name: 'switching',
      testMatch: 'switching.spec.ts',
      use: { storageState: OWNER_STATE },
      dependencies: [other ?? 'chromium'],
    },
    {
      name: 'content',
      testMatch: 'content.spec.ts',
      use: { storageState: OWNER_STATE },
      dependencies: ['switching'],
    },
  ],
  webServer: [
    {
      command: `node tests/e2e/prepare.mjs ${DATABASE} ${STORAGE} ${OWNER.email} "${OWNER.password}" && pnpm start:api`,
      url: `${API}/health`,
      env: {
        NODE_ENV: 'test',
        HOST: '127.0.0.1',
        PORT: '4000',
        WEB_ORIGINS: WEB,
        // Never the real buckets, even if .env has a key
        ...Object.fromEntries(
          ['ACCOUNT_ID', 'ACCESS_KEY_ID', 'SECRET_ACCESS_KEY', 'PUBLIC_BUCKET', 'PRIVATE_BUCKET']
            .concat('SITE_BUCKET', 'PUBLIC_BASE_URL')
            .map((name) => [`R2_${name}`, '']),
        ),
        // Never a real email
        RESEND_API_KEY: '',
        CHROMIUM_PATH: executablePath ?? chromium.executablePath(),
        STORAGE_DIR: `./${STORAGE}`,
        DATABASE_URL: `file:./${DATABASE}`,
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
      // The finished pages that the API writes
      env: { STORAGE_DIR: `./${STORAGE}` },
      reuseExistingServer: !process.env.CI,
    },
  ],
});
