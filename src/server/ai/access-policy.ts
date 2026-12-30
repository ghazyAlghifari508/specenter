import '@tanstack/react-start/server-only'
import { and, eq, isNull } from 'drizzle-orm'
import { getDatabase } from '@/db'
import * as schema from '@/db/schema'
import { AI_OPERATION_TYPE_VALUES, type AiFailureReason, type AiOperationType } from '@/schemas/ai'
import { resolveAccountEntitlements } from '@/server/billing/entitlements'
import { resolveEffectiveAccountRestriction } from '@/server/restrictions'
import { AiOperationError } from './errors'
import {
  AI_BACKGROUND_OPERATION_TYPES,
  AI_MAX_ACTIVE_BACKGROUND_OPERATIONS_PER_ACCOUNT,
  AI_MAX_ACTIVE_OPERATIONS_PER_ACCOUNT,
  AI_OPERATION_LIMITS,
} from './operation-definitions'
import { countActiveOperationsForAccount } from './operations-store'

/**
 * Entitlement boundary for AI operations.
 *
 * Confirmed plan entitlements are resolved from canonical PostgreSQL billing
 * state. No approved plan-based restriction on the existing planning AI
 * operations exists, so they remain available to every authenticated account;
 * the implementation-agent entitlement is resolved but the feature does not
 * exist yet, so it never unlocks anything here.
 *
 * Operational safeguards (server-authoritative, not subscription limits):
 * - bounded per-account concurrent operations
 * - operation-specific timeouts and output budgets in operation definitions
 * - idempotent operation registration and cancellation
 */

export interface AuthoritativeEntitlement {
  planId: string
  projectLimit: number | null
  implementationAgent: boolean
  commercialPolicy: 'configured' | 'unconfigured'
  /** Operations the plan may use. Planning operations are not restricted. */
  allowedOperations: ReadonlyArray<AiOperationType>
}

/**
 * Resolves the account's authoritative entitlement from canonical billing
 * state. Never reads mock browser billing state.
 */
export async function loadAuthoritativeEntitlement(
  accountId: string,
): Promise<AuthoritativeEntitlement | null> {
  const entitlements = await resolveAccountEntitlements(accountId)
  return {
    planId: entitlements.subscription.effectivePlanId,
    projectLimit: entitlements.projectLimit,
    implementationAgent: entitlements.features.implementationAgent,
    commercialPolicy: entitlements.commercialPolicy,
    // No approved per-plan AI operation restriction exists; the confirmed
    // implementation-agent entitlement is excluded because that operation
    // is not implemented.
    allowedOperations: AI_OPERATION_TYPE_VALUES,
  }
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
      reason: Extract<
        AiFailureReason,
        'session' | 'restricted' | 'not-found' | 'concurrency-limit' | 'unavailable'
      >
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

  // Restrictions apply to interactive operations, durable registration, queued
  // execution and canonical acceptance through this shared policy.
  const restriction = await resolveEffectiveAccountRestriction(input.accountId)
  if (restriction) {
    return { allowed: false, reason: 'restricted' }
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
    return { allowed: false, reason: 'unavailable' }
  }

  if (options.checkCapacity !== false) {
    const background = AI_BACKGROUND_OPERATION_TYPES.includes(input.operationType)
    const limit =
      options.maxActiveOperations ??
      (background
        ? AI_MAX_ACTIVE_BACKGROUND_OPERATIONS_PER_ACCOUNT
        : AI_MAX_ACTIVE_OPERATIONS_PER_ACCOUNT)
    const active = await countActiveOperationsForAccount(
      input.accountId,
      background ? 'background' : 'requested',
    )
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
    if (decision.reason === 'restricted') {
      throw new AiOperationError(
        'restricted',
        'Your account is restricted. Contact support for help.',
        { retryable: false },
      )
    }
    if (decision.reason === 'unavailable') {
      throw new AiOperationError(
        'unavailable',
        'This AI operation is not available for your current plan.',
        { retryable: false },
      )
    }
    throw new AiOperationError('not-found', 'The requested project was not found.', {
      retryable: false,
    })
  }
}
