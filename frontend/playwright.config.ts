import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/global-setup.ts',
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: 0,
  maxFailures: process.env.CI ? 1 : undefined,
  timeout: 60000,
  expect: { timeout: 15000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://127.0.0.1:4173',
    locale: 'fa-IR',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
    {
      name: 'firefox',
      testMatch: ['**/smoke.spec.ts', '**/mobile-auth.spec.ts', '**/product-revision.spec.ts'],
      use: { browserName: 'firefox' },
    },
    {
      name: 'webkit',
      testMatch: ['**/smoke.spec.ts', '**/mobile-auth.spec.ts', '**/product-revision.spec.ts'],
      use: { browserName: 'webkit' },
    },
  ],
})
