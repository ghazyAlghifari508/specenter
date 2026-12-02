import { Link } from '@tanstack/react-router'
import { ArrowDown, Check, Gauge, Layers, Rocket, Sparkles } from 'lucide-react'
import { PublicContainer } from '@/components/layout/public/public-container'
import { getButtonClassName } from '@/components/ui/button'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { saveSelectedPlanDraft } from '@/features/pricing/lib/plan-selection-handoff'
import {
  getPlanPriceView,
  PLAN_CATALOG,
  PLAN_ORDER,
  YEARLY_SAVINGS_LABEL,
  type BillingPeriod,
  type PlanId,
} from '@/features/pricing/pricing-content'
import { useInView } from '@/features/landing/lib/use-in-view'
import { usePrefersReducedMotion } from '@/features/landing/lib/use-prefers-reduced-motion'
import { cn } from '@/lib/cn'

const BILLING_OPTIONS: { value: BillingPeriod; label: string }[] = [
  { value: 'monthly', label: 'Monthly' },
  { value: 'yearly', label: 'Yearly' },
]

function renderPlanBadgeIcon(planId: PlanId, highlighted: boolean) {
  const iconClass = cn(
    'size-3.5',
    highlighted ? 'text-accent-text dark:text-[#67D8F7]' : 'text-foreground-secondary',
  )
  if (planId === 'free') {
    return <Layers className={iconClass} aria-hidden="true" />
  }
  if (planId === 'starter') {
    return <Rocket className={iconClass} aria-hidden="true" />
  }
  if (planId === 'pro') {
    return <Sparkles className={iconClass} aria-hidden="true" />
  }
  return <Gauge className={iconClass} aria-hidden="true" />
}

export interface PlansSectionProps {
  billingPeriod: BillingPeriod
  onBillingPeriodChange: (nextPeriod: BillingPeriod) => void
}

/**
 * Plans & Pricing hero intro, billing-period selector, and connected four-plan
 * Free/Starter/Pro/Max matrix.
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
      className="bg-background pt-10 pb-12 sm:pt-12 md:pt-14 md:pb-16 lg:pt-16"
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
              Start on Free. Move to a paid plan when your planning needs more monthly AI usage or a
              bigger project library.
            </p>
          </div>

          <div className="flex flex-col items-start gap-2 md:items-end">
            <SegmentedControl
              ariaLabel="Billing period"
              options={BILLING_OPTIONS}
              value={billingPeriod}
              onValueChange={onBillingPeriodChange}
              size="md"
            />
            {billingPeriod === 'yearly' ? (
              <p
                data-testid="billing-savings-note"
                className="text-[12px] leading-[1.45] text-foreground-secondary"
              >
                {YEARLY_SAVINGS_LABEL} with yearly billing
              </p>
            ) : null}
          </div>
        </div>

        {/* Two columns on tablet, four connected columns on desktop, stacked on mobile */}
        <div
          ref={gridRef}
          className="mt-8 grid grid-cols-1 gap-5 md:mt-10 md:grid-cols-2 lg:grid-cols-4 lg:gap-0 lg:divide-x lg:divide-border lg:overflow-hidden lg:rounded-[12px] lg:border lg:border-border lg:bg-surface"
        >
          {PLAN_ORDER.map((planId, planIndex) => {
            const tier = PLAN_CATALOG[planId]
            const isHighlighted = tier.highlighted
            const priceView = getPlanPriceView(tier.id, billingPeriod)
            const usageSubline = billingPeriod === 'yearly' ? tier.yearlyUsageNote : tier.usageNote

            return (
              <article
                key={tier.id}
                data-testid={`plan-column-${tier.id}`}
                style={{
                  transitionDelay: prefersReducedMotion ? '0ms' : `${planIndex * 80}ms`,
                }}
                className={cn(
                  'flex h-full flex-col overflow-hidden rounded-[12px] border bg-surface transition-[opacity,transform] duration-500 ease-out motion-reduce:transition-none lg:rounded-none lg:border-0',
                  isHighlighted ? 'border-accent' : 'border-border',
                  revealed ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0',
                )}
              >
                {/* Plan top header strip */}
                <div
                  className={cn(
                    'flex min-h-[106px] flex-col justify-between border-b border-border px-5 py-5 sm:px-6',
                    isHighlighted
                      ? 'bg-[#DFF5FD] text-[#062B36] dark:bg-[#0D2C36] dark:text-[#F0F0ED]'
                      : 'bg-surface-secondary text-foreground dark:bg-[#262626]',
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <h2 className="text-[18px] font-medium leading-[1.35]">{tier.name}</h2>
                      {tier.badge ? (
                        <span className="rounded-[4px] bg-accent px-2 py-0.5 text-[11px] font-medium leading-[16px] text-accent-foreground">
                          {tier.badge}
                        </span>
                      ) : null}
                    </div>

                    <span
                      className={cn(
                        'inline-flex size-6 items-center justify-center rounded-[6px] border bg-surface',
                        isHighlighted ? 'border-accent' : 'border-border',
                      )}
                    >
                      {renderPlanBadgeIcon(tier.id, isHighlighted)}
                    </span>
                  </div>

                  <p
                    className={cn(
                      'mt-2 text-[13px] leading-[1.45]',
                      isHighlighted
                        ? 'text-[#062B36] dark:text-[#67D8F7]'
                        : 'text-foreground-secondary',
                    )}
                  >
                    {tier.description}
                  </p>
                </div>

                {/* Plan body */}
                <div className="flex flex-1 flex-col gap-5 p-5 sm:p-6">
                  <div className="min-h-[56px]">
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-[32px] font-normal leading-none tracking-[-0.03em] text-foreground tabular-nums">
                        {priceView.amountLabel}
                      </span>
                      <span className="text-[13px] text-foreground-secondary">
                        {priceView.interval}
                      </span>
                    </div>
                    {priceView.annualNote ? (
                      <p className="mt-1.5 text-[12px] text-foreground-secondary">
                        {priceView.annualNote}
                      </p>
                    ) : null}
                  </div>

                  <Link
                    to="/register"
                    onClick={() => saveSelectedPlanDraft(tier.id, billingPeriod, 'pricing-cards')}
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

                  {/* Monthly AI usage allocation panel */}
                  <div
                    className={cn(
                      'min-h-[84px] rounded-[8px] border p-3.5',
                      isHighlighted
                        ? 'border-accent bg-surface'
                        : 'border-border-subtle bg-surface-subtle dark:bg-[#202020]',
                    )}
                  >
                    <p
                      className={cn(
                        'text-[14px] font-medium leading-[1.4]',
                        isHighlighted ? 'text-accent-text dark:text-[#67D8F7]' : 'text-foreground',
                      )}
                    >
                      {tier.usageSummary}
                    </p>
                    <p className="mt-0.5 text-[12px] leading-[1.4] text-foreground-secondary">
                      {usageSubline}
                    </p>
                  </div>

                  {/* Plan entitlements list */}
                  <div className="pt-1">
                    <p className="text-[12px] font-medium text-foreground-secondary">
                      {tier.sectionHeading}
                    </p>
                    <ul className="mt-3 space-y-2.5 text-[14px] leading-[1.45] text-foreground">
                      {tier.features.map((feature) => (
                        <li key={feature} className="flex items-start gap-2.5">
                          <Check
                            className={cn(
                              'mt-[3px] size-3.5 shrink-0',
                              isHighlighted
                                ? 'text-accent-text dark:text-[#67D8F7]'
                                : 'text-foreground-secondary',
                            )}
                            aria-hidden="true"
                          />
                          <span>{feature}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </article>
            )
          })}
        </div>

        {/* Disclaimer + Compare plans anchor link */}
        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[13px] leading-[1.5] text-foreground-secondary">
            Plan prices are final. Monthly AI usage allowances and project limits are not set yet.
          </p>
          <a
            href="#compare-plans"
            className="inline-flex shrink-0 items-center gap-1.5 text-[13px] font-medium text-foreground transition-colors hover:text-accent-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            <span>Compare plans</span>
            <ArrowDown className="size-3.5 text-foreground-secondary" aria-hidden="true" />
          </a>
        </div>
      </PublicContainer>
    </section>
  )
}
