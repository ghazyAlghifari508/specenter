import '@tanstack/react-start/server-only'
import type {
  AdminPackageSummary,
  AdminPlanSummary,
} from '@/features/admin/domain/admin-schema'
import { PLAN_CATALOG, PLAN_IDS } from '@/features/pricing/pricing-content'
import { loadBillingPricingCatalog } from '@/server/billing/pricing-catalog'
import { requireAdminActor } from './authorization'

/**
 * Authoritative catalog visibility.
 *
 * The shared `PLAN_CATALOG` is the single plan source and the P12 pricing
 * catalog owns payable IDR amounts from explicit environment configuration.
 * This surface is read-only: no administrative override can contradict P12,
 * and credit packages/top-ups remain unapproved (UD01).
 */

export async function listAdminPlansOperation(request?: Request): Promise<AdminPlanSummary[]> {
  await requireAdminActor(request)
  const catalog = loadBillingPricingCatalog()
  const generatedAt = new Date().toISOString()
  return PLAN_IDS.map((planId, index) => {
    const entry = PLAN_CATALOG[planId]
    const definition = catalog.plans[planId]
    const monthly = definition.checkout.monthly
    const yearly = definition.checkout.yearly
    return {
      id: planId,
      name: entry.name,
      monthlyPrice: { amountMinor: Math.round(entry.pricing.monthly * 100), currency: 'USD' },
      // Commercial allowance remains unconfigured until UD01–UD03 are approved.
      monthlyAllowance: null,
      extraUsageEnabled: false,
      availability: 'published' as const,
      displayOrder: index,
      updatedAt: generatedAt,
      userCount: 0,
      projectLimit: entry.projectLimit,
      checkoutMonthlyAmount: monthly ? monthly.amount : null,
      checkoutYearlyAmount: yearly ? yearly.amount : null,
      checkoutCurrency: catalog.currency,
      checkoutAvailable: monthly !== null || yearly !== null,
      configurationVersion: catalog.configurationVersion,
    }
  })
}

/** No package/top-up catalog exists; the capability is unapproved. */
export async function listAdminPackagesOperation(
  request?: Request,
): Promise<AdminPackageSummary[]> {
  await requireAdminActor(request)
  return []
}
