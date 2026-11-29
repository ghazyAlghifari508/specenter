import '@tanstack/react-start/server-only'

/**
 * Payment integration boundary reserved for the backend implementation phase.
 * Planned gateway: Midtrans (`midtrans-client` official Node.js SDK or direct server-side API)
 * supporting Free, Pro, and Max subscriptions plus optional one-time extra credit packs.
 *
 * No checkout APIs, webhooks, or transactions are implemented during F01.
 */
export const PAYMENT_BOUNDARY_STATUS = 'deferred' as const
