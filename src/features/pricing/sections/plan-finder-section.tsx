import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { PublicContainer } from '@/components/layout/public/public-container'
import { getButtonClassName } from '@/components/ui/button'
import { PlanIcon } from '@/features/pricing/components/plan-icon'
import { saveSelectedPlanDraft } from '@/features/pricing/lib/plan-selection-handoff'
import {
  getPlanPriceView,
  PLAN_CATALOG,
  PLAN_FINDER_DEFAULT_PLAN_ID,
  PLAN_FINDER_SCENARIOS,
  PLAN_ORDER,
  type BillingPeriod,
  type PlanId,
} from '@/features/pricing/pricing-content'
import { cn } from '@/lib/cn'

export interface PlanFinderSectionProps {
  billingPeriod: BillingPeriod
}

/**
 * Interactive plan finder replacing the former AI-usage explanation.
 * Scenario selection is local UI state; the suggested plan reuses the shared
 * plan catalog and the billing period owned by the Plans & pricing section.
 */
export function PlanFinderSection({ billingPeriod }: PlanFinderSectionProps) {
  const [selectedPlanId, setSelectedPlanId] = useState<PlanId>(PLAN_FINDER_DEFAULT_PLAN_ID)
  const scenario = PLAN_FINDER_SCENARIOS[selectedPlanId]
  const plan = PLAN_CATALOG[selectedPlanId]
  const priceView = getPlanPriceView(selectedPlanId, billingPeriod)

  return (
    <section
      aria-labelledby="plan-finder-heading"
      className="border-t border-border-subtle bg-surface-subtle py-14 md:py-16 lg:py-20"
    >
      <PublicContainer>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-8">
          <div className="min-w-0">
            <h2
              id="plan-finder-heading"
              className="text-[28px] font-normal leading-[1.2] tracking-[-0.02em] text-foreground md:text-[32px] lg:text-[34px]"
            >
              Find the right plan for your projects.
            </h2>
            <p className="mt-3 text-[15px] leading-[1.6] text-foreground-secondary md:text-[16px]">
              Choose how you work. Find a plan that fits.
            </p>

            <fieldset className="mt-9 min-w-0">
              <legend className="text-[13px] font-medium uppercase tracking-[0.06em] text-foreground">
                What are you working on?
              </legend>

              <div className="mt-4 space-y-3">
                {PLAN_ORDER.map((planId) => {
                  const option = PLAN_FINDER_SCENARIOS[planId]
                  const selected = planId === selectedPlanId

                  return (
                    <label
                      key={planId}
                      data-testid={`plan-finder-scenario-${planId}`}
                      className={cn(
                        'flex cursor-pointer items-start gap-4 rounded-[10px] border bg-surface px-4 py-4 transition-colors duration-150 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent sm:px-5',
                        selected ? 'border-accent' : 'border-border hover:border-border-strong',
                      )}
                    >
                      <input
                        type="radio"
                        name="plan-finder-scenario"
                        value={planId}
                        checked={selected}
                        onChange={() => setSelectedPlanId(planId)}
                        className="sr-only"
                      />

                      <PlanIcon planId={planId} />

                      <span className="min-w-0 flex-1">
                        <span className="block text-[15px] font-medium leading-[1.4] text-foreground">
                          {option.title}
                        </span>
                        <span className="mt-0.5 block text-[13px] leading-[1.5] text-foreground-secondary">
                          {option.description}
                        </span>
                      </span>

                      <span
                        aria-hidden="true"
                        className={cn(
                          'mt-1 flex size-4 shrink-0 items-center justify-center rounded-full border',
                          selected ? 'border-accent' : 'border-border-strong',
                        )}
                      >
                        {selected ? <span className="size-2 rounded-full bg-accent" /> : null}
                      </span>
                    </label>
                  )
                })}
              </div>
            </fieldset>
          </div>

          <aside
            aria-labelledby="plan-finder-suggested-heading"
            data-testid="plan-finder-recommendation"
            className="flex h-full flex-col rounded-[12px] border border-border bg-surface p-5 sm:p-6"
          >
            <h3
              id="plan-finder-suggested-heading"
              className="text-[12px] font-medium uppercase tracking-[0.06em] text-foreground-muted"
            >
              Suggested plan
            </h3>

            <div aria-live="polite" aria-atomic="true" className="flex-1">
              <div className="mt-4 flex items-center gap-3">
                <PlanIcon planId={selectedPlanId} />
                <p
                  data-testid="plan-finder-plan-name"
                  className="text-[20px] font-medium leading-[1.3] text-foreground"
                >
                  {plan.name}
                </p>
              </div>

              <div className="mt-4">
                <div className="flex items-baseline gap-1.5">
                  <span
                    data-testid="plan-finder-price"
                    className="text-[32px] font-normal leading-none tracking-[-0.03em] text-foreground tabular-nums"
                  >
                    {priceView.amountLabel}
                  </span>
                  <span className="text-[13px] text-foreground-secondary">
                    {priceView.interval}
                  </span>
                </div>
                {priceView.annualNote ? (
                  <p
                    data-testid="plan-finder-annual-note"
                    className="mt-1.5 text-[12px] text-foreground-secondary"
                  >
                    {priceView.annualNote}
                  </p>
                ) : null}
              </div>

              <p className="mt-4 text-[14px] leading-[1.55] text-foreground-secondary">
                {scenario.recommendation}
              </p>
            </div>

            <Link
              to="/register"
              onClick={() =>
                saveSelectedPlanDraft(selectedPlanId, billingPeriod, 'pricing-plan-finder')
              }
              className={cn(
                getButtonClassName({ variant: 'primary', size: 'md' }),
                'mt-5 w-full justify-center',
              )}
            >
              {plan.ctaLabel}
            </Link>
          </aside>
        </div>
      </PublicContainer>
    </section>
  )
}
