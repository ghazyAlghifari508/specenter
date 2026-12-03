import { Link } from '@tanstack/react-router'
import { Check } from 'lucide-react'
import { useState } from 'react'
import { PublicContainer } from '@/components/layout/public/public-container'
import { getButtonClassName } from '@/components/ui/button'
import { PlanIcon } from '@/features/pricing/components/plan-icon'
import { saveSelectedPlanDraft } from '@/features/pricing/lib/plan-selection-handoff'
import {
  getPlanPriceView,
  PLAN_CATALOG,
  PLAN_FINDER_BENEFITS,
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
 * plan catalog, its three verified highlights, and the billing period owned by
 * the Plans & pricing section.
 */
export function PlanFinderSection({ billingPeriod }: PlanFinderSectionProps) {
  const [selectedPlanId, setSelectedPlanId] = useState<PlanId>(PLAN_FINDER_DEFAULT_PLAN_ID)
  const scenario = PLAN_FINDER_SCENARIOS[selectedPlanId]
  const plan = PLAN_CATALOG[selectedPlanId]
  const priceView = getPlanPriceView(selectedPlanId, billingPeriod)
  const benefits = PLAN_FINDER_BENEFITS[selectedPlanId]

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
              <legend className="text-[13px] font-medium tracking-[0.06em] text-foreground uppercase">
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
            className="flex h-full min-w-0 flex-col rounded-[12px] border border-border bg-surface p-5 sm:p-6"
          >
            <h3
              id="plan-finder-suggested-heading"
              className="text-[12px] font-medium tracking-[0.06em] text-foreground-muted uppercase"
            >
              Suggested plan
            </h3>

            <div aria-live="polite" aria-atomic="true" className="flex-1">
              <div className="mt-4 flex items-center justify-between gap-4">
                <div className="flex min-w-0 items-center gap-2.5">
                  <PlanIcon planId={selectedPlanId} />
                  <p
                    data-testid="plan-finder-plan-name"
                    className="truncate text-[18px] font-medium leading-[1.3] text-foreground"
                  >
                    {plan.name}
                  </p>
                </div>

                <div className="shrink-0 text-right">
                  <p className="flex items-baseline justify-end gap-1">
                    <span
                      data-testid="plan-finder-price"
                      className="text-[22px] font-normal leading-none tracking-[-0.03em] text-foreground tabular-nums"
                    >
                      {priceView.amountLabel}
                    </span>
                    <span className="text-[12px] text-foreground-secondary">
                      {priceView.compactInterval || priceView.interval}
                    </span>
                  </p>
                  {priceView.annualNote ? (
                    <p
                      data-testid="plan-finder-annual-note"
                      className="mt-1 text-[12px] text-foreground-secondary"
                    >
                      {priceView.annualNote}
                    </p>
                  ) : null}
                </div>
              </div>

              <p className="mt-3.5 text-[14px] leading-[1.55] text-foreground-secondary">
                {scenario.recommendation}
              </p>

              <div className="mt-5 border-t border-border-subtle pt-4">
                <p className="text-[13px] font-medium text-foreground">What's included</p>
                <ul className="mt-3 space-y-2">
                  {benefits.map((benefit) => (
                    <li
                      key={benefit}
                      className="flex items-start gap-2.5 text-[14px] leading-[1.45] text-foreground"
                    >
                      <Check
                        className="mt-[3px] size-3.5 shrink-0 text-foreground-secondary"
                        aria-hidden="true"
                      />
                      <span>{benefit}</span>
                    </li>
                  ))}
                </ul>
              </div>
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
