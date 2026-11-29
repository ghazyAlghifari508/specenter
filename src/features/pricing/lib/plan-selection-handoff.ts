import type { BillingPeriod, PlanId } from '@/features/pricing/pricing-content'

export const PLAN_SELECTION_STORAGE_KEY = 'specenter.selected-plan'

export type PlanSelectionSource =
  | 'pricing-cards'
  | 'pricing-comparison'
  | 'pricing-closing'
  | 'landing-preview'

export interface PlanSelectionDraft {
  planId: PlanId
  billingPeriod: BillingPeriod
  source: PlanSelectionSource
  selectedAt: string
}

function getStorage(): Storage | null {
  if (typeof window === 'undefined') {
    return null
  }
  try {
    return window.sessionStorage
  } catch {
    return null
  }
}

/**
 * Store intended plan and billing period selection locally for downstream onboarding / subscription flows (F09, F19, F20).
 */
export function saveSelectedPlanDraft(
  planId: PlanId,
  billingPeriod: BillingPeriod,
  source: PlanSelectionSource,
): PlanSelectionDraft {
  const draft: PlanSelectionDraft = {
    planId,
    billingPeriod,
    source,
    selectedAt: new Date().toISOString(),
  }

  const storage = getStorage()
  if (storage) {
    try {
      storage.setItem(PLAN_SELECTION_STORAGE_KEY, JSON.stringify(draft))
    } catch {
      // Ignore private browsing or storage quota errors safely.
    }
  }

  return draft
}

/**
 * Read a previously stored plan selection draft from session storage, if valid.
 */
export function readSelectedPlanDraft(): PlanSelectionDraft | null {
  const storage = getStorage()
  if (!storage) {
    return null
  }

  try {
    const raw = storage.getItem(PLAN_SELECTION_STORAGE_KEY)
    if (!raw) {
      return null
    }
    const parsed: unknown = JSON.parse(raw)
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      'planId' in parsed &&
      'billingPeriod' in parsed &&
      'source' in parsed &&
      'selectedAt' in parsed &&
      (parsed.planId === 'free' || parsed.planId === 'pro' || parsed.planId === 'max') &&
      (parsed.billingPeriod === 'monthly' || parsed.billingPeriod === 'yearly') &&
      typeof parsed.source === 'string' &&
      typeof parsed.selectedAt === 'string'
    ) {
      return {
        planId: parsed.planId,
        billingPeriod: parsed.billingPeriod,
        source: parsed.source as PlanSelectionSource,
        selectedAt: parsed.selectedAt,
      }
    }
    return null
  } catch {
    return null
  }
}

/**
 * Clear stored plan selection once consumed.
 */
export function clearSelectedPlanDraft(): void {
  const storage = getStorage()
  if (!storage) {
    return
  }

  try {
    storage.removeItem(PLAN_SELECTION_STORAGE_KEY)
  } catch {
    // Ignore storage errors safely.
  }
}
