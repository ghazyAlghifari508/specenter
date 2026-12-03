import { Link } from '@tanstack/react-router'
import { ArrowUpRight } from 'lucide-react'
import { FaqSectionLayout } from '@/components/ui/faq-section-layout'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'
import { PRICING_FAQ_ITEMS } from '@/features/pricing/pricing-content'

/**
 * Pricing FAQ section (`bg-background`) reusing F02 Accordion.
 * Single-open accordion: the first item ("What's included in the Free plan?")
 * is expanded initially and any open item can be collapsed again.
 */
export function PricingFaqSection() {
  return (
    <FaqSectionLayout
      labelledBy="pricing-faq-heading"
      className="border-t border-border-subtle py-14 md:py-16 lg:py-20"
      gridClassName="grid grid-cols-1 gap-10 lg:grid-cols-[380px_1fr] lg:gap-16"
      heading="Frequently asked questions"
      headingClassName="text-[28px] font-normal leading-[1.2] tracking-[-0.02em] text-foreground md:text-[32px]"
      description="Everything you need to know about plans, credits, and billing."
      action={
        <Link
          to="/contact"
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-foreground transition-colors hover:text-accent-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
        >
          <span>Contact support</span>
          <ArrowUpRight className="size-3.5 text-foreground-secondary" aria-hidden="true" />
        </Link>
      }
    >
      <Accordion
        defaultValue={[PRICING_FAQ_ITEMS[0]!.id]}
        className="border-t border-border-subtle"
      >
        {PRICING_FAQ_ITEMS.map((item) => (
          <AccordionItem key={item.id} value={item.id}>
            <AccordionTrigger>{item.question}</AccordionTrigger>
            <AccordionContent>{item.answer}</AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </FaqSectionLayout>
  )
}
