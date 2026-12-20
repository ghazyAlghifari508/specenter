import { createAuthClient } from 'better-auth/client'
import { getPublicEnv } from '@/lib/env'

/**
 * Better Auth client instance.
 *
 * Communicates with the server-side Better Auth handler at /api/auth.
 * Exposes client-safe authentication operations: sign-in, sign-out,
 * session retrieval, and provider management.
 *
 * An absolute base URL is required by Better Auth's client. It is derived from
 * the public app URL, falling back to the current origin in the browser.
 */
function resolveBaseUrl(): string {
  const configured = getPublicEnv().VITE_APP_URL
  if (configured) {
    return `${configured.replace(/\/+$/, '')}/api/auth`
  }
  if (typeof window !== 'undefined') {
    return `${window.location.origin}/api/auth`
  }
  return 'http://localhost:3000/api/auth'
}

export const authClient = createAuthClient({
  baseURL: resolveBaseUrl(),
})
