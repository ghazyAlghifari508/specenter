import '@tanstack/react-start/server-only'
import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { bearer } from 'better-auth/plugins'
import { deviceAuthorization } from 'better-auth/plugins/device-authorization'
import { tanstackStartCookies } from 'better-auth/tanstack-start'
import { getDatabase } from '@/db'
import * as schema from '@/db/schema'
import { getServerEnv, requireServerEnvKeys } from '@/server/env'
import { createServerLogger } from '@/server/logger'

const log = createServerLogger({ name: 'auth' })

/**
 * Builds the Better Auth instance.
 *
 * Lazy by design: module evaluation must not require database connectivity so
 * unrelated frontend modules keep compiling and building without a database.
 *
 * Security decisions (see docs/backend/authentication.md):
 * - `account.accountLinking.enabled = false` disables implicit account
 *   linking. Signing in with a second provider on an existing email returns
 *   Better Auth's `account not linked` error instead of silently attaching the
 *   provider to that user, which would be an account-takeover path.
 * - `trustedOrigins` is an explicit origin list; no wildcard is configured.
 */
function createAuthInstance() {
  const env = requireServerEnvKeys([
    'BETTER_AUTH_SECRET',
    'BETTER_AUTH_URL',
    'GOOGLE_CLIENT_ID',
    'GOOGLE_CLIENT_SECRET',
    'GITHUB_CLIENT_ID',
    'GITHUB_CLIENT_SECRET',
  ])

  const db = getDatabase()
  const appUrl = getServerEnv().APP_URL
  const trustedOrigins = Array.from(new Set([env.BETTER_AUTH_URL, appUrl ?? env.BETTER_AUTH_URL]))

  return betterAuth({
    database: drizzleAdapter(db, {
      provider: 'pg',
      schema: {
        user: schema.user,
        session: schema.session,
        account: schema.account,
        verification: schema.verification,
        deviceCode: schema.deviceCode,
      },
    }),
    plugins: [
      /**
       * CLI authentication: `Authorization: Bearer <session-token>` is resolved
       * to the same validated session as the cookie, so the Agent API never
       * needs a second identity authority.
       */
      bearer(),
      /**
       * RFC 8628 device authorization for `specenter login`: the user approves
       * in the browser, the CLI receives a revocable session token. The client
       * id is a stable public identifier, not a secret.
       */
      deviceAuthorization({
        expiresIn: '10m',
        interval: '2s',
        validateClient: (clientId) => clientId === 'specenter-cli',
      }),
      // Last, so cookies set by the plugins above reach the response.
      tanstackStartCookies(),
    ],
    trustedOrigins,
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BETTER_AUTH_URL,
    user: {
      additionalFields: {
        /**
         * Provider login handle captured from the verified provider profile.
         * Authentication-owned identity data; not writable by the application
         * profile update path.
         */
        providerUsername: {
          type: 'string',
          required: false,
          input: false,
        },
      },
    },
    account: {
      accountLinking: {
        enabled: false,
      },
    },
    socialProviders: {
      google: {
        clientId: env.GOOGLE_CLIENT_ID,
        clientSecret: env.GOOGLE_CLIENT_SECRET,
      },
      github: {
        clientId: env.GITHUB_CLIENT_ID,
        clientSecret: env.GITHUB_CLIENT_SECRET,
        mapProfileToUser: (profile) => ({
          providerUsername: profile.login.length > 0 ? profile.login : null,
        }),
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 24,
      freshAge: 60 * 5,
    },
  })
}

type AuthInstance = ReturnType<typeof createAuthInstance>

let _auth: AuthInstance | null = null

export function getAuth(): AuthInstance {
  if (_auth) return _auth

  _auth = createAuthInstance()
  log.info('Better Auth initialized')

  return _auth
}

/**
 * Better Auth request handler. Mounted at `/api/auth/*` by the catch-all route.
 */
export function getAuthHandler() {
  return getAuth().handler
}

/**
 * Validated Better Auth session for a request.
 *
 * Returns null for missing, expired, or invalid sessions. This is the only
 * authority for authentication identity; no browser-supplied id is trusted.
 */
export async function getSessionFromRequest(request: Request) {
  try {
    const session = await getAuth().api.getSession({ headers: request.headers })
    return session ?? null
  } catch (error) {
    log.error({ err: error }, 'Failed to retrieve session')
    return null
  }
}

/**
 * Authenticated Better Auth user identity for a request, or null.
 */
export async function getAuthenticatedUser(request: Request) {
  const session = await getSessionFromRequest(request)
  return session?.user ?? null
}
