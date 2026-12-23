import '@tanstack/react-start/server-only'
import { z } from 'zod'
import type { ContactTopic } from '@/features/contact/contact-schema'
import { createServerLogger } from '@/server/logger'

const log = createServerLogger({ name: 'contact-delivery' })

/**
 * Provider-neutral contact delivery boundary.
 *
 * The product has no approved email provider yet (P14 keeps paid email
 * infrastructure unapproved). An operator can configure one server-owned
 * HTTPS webhook that forwards the validated message to their own delivery
 * pipeline (for example an SMTP relay or a transactional email service).
 * The browser never supplies the destination, and an unconfigured deployment
 * reports delivery as unavailable instead of pretending success.
 */
export interface ContactDeliveryMessage {
  referenceId: string
  name: string
  email: string
  topic: ContactTopic
  subject: string
  message: string
  submittedAt: string
}

export type ContactDeliveryResult =
  | { status: 'delivered' }
  | { status: 'failed'; retryable: boolean }

export interface ContactDeliveryAdapter {
  deliver(message: ContactDeliveryMessage): Promise<ContactDeliveryResult>
}

export interface ContactDeliveryConfig {
  webhookUrl: string
  token?: string
  timeoutMs: number
}

const ContactDeliveryEnvSchema = z.object({
  CONTACT_DELIVERY_WEBHOOK_URL: z.string().trim().url().optional(),
  CONTACT_DELIVERY_TOKEN: z.string().trim().min(1).optional(),
  CONTACT_DELIVERY_TIMEOUT_MS: z.coerce.number().int().min(1000).max(30_000).optional(),
})

const DEFAULT_CONTACT_DELIVERY_TIMEOUT_MS = 8000

/**
 * Resolves the delivery configuration from server-owned environment values.
 * Returns null (delivery unavailable) when unset or invalid. Plain HTTP is
 * accepted only for a loopback host, never for a public destination.
 */
export function loadContactDeliveryConfig(
  source: Record<string, string | undefined> = process.env,
): ContactDeliveryConfig | null {
  const parsed = ContactDeliveryEnvSchema.safeParse({
    CONTACT_DELIVERY_WEBHOOK_URL: source.CONTACT_DELIVERY_WEBHOOK_URL,
    CONTACT_DELIVERY_TOKEN: source.CONTACT_DELIVERY_TOKEN,
    CONTACT_DELIVERY_TIMEOUT_MS: source.CONTACT_DELIVERY_TIMEOUT_MS,
  })
  if (!parsed.success || !parsed.data.CONTACT_DELIVERY_WEBHOOK_URL) {
    return null
  }

  let url: URL
  try {
    url = new URL(parsed.data.CONTACT_DELIVERY_WEBHOOK_URL)
  } catch {
    return null
  }

  const isLoopback = url.hostname === 'localhost' || url.hostname === '127.0.0.1'
  if (url.protocol !== 'https:' && !(isLoopback && url.protocol === 'http:')) {
    return null
  }

  return {
    webhookUrl: url.toString(),
    token: parsed.data.CONTACT_DELIVERY_TOKEN,
    timeoutMs: parsed.data.CONTACT_DELIVERY_TIMEOUT_MS ?? DEFAULT_CONTACT_DELIVERY_TIMEOUT_MS,
  }
}

/**
 * HTTP webhook delivery adapter.
 *
 * - Server-owned destination only; no browser-provided URL is ever used.
 * - Redirects are rejected so the bearer token cannot be forwarded elsewhere.
 * - The request is bounded by a timeout and the response body is never logged.
 */
export function createHttpWebhookContactDeliveryAdapter(
  config: ContactDeliveryConfig,
): ContactDeliveryAdapter {
  return {
    async deliver(message: ContactDeliveryMessage): Promise<ContactDeliveryResult> {
      const headers: Record<string, string> = { 'content-type': 'application/json' }
      if (config.token) {
        headers.authorization = `Bearer ${config.token}`
      }

      try {
        const response = await fetch(config.webhookUrl, {
          method: 'POST',
          headers,
          body: JSON.stringify(message),
          redirect: 'error',
          signal: AbortSignal.timeout(config.timeoutMs),
        })

        if (response.ok) {
          return { status: 'delivered' }
        }

        log.warn(
          { referenceId: message.referenceId, providerStatus: response.status },
          'Contact delivery provider rejected the message',
        )
        return {
          status: 'failed',
          retryable: response.status === 429 || response.status >= 500,
        }
      } catch (error) {
        log.warn(
          {
            referenceId: message.referenceId,
            errorName: error instanceof Error ? error.name : 'UnknownError',
          },
          'Contact delivery request failed',
        )
        return { status: 'failed', retryable: true }
      }
    },
  }
}

/** Configured adapter, or null when contact delivery is not configured. */
export function resolveContactDeliveryAdapter(
  source: Record<string, string | undefined> = process.env,
): ContactDeliveryAdapter | null {
  const config = loadContactDeliveryConfig(source)
  return config ? createHttpWebhookContactDeliveryAdapter(config) : null
}
