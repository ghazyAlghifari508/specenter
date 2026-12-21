import '@tanstack/react-start/server-only'
import type { z } from 'zod'
import type { AiOperationFailure } from '@/schemas/ai'
import {
  AuthenticatedAccountError,
  requireAuthenticatedAccount,
} from '@/server/auth/request-account'
import { createServerLogger } from '@/server/logger'
import { safeFailureMessage, summarizeAiError } from './errors'

const log = createServerLogger({ name: 'ai-transport' })

export type AuthenticatedAiInputResult<T> =
  | { ok: true; accountId: string; data: T }
  | AiOperationFailure

/**
 * Authenticated server boundary for AI server functions/routes:
 * resolves the application account from the session cookie first, then
 * validates the operation-specific strict input schema. Owner/model/provider/
 * usage fields are not part of any accepted schema.
 */
export async function authenticateAiInput<T>(
  input: unknown,
  request: Request | undefined,
  schema: z.ZodType<T>,
): Promise<AuthenticatedAiInputResult<T>> {
  let accountId: string
  try {
    const account = await requireAuthenticatedAccount(request)
    accountId = account.accountId
  } catch (error) {
    if (error instanceof AuthenticatedAccountError) {
      const reason = error.reason === 'restricted' ? 'restricted' : 'session'
      return {
        ok: false,
        reason,
        message: safeFailureMessage(reason),
      }
    }
    log.error({ error: summarizeAiError(error) }, 'AI authentication boundary failed')
    return {
      ok: false,
      reason: 'unavailable',
      message: safeFailureMessage('unavailable'),
    }
  }

  const parsed = schema.safeParse(input)
  if (!parsed.success) {
    return {
      ok: false,
      reason: 'invalid',
      message: safeFailureMessage('invalid'),
    }
  }
  return { ok: true, accountId, data: parsed.data }
}
