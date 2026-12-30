import { defineConfig, devices } from '@playwright/test'
import { applyE2eEnvironment, E2E_BASE_URL } from './tests/e2e/support/environment'

// Tests create accounts and projects, so they run against their own server and
// database, never against a running `pnpm dev` and its data.
applyE2eEnvironment()

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: 'html',
  use: {
    baseURL: E2E_BASE_URL,
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    command: 'pnpm exec tsx tests/e2e/support/server.ts',
    url: `${E2E_BASE_URL}/login`,
    // An already running server would hold the records of an earlier run.
    reuseExistingServer: false,
    timeout: 300_000,
    stdout: 'ignore',
    stderr: 'pipe',
  },
})
