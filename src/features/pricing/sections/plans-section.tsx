import { Link } from '@tanstack/react-router'
import { ArrowDown } from 'lucide-react'
import { PublicContainer } from '@/components/layout/public/public-container'
import { getButtonClassName } from '@/components/ui/button'
import { BillingPeriodSelector } from '@/features/pricing/components/billing-period-selector'
import { PricingPlanCard } from '@/features/pricing/components/pricing-plan-card'
import { saveSelectedPlanDraft } from '@/features/pricing/lib/plan-selection-handoff'
import { PLAN_CATALOG, PLAN_ORDER, type BillingPeriod } from '@/features/pricing/pricing-content'
import { useInView } from '@/features/landing/lib/use-in-view'
import { usePrefersReducedMotion } from '@/features/landing/lib/use-prefers-reduced-motion'
import { cn } from '@/lib/cn'

export interface PlansSectionProps {
  billingPeriod: BillingPeriod
  onBillingPeriodChange: (nextPeriod: BillingPeriod) => void
}

/**
 * Plans & Pricing hero intro, billing-period selector, and connected four-plan
 * Free/Starter/Pro/Max matrix. Cards and selector are the shared pricing
 * components also used by the pricing modal.
 */
export function PlansSection({ billingPeriod, onBillingPeriodChange }: PlansSectionProps) {
  const prefersReducedMotion = usePrefersReducedMotion()
  const { ref: gridRef, inView } = useInView<HTMLDivElement>({
    threshold: 0.1,
    triggerOnce: true,
    fallbackInView: true,
  })
  const revealed = inView || prefersReducedMotion

  return (
    <section
      aria-labelledby="pricing-page-heading"
      className="pt-10 pb-12 sm:pt-12 md:pt-14 md:pb-16 lg:pt-16"
    >
      <PublicContainer>
        {/* Intro + billing selector */}
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div className="max-w-[620px]">
            <h1
              id="pricing-page-heading"
              className="text-[28px] font-normal leading-[1.25] tracking-[-0.02em] text-foreground md:text-[34px] md:leading-[1.22] lg:text-[44px] lg:leading-[1.2] lg:tracking-[-0.025em]"
            >
              Plans &amp; pricing
            </h1>
            <p className="mt-3 max-w-[560px] text-[15px] leading-[1.6] text-foreground-secondary md:text-[17px]">
              Start free. Upgrade as your projects grow.
            </p>
          </div>

          <BillingPeriodSelector
            billingPeriod={billingPeriod}
            onBillingPeriodChange={onBillingPeriodChange}
          />
        </div>

        {/* Two columns on tablet, four connected columns on desktop, stacked on mobile */}
        <div
          ref={gridRef}
          className="mt-8 grid grid-cols-1 gap-5 md:mt-10 md:grid-cols-2 lg:grid-cols-4 lg:gap-0 lg:divide-x lg:divide-border lg:overflow-hidden lg:rounded-[12px] lg:border lg:border-border lg:bg-surface"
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
                action={
                  <Link
                    to="/register"
                    onClick={() => saveSelectedPlanDraft(tier.id, billingPeriod, 'pricing-cards')}
                    className={cn(
                      getButtonClassName({
                        variant: tier.highlighted ? 'primary' : 'secondary',
                        size: 'md',
                      }),
                      'w-full justify-center',
                    )}
                  >
                    {tier.ctaLabel}
                  </Link>
                }
              />
            )
          })}
        </div>

        {/* Compare plans anchor link */}
        <div className="mt-5 flex justify-end">
          <a
            href="#compare-plans"
            className="inline-flex shrink-0 items-center gap-1.5 text-[13px] font-medium text-foreground transition-colors hover:text-accent-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            <span>Compare all features</span>
            <ArrowDown className="size-3.5 text-foreground-secondary" aria-hidden="true" />
          </a>
        </div>
      </PublicContainer>
    </section>
  )
}
