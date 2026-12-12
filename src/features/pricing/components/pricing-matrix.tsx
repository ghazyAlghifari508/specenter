import type { ReactNode } from 'react'
import { PricingPlanCard } from '@/features/pricing/components/pricing-plan-card'
import {
  PLAN_CATALOG,
  PLAN_ORDER,
  type BillingPeriod,
  type PlanCatalogEntry,
} from '@/features/pricing/pricing-content'
import { useInView } from '@/features/landing/lib/use-in-view'
import { usePrefersReducedMotion } from '@/features/landing/lib/use-prefers-reduced-motion'
import { cn } from '@/lib/cn'

export interface PricingMatrixPresentation {
  variant: 'primary' | 'secondary'
}

/**
 * The one pricing matrix shared by the public Pricing page and the pricing
 * modal: the connected outer container, responsive column layout, column
 * separators, and featured-plan CTA hierarchy exist only here. Consumers
 * differ solely in the CTA labels and actions supplied through
 * `renderPlanAction`; the visual variant always follows the featured plan,
 * never billing eligibility.
 */
export function PricingMatrix({
  billingPeriod,
  renderPlanAction,
  className,
}: {
  billingPeriod: BillingPeriod
  renderPlanAction: (tier: PlanCatalogEntry, presentation: PricingMatrixPresentation) => ReactNode
  className?: string
}) {
  const prefersReducedMotion = usePrefersReducedMotion()
  const { ref: gridRef, inView } = useInView<HTMLDivElement>({
    threshold: 0.1,
    triggerOnce: true,
    fallbackInView: true,
  })
  const revealed = inView || prefersReducedMotion

  return (
    <div
      ref={gridRef}
      className={cn(
        'grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4 lg:gap-0 lg:divide-x lg:divide-border lg:overflow-hidden lg:rounded-[12px] lg:border lg:border-border lg:bg-surface',
        className,
      )}
    >
      {PLAN_ORDER.map((planId, planIndex) => {
        const tier = PLAN_CATALOG[planId]

        return (
          <PricingPlanCard
            key={tier.id}
            planId={tier.id}
            billingPeriod={billingPeriod}
            revealed={revealed}
            transitionDelay={prefersReducedMotion ? '0ms' : `${planIndex * 80}ms`}
            className="lg:rounded-none lg:border-0"
            action={renderPlanAction(tier, {
              variant: tier.highlighted ? 'primary' : 'secondary',
            })}
          />
        )
      })}
    </div>
  )
}
