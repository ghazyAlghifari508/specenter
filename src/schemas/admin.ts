import { z } from 'zod'

/**
 * Client-safe administrative transport contracts.
 *
 * Expected failures travel as data (like the auth/billing transports), never as
 * serialized RPC stack traces. Messages are safe for the browser: no SQL,
 * provider payloads or internal identities.
 */

export const ADMIN_ERROR_CODES = [
  'unauthenticated',
  'forbidden',
  'restricted',
  'not-found',
  'invalid',
  'conflict',
  'unsupported',
  'unconfigured-commercial-policy',
  'provider-unavailable',
  'reconciliation-unavailable',
  'stale',
  'unavailable',
] as const
export type AdminErrorCode = (typeof ADMIN_ERROR_CODES)[number]

export interface AdminTransportFailure {
  ok: false
  code: AdminErrorCode
  message: string
}

export type AdminTransportResult<T> = { ok: true; data: T } | AdminTransportFailure

export const AdminErrorCodeSchema = z.enum(ADMIN_ERROR_CODES)
