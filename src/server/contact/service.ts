import '@tanstack/react-start/server-only'
import { createHash, randomUUID } from 'node:crypto'
import { isIP } from 'node:net'
import { getRequest } from '@tanstack/react-start/server'
import type { Logger } from 'pino'
import { z } from 'zod'
import type { ContactSubmissionResult } from '@/services/contact'
import {
  resolveContactDeliveryAdapter,
  type ContactDeliveryAdapter,
} from '@/server/contact/delivery'
import {
  createFixedWindowRateLimiter,
  type FixedWindowRateLimiter,
} from '@/server/contact/rate-limit'
import { createServerLogger } from '@/server/logger'

const log = createServerLogger({ name: 'contact-submission' })

/** Bounded request/field limits (server-enforced, not only client-side). */
export const CONTACT_LIMITS = {
  name: 120,
  email: 254,
  subject: 200,
  message: 5000,
  requestBytes: 32 * 1024,
} as const

const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/g
const DISALLOWED_MESSAGE_CONTROLS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/

/**
 * Normalises text that may end up in a mail header or a provider field:
 * removes CR/LF and other control characters, collapses whitespace.
 * Header injection is therefore impossible by construction.
 */
export function normalizeContactHeaderText(value: string): string {
  return value.replace(CONTROL_CHARACTERS, ' ').replace(/\s+/g, ' ').trim()
}

const HeaderSafeText = (maxLength: number) =>
  z
    .string()
    .max(maxLength * 2)
    .transform(normalizeContactHeaderText)
    .pipe(z.string().min(1).max(maxLength))

const ContactMessageText = z
  .string()
  .max(CONTACT_LIMITS.message * 2)
  .transform((value) => value.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim())
  .pipe(
    z
      .string()
      .min(1)
      .max(CONTACT_LIMITS.message)
      .refine((value) => !DISALLOWED_MESSAGE_CONTROLS.test(value), 'Unsupported characters'),
  )

/**
 * Strict server-side contact schema. Unknown fields are rejected so the
 * public endpoint cannot be used for mass-assignment (owner ids, recipients,
 * header fields) even though the browser form sends only these five values.
 */
const ContactSubmissionInputSchema = z.strictObject({
  name: HeaderSafeText(CONTACT_LIMITS.name),
  email: z.string().trim().max(CONTACT_LIMITS.email).email(),
  topic: z.enum(['general', 'technical', 'account', 'billing', 'feedback']),
  subject: HeaderSafeText(CONTACT_LIMITS.subject),
  message: ContactMessageText,
})

export type ContactSubmissionLogger = Pick<Logger, 'info' | 'warn' | 'error'>

export interface ContactSubmissionServiceOptions {
  adapter: ContactDeliveryAdapter | null
  limiter: FixedWindowRateLimiter
  now?: () => number
  referenceId?: () => string
  logger?: ContactSubmissionLogger
  /** Window in which an identical submission is treated as the same message. */
  duplicateWindowMs?: number
  maxDuplicateEntries?: number
}

export type ContactSubmissionHandler = (
  input: unknown,
  clientKey: string,
) => Promise<ContactSubmissionResult>

function hashClientKey(clientKey: string): string {
  return createHash('sha256').update(clientKey).digest('hex').slice(0, 12)
}

function defaultReferenceId(now: number): string {
  const stamp = now.toString(36).toUpperCase()
  return `CT-${stamp}-${randomUUID().slice(0, 8).toUpperCase()}`
}

/**
 * Creates the bounded contact submission service.
 *
 * Order of checks: validation → rate limit → duplicate idempotency →
 * delivery availability → delivery. A message is reported as sent only when
 * the delivery adapter confirms it; persistence alone is never reported as
 * delivery.
 */
export function createContactSubmissionService(
  options: ContactSubmissionServiceOptions,
): ContactSubmissionHandler {
  const now = options.now ?? Date.now
  const logger = options.logger ?? log
  const duplicateWindowMs = options.duplicateWindowMs ?? 10 * 60_000
  const maxDuplicateEntries = options.maxDuplicateEntries ?? 500
  const accepted = new Map<string, { referenceId: string; expiresAt: number }>()

  const pruneAccepted = (currentTime: number) => {
    for (const [key, entry] of accepted) {
      if (entry.expiresAt <= currentTime) {
        accepted.delete(key)
      }
    }
    while (accepted.size > maxDuplicateEntries) {
      const oldest = accepted.keys().next()
      if (oldest.done) break
      accepted.delete(oldest.value)
    }
  }

  return async (input, clientKey): Promise<ContactSubmissionResult> => {
    const parsed = ContactSubmissionInputSchema.safeParse(input)
    if (!parsed.success) {
      logger.warn({ client: hashClientKey(clientKey) }, 'Contact submission rejected as invalid')
      return { ok: false, reason: 'invalid' }
    }

    const limit = options.limiter.consume(clientKey)
    if (!limit.allowed) {
      logger.warn({ client: hashClientKey(clientKey) }, 'Contact submission rate limited')
      return { ok: false, reason: 'rate-limited' }
    }

    const submission = parsed.data
    const fingerprint = createHash('sha256')
      .update(
        [
          submission.name,
          submission.email.toLowerCase(),
          submission.topic,
          submission.subject,
          submission.message,
        ].join('\u0000'),
      )
      .digest('hex')

    const currentTime = now()
    const existing = accepted.get(fingerprint)
    if (existing && existing.expiresAt > currentTime) {
      return { ok: true, referenceId: existing.referenceId }
    }
    if (existing) {
      accepted.delete(fingerprint)
    }

    if (!options.adapter) {
      logger.warn('Contact submission received while delivery is unconfigured')
      return { ok: false, reason: 'unavailable' }
    }

    const referenceId = options.referenceId?.() ?? defaultReferenceId(currentTime)
    const delivery = await options.adapter.deliver({
      referenceId,
      name: submission.name,
      email: submission.email,
      topic: submission.topic,
      subject: submission.subject,
      message: submission.message,
      submittedAt: new Date(currentTime).toISOString(),
    })

    if (delivery.status !== 'delivered') {
      logger.warn(
        { referenceId, retryable: delivery.retryable },
        'Contact delivery failed; not reporting success',
      )
      return { ok: false, reason: 'submission-failed' }
    }

    pruneAccepted(currentTime)
    accepted.set(fingerprint, { referenceId, expiresAt: currentTime + duplicateWindowMs })
    logger.info({ referenceId, topic: submission.topic }, 'Contact message delivered')

    return { ok: true, referenceId }
  }
}

/**
 * Resolves the client bucket from proxy headers.
 *
 * The deployment runs behind the trusted Caddy reverse proxy, which appends
 * the immediate peer address. Only the LAST forwarded hop is used, never the
 * first (which a client can forge). This is a best-effort abuse boundary,
 * not an identity or authorization mechanism.
 */
export function resolveContactClientKey(headers: Headers): string {
  const forwarded = headers.get('x-forwarded-for')
  if (forwarded) {
    const hops = forwarded
      .split(',')
      .map((hop) => hop.trim())
      .filter(Boolean)
    const lastHop = hops[hops.length - 1]
    if (lastHop && isIP(lastHop) !== 0) {
      return lastHop
    }
  }

  const realIp = headers.get('x-real-ip')?.trim()
  if (realIp && isIP(realIp) !== 0) {
    return realIp
  }

  return 'unknown'
}

const contactLimiter = createFixedWindowRateLimiter({
  windowMs: 10 * 60_000,
  max: 5,
})

let contactService: ContactSubmissionHandler | null = null

function getContactService(): ContactSubmissionHandler {
  if (!contactService) {
    contactService = createContactSubmissionService({
      adapter: resolveContactDeliveryAdapter(),
      limiter: contactLimiter,
    })
  }
  return contactService
}

/**
 * Request-level entry point used by the authenticated-free contact server
 * function. Enforces a body bound before parsing and derives the client
 * bucket from the request, never from browser args.
 */
export async function submitContactFromRequest(input: unknown): Promise<ContactSubmissionResult> {
  const request = getRequest()

  const contentLength = Number(request.headers.get('content-length') ?? '0')
  if (Number.isFinite(contentLength) && contentLength > CONTACT_LIMITS.requestBytes) {
    return { ok: false, reason: 'invalid' }
  }

  return getContactService()(input, resolveContactClientKey(request.headers))
}
