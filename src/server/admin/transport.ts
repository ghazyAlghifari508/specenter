import '@tanstack/react-start/server-only'
import type { AdminErrorCode, AdminTransportResult } from '@/schemas/admin'
import { AdminMutationError, AdminReadError } from '@/services/admin'
import { createServerLogger } from '@/server/logger'
import { AdminAuthorizationError } from './authorization'

const log = createServerLogger({ name: 'admin-transport' })

function mutationCode(failure: AdminMutationError['failure']): AdminErrorCode {
  switch (failure) {
    case 'not-found':
      return 'not-found'
    case 'invalid':
      return 'invalid'
    case 'stale':
      return 'stale'
    case 'forbidden':
      return 'forbidden'
    case 'conflict':
      return 'conflict'
    case 'unsupported':
      return 'unsupported'
    case 'storage':
    case 'unavailable':
      return 'unavailable'
  }
}

/**
 * Converts an administrative operation into a typed transport result. Only
 * expected, safe failures are surfaced by code and message; unexpected errors
 * are logged server-side and collapsed into a generic unavailable result.
 */
export async function runAdminTransport<T>(
  operation: () => Promise<T>,
): Promise<AdminTransportResult<T>> {
  try {
    return { ok: true, data: await operation() }
  } catch (error) {
    if (error instanceof AdminAuthorizationError) {
      return { ok: false, code: error.reason, message: error.message }
    }
    if (error instanceof AdminReadError) {
      const code: AdminErrorCode =
        error.failure === 'not-found'
          ? 'not-found'
          : error.failure === 'forbidden'
            ? 'forbidden'
            : 'unavailable'
      return { ok: false, code, message: error.message }
    }
    if (error instanceof AdminMutationError) {
      return { ok: false, code: mutationCode(error.failure), message: error.message }
    }
    log.error({ err: error }, 'Unexpected administrative operation failure')
    return {
      ok: false,
      code: 'unavailable',
      message: 'The administrative request could not be completed.',
    }
  }
}
