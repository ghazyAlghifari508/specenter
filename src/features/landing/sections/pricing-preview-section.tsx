import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Check } from 'lucide-react'
import { PublicContainer } from '@/components/layout/public/public-container'
import { getButtonClassName } from '@/components/ui/button'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { saveSelectedPlanDraft } from '@/features/pricing/lib/plan-selection-handoff'
import {
  formatPlanPrice,
  PLAN_CATALOG,
  PLAN_ORDER,
  type BillingPeriod,
} from '@/features/pricing/pricing-content'
import { cn } from '@/lib/cn'

const BILLING_OPTIONS: { value: BillingPeriod; label: string }[] = [
  { value: 'monthly', label: 'Monthly' },
  { value: 'yearly', label: 'Yearly' },
]

/**
 * Landing Pricing Preview (`bg-background`) synchronized with the shared F05 pricing catalog.
 */
export function PricingPreviewSection() {
  const [billingPeriod, setBillingPeriod] = useState<BillingPeriod>('monthly')

  return (
    <section
      aria-labelledby="landing-pricing-heading"
      className="bg-background py-16 md:py-20 lg:py-24"
    >
      <PublicContainer>
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div className="max-w-[600px]">
            <h2
              id="landing-pricing-heading"
              className="text-[28px] font-normal leading-[1.2] tracking-[-0.02em] text-foreground md:text-[34px] lg:text-[38px]"
            >
              Pricing
            </h2>
            <p className="mt-3 text-[16px] leading-[1.6] text-foreground-secondary md:text-[17px]">
              Generating a plan is free to try. Paid plans increase your monthly AI usage and active
              project library.
            </p>
          </div>

          <div className="flex flex-col items-start gap-2 md:items-end">
            <SegmentedControl
              ariaLabel="Billing period"
              options={BILLING_OPTIONS}
              value={billingPeriod}
              onValueChange={setBillingPeriod}
              size="md"
            />
            {billingPeriod === 'yearly' ? (
              <p className="font-mono text-[11px] text-foreground-muted">
                Yearly placeholder billing cycle selected
              </p>
            ) : null}
          </div>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 lg:mt-12 lg:grid-cols-3">
          {PLAN_ORDER.map((planId) => {
            const tier = PLAN_CATALOG[planId]
            const isHighlighted = tier.highlighted
            const interval = billingPeriod === 'yearly' ? tier.yearlyInterval : tier.monthlyInterval

            return (
              <article
                key={tier.id}
                className={cn(
                  'flex flex-col justify-between rounded-[14px] border p-6 sm:p-7',
                  isHighlighted
                    ? 'border-[#292929] bg-[#161616] text-white'
                    : 'border-border bg-surface text-foreground',
                )}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[19px] font-medium leading-[1.3]">{tier.name}</h3>
                    {tier.landingBadge ? (
                      <span className="rounded-full border border-[#343434] bg-[#242424] px-2.5 py-0.5 text-[11px] font-medium text-[#D4D4D4]">
                        {tier.landingBadge}
                      </span>
                    ) : null}
                  </div>

                  <p
                    className={cn(
                      'mt-1.5 text-[14px] leading-[1.45]',
                      isHighlighted ? 'text-[#B9B9B9]' : 'text-foreground-secondary',
                    )}
                  >
                    {tier.description}
                  </p>

                  <div className="mt-6 flex items-baseline gap-1.5">
                    <span className="text-[36px] font-normal leading-none tracking-[-0.03em] tabular-nums">
                      {formatPlanPrice(tier.price)}
                    </span>
                    <span
                      className={cn(
                        'text-[14px]',
                        isHighlighted ? 'text-[#B9B9B9]' : 'text-foreground-secondary',
                      )}
                    >
                      {interval}
                    </span>
                  </div>

                  <div className="mt-6">
                    <Link
                      to="/register"
                      onClick={() =>
                        saveSelectedPlanDraft(tier.id, billingPeriod, 'landing-preview')
                      }
                      className={cn(
                        getButtonClassName({
                          variant: isHighlighted ? 'primary' : 'secondary',
                          size: 'md',
                        }),
                        'w-full justify-center',
                      )}
                    >
                      {tier.ctaLabel}
                    </Link>
                  </div>

                  <ul className="mt-6 space-y-3 border-t border-current/10 pt-6 text-[14px] leading-[1.45]">
                    {tier.landingPreviewFeatures.map((feature) => (
                      <li key={feature} className="flex items-start gap-2.5">
                        <Check
                          className={cn(
                            'mt-0.5 size-4 shrink-0',
                            isHighlighted ? 'text-[var(--accent)]' : 'text-foreground-secondary',
                          )}
                          aria-hidden="true"
                        />
                        <span className={isHighlighted ? 'text-[#E4E4E4]' : 'text-foreground'}>
                          {feature}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div
                  className={cn(
                    'mt-6 flex items-center justify-between border-t pt-4 text-[13px]',
                    isHighlighted
                      ? 'border-[#292929] text-[#B9B9B9]'
                      : 'border-border-subtle text-foreground-secondary',
                  )}
                >
                  <span>Monthly AI usage</span>
                  <span
                    className={cn(
                      'font-mono font-medium',
                      isHighlighted ? 'text-white' : 'text-foreground',
                    )}
                  >
                    —
                  </span>
                </div>
              </article>
            )
          })}
        </div>

        <p className="mt-6 text-[13px] leading-[1.5] text-foreground-muted">
          Plan names, prices, and monthly AI usage allowances are placeholders and not final. Manual
          editing and exports do not consume AI usage.
        </p>
      </PublicContainer>
    </section>
  )
}
