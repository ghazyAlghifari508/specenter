import { resolve } from 'node:path'
import { loadProjectEnv } from '../../../scripts/lib/load-env.mjs'

/**
 * The E2E environment: its own ports, its own disposable database and no real
 * credentials. Only the PostgreSQL server address is taken from the project
 * configuration; the configured database itself is never opened.
 */

export const E2E_DATABASE = 'specenter_e2e'
export const E2E_BASE_URL = 'http://localhost:3102'
/** Stands in for the AI, OAuth and payment providers. */
export const E2E_PROVIDERS_URL = 'http://127.0.0.1:3103'

export const E2E_PRO_MONTHLY_IDR = 79_000

const rootDir = resolve(import.meta.dirname, '../../..')
export const E2E_OUTPUT_DIR = resolve(rootDir, 'node_modules/.cache/specenter-e2e')

function e2eDatabaseUrl(): string {
  loadProjectEnv(rootDir)
  const configured = process.env.DATABASE_URL
  if (!configured) {
    throw new Error('DATABASE_URL is required to locate the PostgreSQL server for E2E tests.')
  }
  const url = new URL(configured)
  url.pathname = `/${E2E_DATABASE}`
  return url.toString()
}

/** Points this process, and the processes it starts, at the E2E environment. */
export function applyE2eEnvironment(): void {
  Object.assign(process.env, {
    DATABASE_URL: e2eDatabaseUrl(),
    PORT: new URL(E2E_BASE_URL).port,
    APP_URL: E2E_BASE_URL,
    VITE_APP_URL: E2E_BASE_URL,
    VITE_SENTRY_DSN: '',
    BETTER_AUTH_URL: E2E_BASE_URL,
    BETTER_AUTH_SECRET: 'e2e-only-secret-that-signs-nothing-real',
    GOOGLE_CLIENT_ID: 'e2e-google-client',
    GOOGLE_CLIENT_SECRET: 'e2e-google-secret',
    GITHUB_CLIENT_ID: 'e2e-github-client',
    GITHUB_CLIENT_SECRET: 'e2e-github-secret',
    NINE_ROUTER_BASE_URL: `${E2E_PROVIDERS_URL}/v1`,
    NINE_ROUTER_API_KEY: 'e2e-key',
    NINE_ROUTER_MODEL: 'e2e-model',
    MIDTRANS_SERVER_KEY: 'e2e-midtrans-server',
    MIDTRANS_CLIENT_KEY: 'e2e-midtrans-client',
    MIDTRANS_IS_PRODUCTION: 'false',
    MIDTRANS_CURRENCY: 'IDR',
    MIDTRANS_PRICE_PRO_MONTHLY_IDR: String(E2E_PRO_MONTHLY_IDR),
    ADMIN_EMAILS: '',
    CONTACT_DELIVERY_WEBHOOK_URL: '',
    CONTACT_DELIVERY_TOKEN: '',
    SENTRY_DSN: '',
    LOG_LEVEL: 'warn',
  })
}
