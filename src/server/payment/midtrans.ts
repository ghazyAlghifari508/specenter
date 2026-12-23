import '@tanstack/react-start/server-only'
import { createHash, timingSafeEqual } from 'node:crypto'
import * as MidtransModule from 'midtrans-client'
import type { CoreApi, Snap } from 'midtrans-client'
import { z } from 'zod'
import { getServerEnv } from '@/server/env'
import { createServerLogger } from '@/server/logger'

// `midtrans-client` is CommonJS (`module.exports = { Snap, CoreApi, ... }`).
// Vite's dev SSR module runner exposes that object as `default`, while the
// production bundle also provides named exports. Widening the namespace with an
// optional `default` keeps both runtimes working without an unsafe assertion.
const midtransRuntime: typeof MidtransModule & { default?: typeof MidtransModule } = MidtransModule
const { Snap: SnapClient, CoreApi: CoreApiClient } = midtransRuntime.default ?? midtransRuntime

const log = createServerLogger({ name: 'midtrans' })

/**
 * Midtrans integration boundary (server only).
 *
 * - The Server Key never leaves the server. The Client Key is public Snap
 *   configuration and is returned only through authenticated checkout calls.
 * - Every provider response is validated with a strict schema.
 * - Amounts are integers in the currency's smallest unit; no floating point
 *   arithmetic is used for money.
 * - Provider calls are bounded by a timeout. A timeout is an AMBIGUOUS outcome
 *   (the provider may have accepted the request), never a definitive failure.
 */

export const MIDTRANS_REQUEST_TIMEOUT_MS = 15_000

export interface MidtransSettings {
  serverKey: string
  clientKey: string
  isProduction: boolean
}

export class MidtransConfigurationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'MidtransConfigurationError'
  }
}

export type MidtransProviderErrorReason = 'unavailable' | 'rejected' | 'ambiguous'

export class MidtransProviderError extends Error {
  readonly reason: MidtransProviderErrorReason

  constructor(reason: MidtransProviderErrorReason, message: string) {
    super(message)
    this.name = 'MidtransProviderError'
    this.reason = reason
  }
}

/**
 * Resolves Midtrans settings. Returns null when no credentials are configured;
 * a partially configured provider is rejected instead of silently disabling
 * payment or switching modes.
 */
export function loadMidtransSettings(
  source: Record<string, string | undefined> = process.env,
): MidtransSettings | null {
  const env = getServerEnv(source)
  const serverKey = env.MIDTRANS_SERVER_KEY
  const clientKey = env.MIDTRANS_CLIENT_KEY
  if (!serverKey && !clientKey) return null
  if (!serverKey || !clientKey) {
    throw new MidtransConfigurationError(
      'Midtrans requires both MIDTRANS_SERVER_KEY and MIDTRANS_CLIENT_KEY',
    )
  }
  return {
    serverKey,
    clientKey,
    isProduction: env.MIDTRANS_IS_PRODUCTION === 'true',
  }
}

function createMidtransClients(settings: MidtransSettings): { snap: Snap; core: CoreApi } {
  const options = {
    isProduction: settings.isProduction,
    serverKey: settings.serverKey,
    clientKey: settings.clientKey,
  }
  return { snap: new SnapClient(options), core: new CoreApiClient(options) }
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(
            new MidtransProviderError(
              'ambiguous',
              'The payment provider did not respond within the bounded timeout.',
            ),
          )
        }, timeoutMs)
      }),
    ])
  } finally {
    if (timer) clearTimeout(timer)
  }
}

function toProviderError(error: unknown): MidtransProviderError {
  if (error instanceof MidtransProviderError) return error
  const rawStatus =
    typeof error === 'object' && error !== null && 'httpStatusCode' in error
      ? (error as { httpStatusCode?: unknown }).httpStatusCode
      : undefined
  const httpStatus =
    typeof rawStatus === 'number'
      ? rawStatus
      : typeof rawStatus === 'string'
        ? Number.parseInt(rawStatus, 10)
        : Number.NaN
  if (Number.isFinite(httpStatus) && httpStatus >= 400 && httpStatus < 500) {
    return new MidtransProviderError('rejected', 'The payment provider rejected the request.')
  }
  return new MidtransProviderError('unavailable', 'The payment provider is unavailable.')
}

const SnapTransactionResponseSchema = z.object({
  token: z.string().min(1),
  redirect_url: z.string().url(),
})

export interface SnapTransactionInput {
  orderId: string
  /** Integer amount in the currency's smallest unit. */
  grossAmount: number
  currency: string
  planName: string
  customer?: { name?: string; email?: string }
  expiryHours?: number
  finishUrl?: string
}

/** Midtrans order ids: max 50 chars, alphanumeric plus dash/underscore. */
export function isValidProviderOrderId(orderId: string): boolean {
  return /^[A-Za-z0-9_-]{1,50}$/.test(orderId)
}

export async function createSnapTransaction(
  input: SnapTransactionInput,
  options: { settings?: MidtransSettings; timeoutMs?: number } = {},
): Promise<{ token: string; redirectUrl: string }> {
  const settings = options.settings ?? loadMidtransSettings()
  if (!settings) {
    throw new MidtransConfigurationError('Midtrans is not configured')
  }
  if (!isValidProviderOrderId(input.orderId)) {
    throw new MidtransConfigurationError('Invalid Midtrans order identifier')
  }
  if (!Number.isSafeInteger(input.grossAmount) || input.grossAmount <= 0) {
    throw new MidtransConfigurationError('Invalid Midtrans gross amount')
  }

  const { snap } = createMidtransClients(settings)
  let raw: unknown
  try {
    raw = await withTimeout(
      snap.createTransaction({
        transaction_details: {
          order_id: input.orderId,
          gross_amount: input.grossAmount,
        },
        item_details: [
          {
            id: input.orderId,
            price: input.grossAmount,
            quantity: 1,
            name: `${input.planName} subscription`.slice(0, 50),
          },
        ],
        ...(input.customer
          ? {
              customer_details: {
                ...(input.customer.name ? { first_name: input.customer.name.slice(0, 50) } : {}),
                ...(input.customer.email ? { email: input.customer.email } : {}),
              },
            }
          : {}),
        ...(input.expiryHours
          ? { expiry: { unit: 'hours' as const, duration: input.expiryHours } }
          : {}),
        ...(input.finishUrl ? { callbacks: { finish: input.finishUrl } } : {}),
      }),
      options.timeoutMs ?? MIDTRANS_REQUEST_TIMEOUT_MS,
    )
  } catch (error) {
    throw toProviderError(error)
  }

  const parsed = SnapTransactionResponseSchema.safeParse(raw)
  if (!parsed.success) {
    throw new MidtransProviderError('ambiguous', 'Unexpected Snap transaction response.')
  }
  return { token: parsed.data.token, redirectUrl: parsed.data.redirect_url }
}

/**
 * Parses a provider decimal amount string into an integer minor-unit amount
 * without floating point. Only a zero fraction is accepted for IDR.
 */
export function parseProviderAmount(raw: string): number | null {
  if (!/^\d+(\.\d{1,2})?$/.test(raw)) return null
  const [whole, fraction] = raw.split('.')
  if (!whole) return null
  const wholeValue = Number.parseInt(whole, 10)
  if (!Number.isSafeInteger(wholeValue)) return null
  if (fraction === undefined) return wholeValue
  const fractionValue = Number.parseInt(fraction.padEnd(2, '0'), 10)
  if (!Number.isSafeInteger(fractionValue)) return null
  // The application stores the smallest unit per currency; IDR has none.
  if (fractionValue !== 0) return null
  return wholeValue
}

export const ProviderTransactionStatusSchema = z
  .object({
    order_id: z.string().min(1),
    status_code: z.string().min(1),
    gross_amount: z.string().min(1),
    transaction_status: z.string().min(1),
    fraud_status: z.string().optional(),
    transaction_id: z.string().optional(),
    payment_type: z.string().optional(),
    currency: z.string().optional(),
  })
  .passthrough()
export type ProviderTransactionStatus = z.infer<typeof ProviderTransactionStatusSchema>

/** Official provider status lookup. Throws a bounded provider error. */
export async function fetchProviderTransactionStatus(
  orderId: string,
  options: { settings?: MidtransSettings; timeoutMs?: number } = {},
): Promise<ProviderTransactionStatus | null> {
  const settings = options.settings ?? loadMidtransSettings()
  if (!settings) {
    throw new MidtransConfigurationError('Midtrans is not configured')
  }
  const { core } = createMidtransClients(settings)
  let raw: unknown
  try {
    raw = await withTimeout(
      core.transaction.status(orderId),
      options.timeoutMs ?? MIDTRANS_REQUEST_TIMEOUT_MS,
    )
  } catch (error) {
    const normalized = toProviderError(error)
    // Midtrans answers 404 for an order it never received.
    if (normalized.reason === 'rejected') {
      log.info({ orderId }, 'Midtrans reported no transaction for the order')
      return null
    }
    throw normalized
  }
  const parsed = ProviderTransactionStatusSchema.safeParse(raw)
  if (!parsed.success) {
    throw new MidtransProviderError('ambiguous', 'Unexpected provider status response.')
  }
  return parsed.data
}

/**
 * Verifies the documented Midtrans notification signature
 * `sha512(order_id + status_code + gross_amount + server_key)` using a
 * timing-safe comparison. The amount string used for hashing is the exact
 * provider string, never a re-formatted number.
 */
export function verifyNotificationSignature(input: {
  orderId: string
  statusCode: string
  grossAmount: string
  signatureKey: string
  serverKey: string
}): boolean {
  const expected = createHash('sha512')
    .update(`${input.orderId}${input.statusCode}${input.grossAmount}${input.serverKey}`)
    .digest()
  let provided: Buffer
  try {
    provided = Buffer.from(input.signatureKey, 'hex')
  } catch {
    return false
  }
  if (provided.length !== expected.length) {
    // Still compare against a same-length buffer to keep timing uniform.
    timingSafeEqual(expected, expected)
    return false
  }
  return timingSafeEqual(expected, provided)
}
