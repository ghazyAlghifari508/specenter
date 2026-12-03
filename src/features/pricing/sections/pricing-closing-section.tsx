import { Link } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'
import { PublicContainer } from '@/components/layout/public/public-container'
import { getButtonClassName } from '@/components/ui/button'
import { PricingShapeWavesBackground } from '@/features/pricing/components/shape-waves-background'
import { saveSelectedPlanDraft } from '@/features/pricing/lib/plan-selection-handoff'
import type { BillingPeriod } from '@/features/pricing/pricing-content'
import { cn } from '@/lib/cn'

export interface PricingClosingSectionProps {
  billingPeriod: BillingPeriod
}

/**
 * Closing free-trial CTA: a centered composition on the theme surface with the
 * React Bits Shape Waves background behind it. The banner was removed in R23.
 */
export function PricingClosingSection({ billingPeriod }: PricingClosingSectionProps) {
  return (
    <section
      aria-labelledby="pricing-closing-heading"
      className="relative isolate overflow-hidden border-t border-border-subtle bg-background"
    >
      <PricingShapeWavesBackground />

      <PublicContainer className="relative z-10">
        <div className="flex flex-col items-center py-20 text-center md:py-28 lg:py-32">
          <h2
            id="pricing-closing-heading"
            className="max-w-[560px] text-[28px] font-normal leading-[1.2] tracking-[-0.02em] text-foreground md:text-[34px] lg:text-[40px]"
          >
            Plan your first project for free.
          </h2>
          <p className="mt-4 max-w-[520px] text-[15px] leading-[1.6] text-foreground-secondary md:text-[17px]">
            Turn your idea into a structured plan before you start coding.
          </p>

          <Link
            to="/register"
            onClick={() => saveSelectedPlanDraft('free', billingPeriod, 'pricing-closing')}
            className={cn(
              getButtonClassName({ variant: 'primary', size: 'md' }),
              'mt-8 justify-center',
            )}
          >
            <span>Get started for free</span>
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </PublicContainer>
    </section>
  )
}
