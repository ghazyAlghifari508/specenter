import '@tanstack/react-start/server-only'
import { getDatabase } from '@/db'
import { AiOperationError } from '@/server/ai/errors'
import {
  registerOperation,
  registerOperationWithDb,
  type RegisterOperationInput,
  type RegisterOperationResult,
} from '@/server/ai/operations-store'
import { ACTIVE_COMMERCIAL_USAGE_POLICY, type CommercialUsagePolicy } from './commercial-policy'
import { resolveEffectiveSubscriptionFromDb } from './entitlements'
import {
  CommercialUsageLimitError,
  reserveCommercialUsageInTransaction,
  settleCommercialUsageForOperation,
  type SettlementOutcome,
} from './usage-accounting'

/**
 * Operation registration with commercial usage reservation.
 *
 * The reservation and the operation row commit in one transaction, so a
 * failed registration cannot strand a reservation. Under the shipped
 * (unconfigured) policy this is exactly the existing registration path.
 */
export async function registerOperationWithCommercialUsage(
  input: RegisterOperationInput,
  policy: CommercialUsagePolicy = ACTIVE_COMMERCIAL_USAGE_POLICY,
): Promise<RegisterOperationResult> {
  if (!policy.enabled) {
    return registerOperation(input)
  }

  try {
    return await getDatabase().transaction(async (tx) => {
      const registration = await registerOperationWithDb(tx, input)
      if (registration.status !== 'created') {
        return registration
      }
      const subscription = await resolveEffectiveSubscriptionFromDb(tx, input.accountId)
      await reserveCommercialUsageInTransaction(tx, {
        accountId: input.accountId,
        operationId: registration.operation.id,
        operationType: input.operationType,
        policy,
        subscription,
      })
      return registration
    })
  } catch (error) {
    if (error instanceof CommercialUsageLimitError) {
      throw new AiOperationError(
        error.reason === 'usage-limit' ? 'usage-limit' : 'configuration',
        error.message,
        { retryable: false },
      )
    }
    throw error
  }
}

/**
 * Best-effort settlement after a terminal transition. Failure is harmless:
 * the durable reservation is reconciled by the recovery cycle.
 */
export async function trySettleCommercialUsage(
  operationId: string | null | undefined,
): Promise<SettlementOutcome | null> {
  if (!operationId) return null
  return settleCommercialUsageForOperation(operationId)
}
