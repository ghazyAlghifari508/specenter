import { createFileRoute } from '@tanstack/react-router'
import { processMidtransNotification } from '@/server/billing/notifications'
import { createServerLogger } from '@/server/logger'
import { fetchProviderTransactionStatus, loadMidtransSettings } from '@/server/payment/midtrans'

const log = createServerLogger({ name: 'midtrans-notification-route' })

/** Bounded notification body (documented fields only; never stored raw). */
const MAX_NOTIFICATION_BODY_BYTES = 64 * 1024

/**
 * Midtrans HTTP notification endpoint.
 *
 * Session-independent by design: authentication is the provider signature
 * plus the official status API, never a browser session or source IP.
 */
export const Route = createFileRoute('/api/midtrans/notification')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const contentLength = Number(request.headers.get('content-length') ?? '0')
        if (Number.isFinite(contentLength) && contentLength > MAX_NOTIFICATION_BODY_BYTES) {
          return new Response('Payload too large', { status: 413 })
        }

        let rawText: string
        try {
          rawText = await request.text()
        } catch {
          return new Response('Invalid body', { status: 400 })
        }
        if (rawText.length > MAX_NOTIFICATION_BODY_BYTES) {
          return new Response('Payload too large', { status: 413 })
        }

        let payload: unknown
        try {
          payload = JSON.parse(rawText)
        } catch {
          return new Response('Invalid JSON', { status: 400 })
        }

        const settings = loadMidtransSettings()
        if (!settings) {
          log.error('Midtrans notification received while the provider is unconfigured')
          return new Response('Payment provider unavailable', { status: 503 })
        }

        const result = await processMidtransNotification(payload, {
          serverKey: settings.serverKey,
          statusLookup: (orderId) => fetchProviderTransactionStatus(orderId, { settings }),
        })

        log.info(
          {
            outcome: result.outcome,
            orderId: result.orderId ?? null,
            httpStatus: result.httpStatus,
          },
          'Midtrans notification handled',
        )
        return new Response(JSON.stringify({ outcome: result.outcome }), {
          status: result.httpStatus,
          headers: { 'content-type': 'application/json' },
        })
      },
    },
  },
})
