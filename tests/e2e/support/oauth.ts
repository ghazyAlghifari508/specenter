import { randomInt, randomUUID } from 'node:crypto'
import { expect, type Page } from '@playwright/test'
import { E2E_BASE_URL } from './environment'
import { encodeIdentity, type ProviderIdentity } from './providers'

const AUTHORIZE_URLS = {
  google: /^https:\/\/accounts\.google\.com\//,
  github: /^https:\/\/github\.com\/login\/oauth\/authorize/,
} as const

export function newIdentity(name: string): ProviderIdentity {
  const id = randomUUID()
  return { id, name, email: `e2e-${id}@example.test` }
}

/**
 * Approves the sign-in at the provider's page. The provider is the only part
 * that is imitated: the app's own callback exchanges the code, creates the
 * account and sets the session cookie.
 */
export async function approveSignIn(
  page: Page,
  provider: keyof typeof AUTHORIZE_URLS,
  identity: ProviderIdentity,
): Promise<void> {
  // A reverse proxy tells the app who the visitor is. Sign-in attempts are
  // limited per visitor, and every identity here is a visitor of its own.
  const address = `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}`
  await page.route(`${E2E_BASE_URL}/api/auth/**`, (route) =>
    route.continue({ headers: { ...route.request().headers(), 'x-forwarded-for': address } }),
  )
  await page.route(AUTHORIZE_URLS[provider], async (route) => {
    const request = new URL(route.request().url()).searchParams
    const callback = new URL(request.get('redirect_uri') ?? '')
    expect(callback.origin).toBe(E2E_BASE_URL)
    callback.searchParams.set('code', encodeIdentity(identity))
    callback.searchParams.set('state', request.get('state') ?? '')
    await route.fulfill({
      contentType: 'text/html',
      body: `<script>location.replace(${JSON.stringify(callback.toString())})</script>`,
    })
  })
}
