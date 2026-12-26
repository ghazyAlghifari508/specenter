import { createAgentClient } from './client.js'
import type { CredentialStore, Credentials } from './config.js'
import type { WhoamiPayload } from './contracts.js'
import { isRecord } from './guards.js'

/**
 * CLI authentication.
 *
 * Flow (browser-based device authorization, compatible with Better Auth):
 *   1. CLI asks the server for a device code and a short user code.
 *   2. CLI prints a URL; the user opens it in a browser and approves while
 *      signed in to Specenter.
 *   3. CLI polls until the server returns a session token.
 *
 * The server binds the resulting token to the authenticated account and stores
 * it as a revocable session. Administrator privileges are never inherited by an
 * ordinary project-scoped token.
 */

export interface LoginOptions {
  apiUrl: string
  store: CredentialStore
  fetch?: typeof fetch
  /** Called with the verification URL and user code so the user can approve. */
  onPrompt: (info: { verificationUrl: string; userCode: string; expiresIn: number }) => void
  /** Poll interval override (seconds). */
  pollIntervalSeconds?: number
  /** Test seam: abort after this many polls. */
  maxPolls?: number
  sleep?: (ms: number) => Promise<void>
}

interface DeviceCodeResponse {
  device_code: string
  user_code: string
  verification_uri: string
  verification_uri_complete?: string
  expires_in: number
  interval?: number
}

async function defaultSleep(ms: number): Promise<void> {
  await new Promise<void>((resolve) => {
    setTimeout(resolve, ms)
  })
}

function errorCode(payload: Record<string, unknown> | null): string | null {
  return payload && typeof payload.error === 'string' ? payload.error : null
}

function parseJsonObject(raw: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(raw)
    return isRecord(parsed) ? parsed : null
  } catch {
    return null
  }
}

/** Starts the device flow and stores the resulting credentials on approval. */
export async function login(options: LoginOptions): Promise<Credentials> {
  const fetchImpl = options.fetch ?? fetch
  const sleep = options.sleep ?? defaultSleep
  const base = options.apiUrl.replace(/\/+$/, '')

  const codeResponse = await fetchImpl(`${base}/api/auth/device/code`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ client_id: 'specenter-cli' }),
  })
  if (!codeResponse.ok) {
    throw new Error(
      `Could not start device authorization (HTTP ${codeResponse.status}). Is the Specenter server running at ${base}?`,
    )
  }
  const codePayload = (await codeResponse.json()) as DeviceCodeResponse
  const verificationUrl = codePayload.verification_uri_complete ?? codePayload.verification_uri
  options.onPrompt({
    verificationUrl,
    userCode: codePayload.user_code,
    expiresIn: codePayload.expires_in,
  })

  const deadline = Date.now() + codePayload.expires_in * 1000
  let polls = 0

  for (;;) {
    if (Date.now() > deadline) {
      throw new Error('The authorization request expired. Run `specenter login` again.')
    }
    if (options.maxPolls !== undefined && polls >= options.maxPolls) {
      throw new Error('Authorization was not completed in time.')
    }
    polls += 1
    // The server enforces its own polling interval; we wait the advertised
    // interval before the next request.
    const intervalMs = (options.pollIntervalSeconds ?? codePayload.interval ?? 2) * 1000
    await sleep(intervalMs)

    const tokenResponse = await fetchImpl(`${base}/api/auth/device/token`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
        device_code: codePayload.device_code,
        client_id: 'specenter-cli',
      }),
    })
    const tokenText = await tokenResponse.text()
    const tokenPayload = parseJsonObject(tokenText)
    if (tokenResponse.ok && tokenPayload && typeof tokenPayload.access_token === 'string') {
      const token = tokenPayload.access_token
      const expiresIn = typeof tokenPayload.expires_in === 'number' ? tokenPayload.expires_in : 0
      const tokenExpiresAt =
        expiresIn > 0 ? new Date(Date.now() + expiresIn * 1000).toISOString() : null
      const scopes =
        typeof tokenPayload.scope === 'string' && tokenPayload.scope.length > 0
          ? tokenPayload.scope.split(' ').filter((value) => value.length > 0)
          : ['project:read', 'tasks:write']

      // Resolve the authenticated account through the same Agent API identity
      // the CLI will use, so stored credentials always name a real account.
      const identity = await createAgentClient({ apiUrl: base, token, fetch: fetchImpl }).whoami()
      if (!identity.authenticated || !identity.accountId || !identity.email) {
        throw new Error('The server returned a token that could not resolve an account.')
      }
      const credentials: Credentials = {
        apiUrl: base,
        token,
        tokenExpiresAt: identity.tokenExpiresAt ?? tokenExpiresAt,
        scopes: identity.tokenScopes.length > 0 ? identity.tokenScopes : scopes,
        accountId: identity.accountId,
        email: identity.email,
        displayName: identity.displayName ?? identity.email,
      }
      await options.store.save(credentials)
      return credentials
    }
    const code = errorCode(tokenPayload)
    if (code === 'authorization_pending' || code === 'slow_down') {
      continue
    }
    if (code === 'access_denied') {
      throw new Error('Authorization was denied in the browser.')
    }
    if (code === 'expired_token') {
      throw new Error('The authorization request expired. Run `specenter login` again.')
    }
    throw new Error(`Authorization failed: ${code ?? `HTTP ${tokenResponse.status}`}`)
  }
}

/** Revokes the token server-side (best effort) and removes local credentials. */
export async function logout(
  store: CredentialStore,
  fetchImpl: typeof fetch = fetch,
): Promise<{ revoked: boolean }> {
  const credentials = await store.load()
  if (!credentials) {
    return { revoked: false }
  }
  let revoked = false
  try {
    // Better Auth sign-out deletes the bearer session row, so the token stops
    // working immediately. The bearer plugin resolves the Authorization header
    // to the same session the browser cookie would.
    const response = await fetchImpl(`${credentials.apiUrl}/api/auth/sign-out`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${credentials.token}`,
      },
      body: '{}',
    })
    revoked = response.ok
  } catch {
    // Revocation is best effort; the local credential is cleared regardless.
  }
  await store.clear()
  return { revoked }
}

/** Resolves the authenticated account from the stored token. */
export async function whoami(options: {
  apiUrl: string
  token: string | null
  fetch?: typeof fetch
}): Promise<WhoamiPayload> {
  if (!options.token) {
    return {
      authenticated: false,
      accountId: null,
      email: null,
      displayName: null,
      tokenExpiresAt: null,
      tokenScopes: [],
    }
  }
  const client = createAgentClient({
    apiUrl: options.apiUrl,
    token: options.token,
    ...(options.fetch ? { fetch: options.fetch } : {}),
  })
  return client.whoami()
}
