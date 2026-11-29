import { Link, createFileRoute } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { BrandMark } from '@/components/shared/brand-mark'
import { getButtonClassName } from '@/components/ui/button'
import { readSelectedPlanDraft } from '@/features/pricing/lib/plan-selection-handoff'

export const Route = createFileRoute('/_user/billing')({
  head: () => ({
    meta: [{ title: 'Plan & billing — Specenter' }],
  }),
  component: BillingPlaceholderRoute,
})

function BillingPlaceholderRoute() {
  const selectedPlan = readSelectedPlanDraft()

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="flex h-[52px] items-center justify-between border-b border-border bg-background px-5">
        <div className="flex items-center gap-2.5 text-[14px] font-medium">
          <BrandMark size={24} />
          <span>Specenter</span>
          <span className="text-foreground-muted">/</span>
          <span className="text-foreground-secondary">Plan &amp; billing</span>
        </div>

        <Link
          to="/app"
          className={getButtonClassName({ variant: 'secondary', size: 'sm', className: 'h-8' })}
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          <span>Back to All projects</span>
        </Link>
      </header>

      <main className="mx-auto max-w-[640px] px-5 py-10">
        <section className="space-y-3 rounded-[12px] border border-border bg-surface p-6 dark:bg-[#1C1C1C]">
          <span className="inline-flex rounded-full bg-accent-subtle px-2.5 py-0.5 text-[11px] font-medium text-accent-foreground dark:bg-[#0D2C36] dark:text-[#67D8F7]">
            F19 Plan &amp; Billing Boundary
          </span>
          <h1 className="text-[22px] font-medium tracking-[-0.02em]">Plan &amp; billing</h1>
          <p className="text-[14px] text-foreground-secondary">
            Current prototype plan: <span className="font-medium text-foreground">FREE</span>. Full
            subscription management and checkout belong to F19–F20.
          </p>

          {selectedPlan ? (
            <div className="rounded-[8px] border border-border bg-surface-subtle p-4 text-[13px] text-foreground-secondary dark:bg-[#202020]">
              <p className="font-medium text-foreground">Pending pricing intent (not activated)</p>
              <p className="mt-1">
                Plan: {selectedPlan.planId} ({selectedPlan.billingPeriod}) &mdash; awaiting checkout
                confirmation in F19/F20.
              </p>
            </div>
          ) : null}
        </section>
      </main>
    </div>
  )
}
