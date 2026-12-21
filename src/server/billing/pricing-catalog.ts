import '@tanstack/react-start/server-only'
import { z } from 'zod'
import {
  PLAN_CATALOG,
  PLAN_IDS,
  type BillingPeriod,
  type PlanId,
} from '@/features/pricing/pricing-content'

/**
 * Authoritative server plan/pricing boundary.
 *
 * Display identity, project limits and feature entitlements are derived from
 * the single shared pricing catalog (`pricing-content.ts`). The payable
 * checkout amount is a separate, explicitly configured value: the marketing
 * page shows USD while Midtrans settles in the merchant's currency (IDR).
 * No exchange rate is ever invented, so an unconfigured amount simply makes
 * that plan/interval non-purchasable.
 */

export const CHECKOUT_CURRENCY = 'IDR' as const
export type CheckoutCurrency = string

/**
 * Midtrans in Indonesia settles in IDR. Anything else must be an explicitly
 * supported provider currency before it can be configured.
 */
export const SUPPORTED_CHECKOUT_CURRENCIES: readonly string[] = ['IDR']

const MAX_CHECKOUT_AMOUNT = 2_000_000_000

const CheckoutAmountSchema = z
  .string()
  .trim()
  .regex(/^\d+$/)
  .transform((value) => Number.parseInt(value, 10))
  .refine((value) => Number.isSafeInteger(value) && value > 0 && value <= MAX_CHECKOUT_AMOUNT, {
    message: 'Checkout amount must be a positive integer within supported bounds.',
  })

export interface CheckoutPrice {
  /** Integer amount in the smallest currency unit (whole rupiah for IDR). */
  amount: number
  currency: CheckoutCurrency
}

export interface PlanCheckoutConfiguration {
  monthly: CheckoutPrice | null
  yearly: CheckoutPrice | null
}

export interface BillingPlanDefinition {
  planId: PlanId
  displayName: string
  /** `null` means explicitly unlimited. */
  projectLimit: number | null
  features: {
    aiRevisions: boolean
    previewChanges: boolean
    versionHistory: boolean
    implementationAgent: boolean
    extraUsageEligible: boolean
  }
  /** Paid checkout configuration; Free is never payable. */
  checkout: PlanCheckoutConfiguration
}

export interface BillingPricingCatalog {
  currency: CheckoutCurrency
  plans: Record<PlanId, BillingPlanDefinition>
  /** Stable identity of the configured price set (immutable order snapshots). */
  configurationVersion: string
}

function envAmount(source: Record<string, string | undefined>, key: string): CheckoutPrice | null {
  const raw = source[key]
  if (raw === undefined || raw.trim().length === 0) return null
  const parsed = CheckoutAmountSchema.safeParse(raw)
  if (!parsed.success) {
    throw new Error(`Invalid checkout price configuration in ${key}`)
  }
  return { amount: parsed.data, currency: CHECKOUT_CURRENCY }
}

function priceEnvKey(planId: PlanId, interval: BillingPeriod): string {
  return `MIDTRANS_PRICE_${planId.toUpperCase()}_${interval.toUpperCase()}_IDR`
}

/**
 * Builds the catalog. Throws for a configured but unsupported currency or a
 * malformed amount: incompatible provider configuration is rejected, not
 * silently rounded.
 */
export function loadBillingPricingCatalog(
  source: Record<string, string | undefined> = process.env,
): BillingPricingCatalog {
  const configuredCurrency = (source.MIDTRANS_CURRENCY ?? CHECKOUT_CURRENCY).trim().toUpperCase()
  if (!SUPPORTED_CHECKOUT_CURRENCIES.includes(configuredCurrency)) {
    throw new Error(
      `Unsupported checkout currency "${configuredCurrency}". Supported: ${SUPPORTED_CHECKOUT_CURRENCIES.join(', ')}`,
    )
  }

  const plans = {} as Record<PlanId, BillingPlanDefinition>
  for (const planId of PLAN_IDS) {
    const entry = PLAN_CATALOG[planId]
    const isFree = planId === 'free'
    plans[planId] = {
      planId,
      displayName: entry.name,
      projectLimit: entry.projectLimit,
      features: {
        aiRevisions: entry.aiRevisionsIncluded,
        previewChanges: entry.previewChangesIncluded,
        versionHistory: entry.versionHistoryIncluded,
        implementationAgent: entry.aiAgentIncluded,
        extraUsageEligible: entry.extraUsageEligible,
      },
      checkout: isFree
        ? { monthly: null, yearly: null }
        : {
            monthly: envAmount(source, priceEnvKey(planId, 'monthly')),
            yearly: envAmount(source, priceEnvKey(planId, 'yearly')),
          },
    }
  }

  const versionParts = PLAN_IDS.flatMap((planId) =>
    (['monthly', 'yearly'] as const).map((interval) => {
      const price = plans[planId].checkout[interval]
      return `${planId}:${interval}:${price ? price.amount : 'unconfigured'}`
    }),
  )

  return {
    currency: configuredCurrency,
    plans,
    configurationVersion: `${configuredCurrency.toLowerCase()}-${versionParts.join('|')}`,
  }
}

export function getPlanDefinition(
  catalog: BillingPricingCatalog,
  planId: PlanId,
): BillingPlanDefinition {
  return catalog.plans[planId]
}

export function resolveProjectLimit(catalog: BillingPricingCatalog, planId: PlanId): number | null {
  return catalog.plans[planId].projectLimit
}

export function resolveCheckoutPrice(
  catalog: BillingPricingCatalog,
  planId: PlanId,
  interval: BillingPeriod,
): CheckoutPrice | null {
  if (planId === 'free') return null
  return catalog.plans[planId].checkout[interval]
}
