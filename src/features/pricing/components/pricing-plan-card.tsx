import { Check } from 'lucide-react'
import type { ReactNode } from 'react'
import { PlanIcon } from '@/features/pricing/components/plan-icon'
import {
  getPlanPriceView,
  PLAN_CATALOG,
  type BillingPeriod,
  type PlanId,
} from '@/features/pricing/pricing-content'
import { cn } from '@/lib/cn'

/**
 * The approved public pricing card, shared by the Pricing page and the
 * pricing modal. Only the call-to-action differs per surface and is supplied
 * through the `action` slot; artwork, typography, and feature list are the
 * exact public presentation.
 */
export function PricingPlanCard({
  planId,
  billingPeriod,
  action,
  revealed = true,
  transitionDelay,
  className,
}: {
  planId: PlanId
  billingPeriod: BillingPeriod
  action: ReactNode
  revealed?: boolean
  transitionDelay?: string
  className?: string
}) {
  const tier = PLAN_CATALOG[planId]
  const isHighlighted = tier.highlighted
  const priceView = getPlanPriceView(tier.id, billingPeriod)

  return (
    <article
      data-testid={`plan-column-${tier.id}`}
      style={transitionDelay ? { transitionDelay } : undefined}
      className={cn(
        'flex h-full flex-col overflow-hidden rounded-[12px] border bg-surface transition-[opacity,transform] duration-500 ease-out motion-reduce:transition-none',
        isHighlighted ? 'border-accent' : 'border-border',
        revealed ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0',
        className,
      )}
    >
      {/* Plan top header strip */}
      <div className="flex min-h-[106px] flex-col justify-between border-b border-border bg-surface-secondary px-5 py-5 text-foreground dark:bg-[#262626] sm:px-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <h2 className="text-[18px] font-medium leading-[1.35]">{tier.name}</h2>
            {tier.badge ? (
              <span className="rounded-[4px] bg-accent px-2 py-0.5 text-[11px] font-medium leading-[16px] text-accent-foreground">
                {tier.badge}
              </span>
            ) : null}
          </div>

          <PlanIcon planId={tier.id} />
        </div>

        <p className="mt-2 text-[13px] leading-[1.45] text-foreground-secondary">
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
            <span className="text-[13px] text-foreground-secondary">{priceView.interval}</span>
          </div>
          {priceView.annualNote ? (
            <p className="mt-1.5 text-[12px] text-foreground-secondary">{priceView.annualNote}</p>
          ) : null}
        </div>

        {action}

        {/* Monthly AI usage */}
        <div>
          <p className="text-[14px] font-medium leading-[1.4] text-foreground">Monthly AI usage</p>
          <p className="mt-0.5 text-[12px] leading-[1.4] text-foreground-secondary">
            {tier.usageNote}
          </p>
        </div>

        {/* Plan entitlements list */}
        <div className="pt-1">
          <p className="text-[12px] font-medium text-foreground-secondary">{tier.sectionHeading}</p>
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
}
