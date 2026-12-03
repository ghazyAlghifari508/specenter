import { useState } from 'react'
import type { BillingPeriod } from '@/features/pricing/pricing-content'
import { ComparisonSection } from '@/features/pricing/sections/comparison-section'
import { ExtraUsageSection } from '@/features/pricing/sections/extra-usage-section'
import { PlanFinderSection } from '@/features/pricing/sections/plan-finder-section'
import { PlansSection } from '@/features/pricing/sections/plans-section'
import { PricingClosingSection } from '@/features/pricing/sections/pricing-closing-section'
import { PricingFaqSection } from '@/features/pricing/sections/pricing-faq-section'

/**
 * Full Specenter Pricing Page (`03 · Pricing`).
 * Single `billingPeriod` state keeps Plans, Plan Finder, Comparison, and CTA handoffs synchronized.
 */
export function PricingPage() {
  const [billingPeriod, setBillingPeriod] = useState<BillingPeriod>('monthly')

  return (
    <div>
      <PlansSection billingPeriod={billingPeriod} onBillingPeriodChange={setBillingPeriod} />
      <PlanFinderSection billingPeriod={billingPeriod} />
      <ComparisonSection billingPeriod={billingPeriod} />
      <ExtraUsageSection />
      <PricingFaqSection />
      <PricingClosingSection billingPeriod={billingPeriod} />
    </div>
  )
}
