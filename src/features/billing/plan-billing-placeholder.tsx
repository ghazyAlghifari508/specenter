import { Separator } from '@/components/ui/separator'
import { readSelectedPlanDraft } from '@/features/pricing/lib/plan-selection-handoff'

/**
 * Temporary F19 boundary inside the shared Settings shell. It intentionally
 * exposes only the established FREE prototype state plus any unactivated
 * pricing intent; no billing mutation happens here.
 */
export function PlanBillingPlaceholder() {
  const selectedPlan = readSelectedPlanDraft()

  return (
    <div className="mx-auto flex w-full max-w-[920px] flex-col gap-4 md:gap-6">
      <header className="flex flex-col gap-1.5">
        <h1 className="text-[22px] font-semibold leading-[29px] tracking-[-0.02em] text-foreground md:text-[26px] md:leading-[34px] lg:text-[28px] lg:leading-9">
          Plan &amp; billing
        </h1>
        <p className="text-[13px] leading-[19px] text-foreground-secondary md:text-[14px] md:leading-[21px]">
          Manage your plan and subscription.
        </p>
      </header>

      <Separator className="bg-border-subtle" />

      <section aria-labelledby="current-plan-heading" className="flex flex-col gap-3">
        <h2
          id="current-plan-heading"
          className="text-[17px] font-semibold leading-[22px] text-foreground"
        >
          Current plan
        </h2>

        <div className="flex max-w-[520px] flex-col gap-3 rounded-[10px] border border-border bg-surface p-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[14px] font-medium text-foreground">Free</p>
            <span className="rounded-[6px] border border-border bg-surface-subtle px-2.5 py-1 text-[12px] font-medium leading-4 text-foreground-secondary">
              FREE
            </span>
          </div>
          <p className="text-[13px] leading-[18px] text-foreground-secondary">
            Plan management, usage, and checkout are implemented in F19–F20. No billing request is
            made from this prototype boundary.
          </p>
        </div>

        {selectedPlan ? (
          <div className="max-w-[520px] rounded-[8px] border border-border bg-surface-subtle p-4 text-[13px] leading-[18px] text-foreground-secondary">
            <p className="font-medium text-foreground">Pending pricing intent (not activated)</p>
            <p className="mt-1">
              Plan: {selectedPlan.planId} ({selectedPlan.billingPeriod}) — awaiting checkout
              confirmation in F19/F20.
            </p>
          </div>
        ) : null}
      </section>
    </div>
  )
}
