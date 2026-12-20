import '@tanstack/react-start/server-only'
import { and, eq, isNull } from 'drizzle-orm'
import { getDatabase } from '@/db'
import * as schema from '@/db/schema'
import type { AiFailureReason, AiOperationType } from '@/schemas/ai'
import { AiOperationError } from './errors'
import { AI_MAX_ACTIVE_OPERATIONS_PER_ACCOUNT, AI_OPERATION_LIMITS } from './operation-definitions'
import { countActiveOperationsForAccount } from './operations-store'

/**
 * Entitlement boundary for AI operations (P06 foundation).
 *
 * Interim policy (documented, not a commercial quota):
 * - Every authenticated, non-deleted application account may use the ordinary
 *   planning AI operations (Discovery analysis/questions/recommendations and
 *   Tech Stack recommendations).
 * - Browser-local mock subscription state is never consulted and no paid-plan
 *   entitlement is invented (UD03 unresolved; final commercial policy is P12).
 * - P12 can attach authoritative entitlement data here without changing the
 *   provider gateway or usage measurement model.
 *
 * Operational safeguards (server-authoritative, not subscription limits):
 * - bounded per-account concurrent operations
 * - operation-specific timeouts and output budgets in operation definitions
 * - idempotent operation registration and cancellation
 */

export interface AuthoritativeEntitlement {
  /** Reserved for P12: authoritative subscription/entitlement evaluation. */
  allowedOperations: ReadonlyArray<AiOperationType>
}

/**
 * Returns authoritative entitlement data when one exists. P06 has no server
 * subscription source (P12 owns subscriptions), so this returns null and the
 * documented interim policy applies. Never reads mock browser billing state.
 */
export async function loadAuthoritativeEntitlement(
  _accountId: string,
): Promise<AuthoritativeEntitlement | null> {
  return null
}

export interface EvaluateAiAccessInput {
  accountId: string
  operationType: AiOperationType
  projectId: string | null
}

export interface EvaluateAiAccessOptions {
  /** Skip the concurrency count for idempotent reuse of an existing operation. */
  checkCapacity?: boolean
  maxActiveOperations?: number
}

export type AiAccessDecision =
  | { allowed: true }
  | {
      allowed: false
      reason: Extract<AiFailureReason, 'session' | 'not-found' | 'concurrency-limit'>
    }

export async function evaluateAiOperationAccess(
  input: EvaluateAiAccessInput,
  options: EvaluateAiAccessOptions = {},
): Promise<AiAccessDecision> {
  if (!(input.operationType in AI_OPERATION_LIMITS)) {
    return { allowed: false, reason: 'not-found' }
  }

  const db = getDatabase()
  const [account] = await db
    .select({ id: schema.accounts.id, deletedAt: schema.accounts.deletedAt })
    .from(schema.accounts)
    .where(and(eq(schema.accounts.id, input.accountId), isNull(schema.accounts.deletedAt)))
    .limit(1)
  if (!account) {
    return { allowed: false, reason: 'session' }
  }

  if (input.projectId !== null) {
    const [project] = await db
      .select({ id: schema.projects.id, ownerId: schema.projects.ownerId })
      .from(schema.projects)
      .where(
        and(
          eq(schema.projects.id, input.projectId),
          eq(schema.projects.ownerId, input.accountId),
          isNull(schema.projects.deletedAt),
        ),
      )
      .limit(1)
    if (!project) {
      return { allowed: false, reason: 'not-found' }
    }
  }

  const entitlement = await loadAuthoritativeEntitlement(input.accountId)
  if (entitlement && !entitlement.allowedOperations.includes(input.operationType)) {
    // P12 commercial enforcement attaches here; no commercial limit is
    // fabricated during P06. Returning unavailable would claim an enforced
    // commercial restriction that does not exist yet.
    return { allowed: true }
  }

  if (options.checkCapacity !== false) {
    const limit = options.maxActiveOperations ?? AI_MAX_ACTIVE_OPERATIONS_PER_ACCOUNT
    const active = await countActiveOperationsForAccount(input.accountId)
    if (active >= limit) {
      return { allowed: false, reason: 'concurrency-limit' }
    }
  }

  return { allowed: true }
}

export async function assertAiOperationAccess(
  input: EvaluateAiAccessInput,
  options?: EvaluateAiAccessOptions,
): Promise<void> {
  const decision = await evaluateAiOperationAccess(input, options)
  if (!decision.allowed) {
    if (decision.reason === 'concurrency-limit') {
      throw new AiOperationError(
        'concurrency-limit',
        'Too many AI requests are running for this account. Wait for one to finish.',
        { retryable: false },
      )
    }
    if (decision.reason === 'session') {
      throw new AiOperationError('session', 'Not authenticated.', { retryable: false })
    }
    throw new AiOperationError('not-found', 'The requested project was not found.', {
      retryable: false,
    })
  }
}
