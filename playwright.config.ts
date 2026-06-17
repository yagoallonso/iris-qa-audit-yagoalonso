import { defineConfig } from '@playwright/test';
import { BASE_URL, tokenHeaders } from './src/config';

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: [['list'], ['html', { open: 'never' }]],
  timeout: 30_000,
  expect: { timeout: 7_000 },
  use: {
    baseURL: BASE_URL,
    extraHTTPHeaders: tokenHeaders(),
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    // 1) Logs in each role once and saves storageState to .auth/<role>.json
    // Each test navigates the SPA + waits up to 10 s for guessed-cred rejection.
    { name: 'setup', testMatch: /.*\.setup\.ts/, timeout: 60_000 },

    // 2) Recon is anonymous-only — no login dependency
    {
      name: 'recon',
      testMatch: /tests\/recon\/.*\.spec\.ts/,
    },

    // 3) API-level checks (the bulk of the audit) reuse those sessions
    {
      name: 'api',
      dependencies: ['setup'],
      testMatch: /tests\/(security|lifecycle|data-integrity)\/.*\.spec\.ts/,
    },

    // 4) A few browser E2E journeys for the critical paths
    {
      name: 'e2e',
      dependencies: ['setup'],
      testMatch: /tests\/e2e\/.*\.spec\.ts/,
    },
  ],
});
