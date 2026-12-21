import '@tanstack/react-start/server-only'
import { z } from 'zod'

/**
 * Commercial usage policy boundary.
 *
 * Provider measurement (P06–P11 `usage_records`) is the authoritative record
 * of what actually happened. This policy only decides how a *logical customer
 * operation* is treated commercially. The unresolved commercial decisions
 * (UD01 usage unit, UD02 commercial unit, UD03 allowances, UD09 renewal) are
 * NOT resolved here: the shipped policy is explicitly disabled, so no real
 * charging rule is invented.
 *
 * An approved policy can later be activated by replacing
 * `ACTIVE_COMMERCIAL_USAGE_POLICY` with a validated policy and registering it,
 * without redesigning the database or the payment lifecycle.
 */

export const CommercialSettlementActionSchema = z.enum(['settle', 'release'])
export type CommercialSettlementAction = z.infer<typeof CommercialSettlementActionSchema>

export const CommercialUsagePolicySchema = z
  .object({
    version: z.string().min(1).max(64),
    enabled: z.boolean(),
    unit: z.literal('operation'),
    /** Units reserved for one chargeable logical operation by default. */
    reservationAmount: z.number().int().min(0).max(1_000_000),
    /** Explicit per-operation weights; unspecified operations use the default. */
    operationCosts: z.record(z.string(), z.number().int().min(0).max(1_000_000)).default({}),
    /**
     * Approved per-plan allowance. Empty means unconfigured: reservations fail
     * closed instead of granting unlimited paid usage.
     */
    planAllowances: z.record(z.string(), z.number().int().min(0).max(1_000_000_000)).default({}),
    outcomes: z.object({
      success: z.literal('settle'),
      failure: CommercialSettlementActionSchema,
      cancelled: z.literal('release'),
      interrupted: CommercialSettlementActionSchema,
      unknownUsage: CommercialSettlementActionSchema,
    }),
    periodMode: z.enum(['calendar-month', 'subscription-anniversary']),
    timezone: z.literal('UTC'),
  })
  .strict()

export type CommercialUsagePolicy = z.infer<typeof CommercialUsagePolicySchema>

/**
 * The shipped policy: commercial enforcement is intentionally unconfigured.
 * The interim authenticated planning-access behavior remains in force and no
 * allowance is enforced or granted.
 */
export const UNCONFIGURED_COMMERCIAL_USAGE_POLICY: CommercialUsagePolicy = {
  version: 'unconfigured-v1',
  enabled: false,
  unit: 'operation',
  reservationAmount: 0,
  operationCosts: {},
  planAllowances: {},
  outcomes: {
    success: 'settle',
    failure: 'release',
    cancelled: 'release',
    interrupted: 'release',
    unknownUsage: 'release',
  },
  periodMode: 'calendar-month',
  timezone: 'UTC',
}

/** The policy production code may apply. Disabled until a policy is approved. */
export const ACTIVE_COMMERCIAL_USAGE_POLICY: CommercialUsagePolicy =
  UNCONFIGURED_COMMERCIAL_USAGE_POLICY

const policyRegistry = new Map<string, CommercialUsagePolicy>()

function canonicalPolicyKey(policy: CommercialUsagePolicy): string {
  return JSON.stringify(policy)
}

/**
 * Registers a validated policy for historical ledger interpretation.
 * Re-registering the same version with a different definition is rejected so a
 * historical entry can never be reinterpreted silently.
 */
export function registerCommercialUsagePolicy(input: CommercialUsagePolicy): CommercialUsagePolicy {
  const policy = CommercialUsagePolicySchema.parse(input)
  const existing = policyRegistry.get(policy.version)
  if (existing && canonicalPolicyKey(existing) !== canonicalPolicyKey(policy)) {
    throw new Error(`Commercial policy version "${policy.version}" already has a definition`)
  }
  policyRegistry.set(policy.version, policy)
  return policy
}

export function resolveCommercialUsagePolicy(version: string): CommercialUsagePolicy | null {
  return policyRegistry.get(version) ?? null
}

export function isCommercialEnforcementEnabled(
  policy: CommercialUsagePolicy = ACTIVE_COMMERCIAL_USAGE_POLICY,
): boolean {
  return policy.enabled
}

/** Units a logical operation reserves. Always zero while unconfigured. */
export function resolveOperationCost(policy: CommercialUsagePolicy, operationType: string): number {
  if (!policy.enabled) return 0
  return policy.operationCosts[operationType] ?? policy.reservationAmount
}

export type CommercialOperationOutcome =
  | 'success'
  | 'failure'
  | 'cancelled'
  | 'interrupted'
  | 'unknown'

/** Settlement decision for a terminal logical operation. */
export function resolveSettlementAction(
  policy: CommercialUsagePolicy,
  outcome: CommercialOperationOutcome,
): CommercialSettlementAction {
  switch (outcome) {
    case 'success':
      return policy.outcomes.success
    case 'failure':
      return policy.outcomes.failure
    case 'cancelled':
      return policy.outcomes.cancelled
    case 'interrupted':
      return policy.outcomes.interrupted
    case 'unknown':
      return policy.outcomes.unknownUsage
  }
}

/**
 * Maps a terminal execution operation to the commercial outcome. Provider
 * usage uncertainty is preserved: an interrupted operation is never treated
 * as a successful one, and unknown provider measurement does not by itself
 * decide the commercial outcome.
 */
export function resolveOperationOutcome(input: {
  status: 'succeeded' | 'failed' | 'cancelled'
  errorCode: string | null
  interruptionReason: string | null
}): CommercialOperationOutcome {
  if (input.status === 'succeeded') return 'success'
  if (input.status === 'cancelled') return 'cancelled'
  if (input.errorCode === 'cancelled') return 'cancelled'
  if (input.interruptionReason !== null) return 'interrupted'
  if (input.errorCode === null) return 'unknown'
  return 'failure'
}
