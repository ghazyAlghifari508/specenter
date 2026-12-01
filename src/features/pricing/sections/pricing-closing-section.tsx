import { Link } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'
import { PublicContainer } from '@/components/layout/public/public-container'
import { saveSelectedPlanDraft } from '@/features/pricing/lib/plan-selection-handoff'
import type { BillingPeriod } from '@/features/pricing/pricing-content'

export interface PricingClosingSectionProps {
  billingPeriod: BillingPeriod
}

/**
 * Closing Free Trial CTA band (`bg-surface`) matching FigCraft `8449` / `32016`.
 */
export function PricingClosingSection({ billingPeriod }: PricingClosingSectionProps) {
  return (
    <section
      aria-labelledby="pricing-closing-heading"
      className="border-t border-border-subtle bg-surface-subtle py-12 md:py-14"
    >
      <PublicContainer>
        <div className="flex flex-col gap-5 rounded-[12px] border border-border bg-[#DFF5FD] px-6 py-7 dark:bg-[#0D2C36] sm:flex-row sm:items-center sm:justify-between sm:px-8 sm:py-8">
          <div>
            <h2
              id="pricing-closing-heading"
              className="text-[22px] font-normal leading-[1.3] tracking-[-0.02em] text-[#062B36] dark:text-[#67D8F7] md:text-[24px]"
            >
              Try Specenter for free
            </h2>
            <p className="mt-1.5 text-[15px] leading-[1.5] text-[#062B36] dark:text-[#67D8F7]">
              Start planning your first software project.
            </p>
          </div>

          <Link
            to="/register"
            onClick={() => saveSelectedPlanDraft('free', billingPeriod, 'pricing-closing')}
            className="inline-flex w-full shrink-0 items-center justify-center gap-1.5 rounded-[6px] bg-[#161616] px-5 py-2.5 text-[14px] font-medium text-white transition-colors hover:bg-[#292929] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 sm:w-auto dark:bg-accent dark:text-accent-foreground dark:hover:bg-accent-hover"
          >
            <span>Get started</span>
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </PublicContainer>
    </section>
  )
}
