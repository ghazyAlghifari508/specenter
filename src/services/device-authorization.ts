import { z } from 'zod'

/**
 * Device authorization (RFC 8628) browser approval.
 *
 * The CLI runs `specenter login`, which requests a device code. The user opens
 * `/device?user_code=...` (or `/device` and types the code), signs in, and
 * approves or denies the request. Approval issues a revocable session token to
 * the CLI; nothing on this page grants administrator privileges.
 */

export const DeviceAuthorizationStatusSchema = z.enum(['pending', 'approved', 'denied'])
export type DeviceAuthorizationStatus = z.infer<typeof DeviceAuthorizationStatusSchema>

export const DeviceAuthorizationViewSchema = z.object({
  user_code: z.string().min(1),
  status: DeviceAuthorizationStatusSchema,
  client_id: z.string().optional(),
  scope: z.string().optional(),
})
export type DeviceAuthorizationView = z.infer<typeof DeviceAuthorizationViewSchema>

export const DeviceAuthorizationFailureSchema = z.object({
  error: z.string().min(1),
  error_description: z.string().optional(),
})
export type DeviceAuthorizationFailure = z.infer<typeof DeviceAuthorizationFailureSchema>

export type DeviceAuthorizationResult =
  | { ok: true; view: DeviceAuthorizationView }
  | { ok: false; code: string; message: string }

export interface DeviceAuthorizationService {
  /** Looks up the request by user code and claims it for the signed-in user. */
  verify(userCode: string): Promise<DeviceAuthorizationResult>
  /** Approves the signed-in user's claimed request. */
  approve(userCode: string): Promise<DeviceAuthorizationResult>
  /** Denies the signed-in user's claimed request. */
  deny(userCode: string): Promise<DeviceAuthorizationResult>
}

const ENDPOINT = '/api/auth/device'

async function parseFailure(response: Response): Promise<{ code: string; message: string }> {
  let payload: unknown = null
  try {
    payload = await response.json()
  } catch {
    payload = null
  }
  const parsed = DeviceAuthorizationFailureSchema.safeParse(payload)
  if (parsed.success) {
    return {
      code: parsed.data.error,
      message: parsed.data.error_description ?? parsed.data.error,
    }
  }
  return { code: 'unavailable', message: `Device authorization failed (HTTP ${response.status}).` }
}

function messageForCode(code: string): string {
  switch (code) {
    case 'invalid_request':
      return 'That code is invalid or has already been used. Check the code in your terminal and try again.'
    case 'expired_token':
      return 'That code has expired. Run `specenter login` again to get a new one.'
    case 'access_denied':
      return 'You are not authorized to approve this request.'
    case 'unauthorized':
      return 'Sign in to approve this request.'
    default:
      return 'The request could not be completed. Try again.'
  }
}

export const deviceAuthorizationService: DeviceAuthorizationService = {
  async verify(userCode) {
    const trimmed = userCode.trim()
    if (trimmed.length === 0) {
      return { ok: false, code: 'invalid_request', message: messageForCode('invalid_request') }
    }
    try {
      const response = await fetch(`${ENDPOINT}?user_code=${encodeURIComponent(trimmed)}`, {
        method: 'GET',
        credentials: 'include',
        headers: { accept: 'application/json' },
      })
      if (!response.ok) {
        const failure = await parseFailure(response)
        return {
          ok: false,
          code: failure.code,
          message: failure.message || messageForCode(failure.code),
        }
      }
      const parsed = DeviceAuthorizationViewSchema.safeParse(await response.json())
      if (!parsed.success) {
        return { ok: false, code: 'unavailable', message: 'Unexpected authorization response.' }
      }
      return { ok: true, view: parsed.data }
    } catch {
      return { ok: false, code: 'network_error', message: 'Could not reach the server.' }
    }
  },

  async approve(userCode) {
    return postDecision('/approve', userCode)
  },

  async deny(userCode) {
    return postDecision('/deny', userCode)
  },
}

async function postDecision(
  action: '/approve' | '/deny',
  userCode: string,
): Promise<DeviceAuthorizationResult> {
  try {
    const response = await fetch(`${ENDPOINT}${action}`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ userCode: userCode.trim() }),
    })
    if (!response.ok) {
      const failure = await parseFailure(response)
      return {
        ok: false,
        code: failure.code,
        message: failure.message || messageForCode(failure.code),
      }
    }
    // Re-read the request to confirm the resulting status.
    const verifyResponse = await fetch(
      `${ENDPOINT}?user_code=${encodeURIComponent(userCode.trim())}`,
      { method: 'GET', credentials: 'include', headers: { accept: 'application/json' } },
    )
    if (verifyResponse.ok) {
      const parsed = DeviceAuthorizationViewSchema.safeParse(await verifyResponse.json())
      if (parsed.success) {
        return { ok: true, view: parsed.data }
      }
    }
    return {
      ok: true,
      view: {
        user_code: userCode.trim(),
        status: action === '/approve' ? 'approved' : 'denied',
      },
    }
  } catch {
    return { ok: false, code: 'network_error', message: 'Could not reach the server.' }
  }
}
