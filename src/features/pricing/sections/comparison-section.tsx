import { Check, X } from 'lucide-react'
import { PublicContainer } from '@/components/layout/public/public-container'
import { PublicPlanCta } from '@/components/layout/public/public-plan-cta'
import { getButtonClassName } from '@/components/ui/button'
import { PlanIcon } from '@/features/pricing/components/plan-icon'
import { saveSelectedPlanDraft } from '@/features/pricing/lib/plan-selection-handoff'
import {
  COMPARISON_ROWS,
  getPlanPriceView,
  PLAN_CATALOG,
  PLAN_ORDER,
  type BillingPeriod,
  type ComparisonCell,
} from '@/features/pricing/pricing-content'
import { cn } from '@/lib/cn'

function renderComparisonCell(cell: ComparisonCell) {
  if (cell.kind === 'included') {
    return (
      <span className="inline-flex items-center justify-center">
        <Check className="size-4 shrink-0 text-foreground-secondary" aria-hidden="true" />
        <span className="sr-only">{cell.label}</span>
      </span>
    )
  }

  if (cell.kind === 'excluded') {
    return (
      <span className="inline-flex items-center justify-center">
        <X className="size-4 shrink-0 text-foreground-muted" aria-hidden="true" />
        <span className="sr-only">{cell.label}</span>
      </span>
    )
  }

  return <span className="text-foreground tabular-nums">{cell.text}</span>
}

export interface ComparisonSectionProps {
  billingPeriod: BillingPeriod
}

/**
 * Compact Compare plans table (`#compare-plans`): a five-column table of the
 * genuine plan differences, with plan headers and CTAs in the last row. The
 * former differences toggle, category accordions, sticky header, and mobile
 * plan selector were removed in R23; a narrow viewport scrolls the table itself
 * so the page never overflows horizontally.
 */
export function ComparisonSection({ billingPeriod }: ComparisonSectionProps) {
  return (
    <section
      id="compare-plans"
      aria-labelledby="compare-plans-heading"
      className="scroll-mt-20 py-14 md:py-16 lg:py-20"
    >
      <PublicContainer>
        <div className="max-w-[600px]">
          <h2
            id="compare-plans-heading"
            className="text-[26px] font-normal leading-[1.2] tracking-[-0.02em] text-foreground md:text-[32px]"
          >
            Compare plans
          </h2>
          <p className="mt-2.5 text-[15px] leading-[1.55] text-foreground-secondary">
            See what you get as you upgrade.
          </p>
          <p className="mt-2 text-[13px] leading-[1.5] text-foreground-muted">
            All plans include core planning tools, AI-assisted revisions within their allowance, and
            Markdown export.
          </p>
        </div>

        <div className="relative mt-8 overflow-x-auto rounded-[12px] border border-border bg-surface">
          <table className="w-full min-w-[680px] table-fixed border-separate border-spacing-0 text-left">
            <caption className="sr-only">
              Comparison of Free, Starter, Pro, and Max plans and entitlements
            </caption>
            <colgroup>
              <col className="w-[28%]" />
              <col className="w-[18%]" />
              <col className="w-[18%]" />
              <col className="w-[18%]" />
              <col className="w-[18%]" />
            </colgroup>

            <thead>
              <tr>
                <th
                  scope="col"
                  className="border-b border-border px-5 py-4 align-middle text-[13px] font-medium text-foreground-secondary"
                >
                  Features
                </th>

                {PLAN_ORDER.map((planId) => {
                  const tier = PLAN_CATALOG[planId]
                  const isHighlighted = tier.highlighted
                  const priceView = getPlanPriceView(tier.id, billingPeriod)

                  return (
                    <th
                      key={tier.id}
                      scope="col"
                      className={cn(
                        'border-b border-l border-border px-4 py-4 text-center align-middle font-normal lg:px-5',
                        isHighlighted
                          ? 'bg-accent-subtle text-accent-foreground dark:text-[#F0F0ED]'
                          : 'bg-surface text-foreground',
                      )}
                    >
                      <div className="flex items-center justify-center gap-2">
                        <PlanIcon planId={tier.id} />
                        <p className="text-[15px] font-medium">{tier.name}</p>
                      </div>

                      <div className="mt-1.5 flex items-baseline justify-center gap-1">
                        <span className="text-[18px] font-medium tabular-nums">
                          {priceView.amountLabel}
                        </span>
                        <span
                          className={cn(
                            'text-[12px]',
                            isHighlighted ? 'text-accent-text' : 'text-foreground-secondary',
                          )}
                        >
                          {priceView.compactInterval || priceView.interval}
                        </span>
                      </div>

                      {priceView.annualNote ? (
                        <p className="mt-1 text-[11px] text-foreground-secondary">
                          {priceView.annualNote}
                        </p>
                      ) : null}
                    </th>
                  )
                })}
              </tr>
            </thead>

            <tbody>
              {COMPARISON_ROWS.map((row) => (
                <tr key={row.id}>
                  <th
                    scope="row"
                    className="border-t border-border px-5 py-3 text-[14px] font-normal text-foreground"
                  >
                    {row.label}
                  </th>
                  {PLAN_ORDER.map((planId) => (
                    <td
                      key={`${row.id}-${planId}`}
                      data-testid={`comparison-${row.id}-${planId}`}
                      className="border-t border-l border-border px-5 py-3 text-center text-[14px]"
                    >
                      {renderComparisonCell(row.cell(planId))}
                    </td>
                  ))}
                </tr>
              ))}

              <tr>
                <th scope="row" className="border-t border-border px-5 py-5 align-middle">
                  <span className="sr-only">Get started with each plan</span>
                </th>
                {PLAN_ORDER.map((planId) => {
                  const tier = PLAN_CATALOG[planId]
                  const isHighlighted = tier.highlighted

                  return (
                    <td
                      key={`cta-${planId}`}
                      className="border-t border-l border-border px-4 py-5 text-center"
                    >
                      <PublicPlanCta
                        onUnauthenticatedClick={() =>
                          saveSelectedPlanDraft(tier.id, billingPeriod, 'pricing-comparison')
                        }
                        className={cn(
                          getButtonClassName({
                            variant: isHighlighted ? 'primary' : 'secondary',
                            size: 'sm',
                          }),
                          'w-full justify-center',
                        )}
                      >
                        {tier.ctaLabel}
                      </PublicPlanCta>
                    </td>
                  )
                })}
              </tr>
            </tbody>
          </table>
        </div>
      </PublicContainer>
    </section>
  )
}
