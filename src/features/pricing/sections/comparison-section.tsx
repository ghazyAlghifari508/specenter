import { Link } from '@tanstack/react-router'
import { Check, Minus, Plus, X } from 'lucide-react'
import { useState } from 'react'
import { PublicContainer } from '@/components/layout/public/public-container'
import { getButtonClassName } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { PlanIcon } from '@/features/pricing/components/plan-icon'
import { saveSelectedPlanDraft } from '@/features/pricing/lib/plan-selection-handoff'
import {
  comparisonRowDiffers,
  COMPARISON_GROUPS,
  getPlanPriceView,
  PLAN_CATALOG,
  PLAN_ORDER,
  type BillingPeriod,
  type ComparisonCell,
  type PlanId,
} from '@/features/pricing/pricing-content'
import { cn } from '@/lib/cn'

/**
 * Clear the sticky public navbar: 64px mobile / 68px tablet / 72px desktop.
 * `z-30` stays below the navbar's `z-40`.
 */
const STICKY_HEADER = 'sticky top-16 z-30 md:top-[68px] lg:top-[72px]'

function renderComparisonCellContent(cell: ComparisonCell, highlightedColumn: boolean) {
  if (cell.kind === 'included') {
    return (
      <span className="inline-flex items-center justify-center">
        <Check
          className={cn(
            'size-4 shrink-0',
            highlightedColumn ? 'text-accent-text' : 'text-foreground-secondary',
          )}
          aria-hidden="true"
        />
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

  return <span className="text-foreground">{cell.text}</span>
}

function renderMobileCellContent(cell: ComparisonCell) {
  if (cell.kind === 'included') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[13px] text-foreground">
        <Check className="size-3.5 text-accent-text dark:text-accent-text" aria-hidden="true" />
        <span>Available</span>
      </span>
    )
  }

  if (cell.kind === 'excluded') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[13px] text-foreground-secondary">
        <X className="size-3.5 text-foreground-muted" aria-hidden="true" />
        <span>Not available</span>
      </span>
    )
  }

  return <span className="text-[13px] text-foreground">{cell.text}</span>
}

export interface ComparisonSectionProps {
  billingPeriod: BillingPeriod
}

/**
 * Detailed Plan Comparison (`#compare-plans`): semantic five-column table on Tablet/Desktop
 * and plan-selector + 2-column comparison rows on Mobile without horizontal overflow.
 */
export function ComparisonSection({ billingPeriod }: ComparisonSectionProps) {
  const [selectedMobilePlan, setSelectedMobilePlan] = useState<PlanId>('pro')
  const [showDifferencesOnly, setShowDifferencesOnly] = useState(false)
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {}
    for (const group of COMPARISON_GROUPS) {
      initial[group.id] = group.defaultOpen
    }
    return initial
  })

  const toggleGroup = (groupId: string) => {
    setOpenGroups((prev) => ({
      ...prev,
      [groupId]: !prev[groupId],
    }))
  }

  const visibleGroups = COMPARISON_GROUPS.map((group) => ({
    ...group,
    rows: showDifferencesOnly ? group.rows.filter(comparisonRowDiffers) : group.rows,
  })).filter((group) => group.rows.length > 0)

  const activeMobileTier = PLAN_CATALOG[selectedMobilePlan]

  return (
    <section
      id="compare-plans"
      aria-labelledby="compare-plans-heading"
      className="scroll-mt-20 border-t border-border-subtle bg-background py-14 md:py-16 lg:py-20"
    >
      <PublicContainer>
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="max-w-[600px]">
            <h2
              id="compare-plans-heading"
              className="text-[26px] font-normal leading-[1.2] tracking-[-0.02em] text-foreground md:text-[32px]"
            >
              Compare plans
            </h2>
            <p className="mt-2.5 text-[15px] leading-[1.55] text-foreground-secondary">
              Compare features and find the plan that fits your workflow.
            </p>
          </div>

          <Switch
            label="Show differences only"
            checked={showDifferencesOnly}
            onCheckedChange={setShowDifferencesOnly}
            className="md:pb-0.5"
          />
        </div>

        {/* Desktop & Tablet semantic HTML comparison table */}
        <div className="mt-8 hidden rounded-[12px] border border-border bg-surface md:block">
          <table className="w-full table-fixed border-separate border-spacing-0 text-left">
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
                  className={cn(
                    STICKY_HEADER,
                    'border-b border-border bg-surface p-5 align-top font-normal',
                  )}
                >
                  <p className="text-[13px] font-medium text-foreground-secondary">Features</p>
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
                        STICKY_HEADER,
                        'border-b border-l border-border p-4 align-top font-normal lg:p-5',
                        isHighlighted
                          ? 'bg-accent-subtle text-accent-foreground dark:text-[#F0F0ED]'
                          : 'bg-surface text-foreground',
                      )}
                    >
                      <div className="flex items-center gap-2">
                        <PlanIcon planId={tier.id} />
                        <p className="text-[15px] font-medium">{tier.name}</p>
                      </div>

                      <div className="mt-1 flex items-baseline gap-1">
                        <span className="text-[18px] font-medium tabular-nums">
                          {priceView.amountLabel}
                        </span>
                        {priceView.compactInterval ? (
                          <span
                            className={cn(
                              'text-[12px]',
                              isHighlighted ? 'text-accent-text' : 'text-foreground-secondary',
                            )}
                          >
                            {priceView.compactInterval}
                          </span>
                        ) : null}
                      </div>
                      {priceView.annualNote ? (
                        <p className="mt-1 text-[11px] text-foreground-secondary">
                          {priceView.annualNote}
                        </p>
                      ) : null}

                      <div className="mt-3">
                        <Link
                          to="/register"
                          onClick={() =>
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
                        </Link>
                      </div>
                    </th>
                  )
                })}
              </tr>
            </thead>

            {visibleGroups.map((group) => {
              const isOpen = Boolean(openGroups[group.id])
              return (
                <tbody key={group.id}>
                  <tr>
                    <th
                      colSpan={5}
                      scope="colgroup"
                      className="border-t border-border bg-surface-subtle p-0 font-normal"
                    >
                      <button
                        type="button"
                        onClick={() => toggleGroup(group.id)}
                        aria-expanded={isOpen}
                        className="flex w-full cursor-pointer items-center justify-between px-5 py-3 text-left text-[12px] font-medium uppercase tracking-[0.06em] text-foreground transition-colors hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent)]"
                      >
                        <span>{group.title}</span>
                        {isOpen ? (
                          <Minus className="size-4 text-foreground-secondary" aria-hidden="true" />
                        ) : (
                          <Plus className="size-4 text-foreground-secondary" aria-hidden="true" />
                        )}
                      </button>
                    </th>
                  </tr>

                  {isOpen
                    ? group.rows.map((row) => (
                        <tr key={row.id}>
                          <th
                            scope="row"
                            className="border-t border-border px-5 py-3.5 text-[14px] font-normal text-foreground"
                          >
                            {row.label}
                          </th>
                          {PLAN_ORDER.map((planId) => (
                            <td
                              key={`${row.id}-${planId}`}
                              data-testid={`comparison-${row.id}-${planId}`}
                              className="border-t border-l border-border px-5 py-3.5 text-center text-[14px]"
                            >
                              {renderComparisonCellContent(row.cell(planId), planId === 'pro')}
                            </td>
                          ))}
                        </tr>
                      ))
                    : null}
                </tbody>
              )
            })}
          </table>
        </div>

        {/* Mobile plan selector + 2-column comparison panel (`pricing Mobile / Light`) */}
        <div className="mt-7 space-y-4 md:hidden" data-testid="mobile-comparison-panel">
          <div role="group" aria-label="Select plan to compare" className="space-y-2.5">
            {PLAN_ORDER.map((planId) => {
              const tier = PLAN_CATALOG[planId]
              const isSelected = selectedMobilePlan === planId
              const priceView = getPlanPriceView(tier.id, billingPeriod)

              return (
                <button
                  key={tier.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setSelectedMobilePlan(tier.id)}
                  className={cn(
                    'flex w-full cursor-pointer items-center justify-between gap-3 rounded-[10px] border px-4 py-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]',
                    isSelected
                      ? 'border-accent bg-accent-subtle text-accent-foreground dark:text-[#F0F0ED]'
                      : 'border-border bg-surface text-foreground',
                  )}
                >
                  <div>
                    <p className="text-[15px] font-medium">{tier.name}</p>
                    <p
                      className={cn(
                        'mt-0.5 text-[12px]',
                        isSelected ? 'text-accent-text' : 'text-foreground-secondary',
                      )}
                    >
                      {tier.description}
                    </p>
                  </div>

                  <div className="text-right">
                    <span className="text-[18px] font-medium tabular-nums">
                      {priceView.amountLabel}
                    </span>
                    {priceView.compactInterval ? (
                      <span
                        className={cn(
                          'ml-1 text-[12px]',
                          isSelected ? 'text-accent-text' : 'text-foreground-secondary',
                        )}
                      >
                        {priceView.compactInterval}
                      </span>
                    ) : null}
                  </div>
                </button>
              )
            })}
          </div>

          <div className="flex items-center justify-between px-1 text-[12px] text-foreground-secondary">
            <span>Showing comparison for {activeMobileTier.name}</span>
            <Link
              to="/register"
              onClick={() =>
                saveSelectedPlanDraft(activeMobileTier.id, billingPeriod, 'pricing-comparison')
              }
              className="font-medium text-accent-text underline underline-offset-4"
            >
              {activeMobileTier.ctaLabel}
            </Link>
          </div>

          <div className="divide-y divide-border overflow-hidden rounded-[12px] border border-border bg-surface">
            {visibleGroups.map((group) => {
              const isOpen = Boolean(openGroups[group.id])
              return (
                <div key={`mobile-${group.id}`}>
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.id)}
                    aria-expanded={isOpen}
                    className="flex w-full cursor-pointer items-center justify-between bg-surface-subtle px-4 py-3 text-left text-[12px] font-medium uppercase tracking-[0.06em] text-foreground"
                  >
                    <span>{group.title}</span>
                    {isOpen ? (
                      <Minus className="size-3.5 text-foreground-secondary" aria-hidden="true" />
                    ) : (
                      <Plus className="size-3.5 text-foreground-secondary" aria-hidden="true" />
                    )}
                  </button>

                  {isOpen ? (
                    <dl className="divide-y divide-border-subtle">
                      {group.rows.map((row) => (
                        <div
                          key={`mobile-${row.id}`}
                          className="flex items-center justify-between gap-4 px-4 py-3"
                        >
                          <dt className="text-[13px] text-foreground">{row.label}</dt>
                          <dd className="shrink-0 text-right">
                            {renderMobileCellContent(row.cell(selectedMobilePlan))}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  ) : null}
                </div>
              )
            })}
          </div>
        </div>
      </PublicContainer>
    </section>
  )
}
