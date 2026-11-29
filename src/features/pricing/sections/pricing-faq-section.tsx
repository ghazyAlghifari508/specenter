import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowUpRight } from 'lucide-react'
import { PublicContainer } from '@/components/layout/public/public-container'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'
import { PRICING_FAQ_ITEMS } from '@/features/pricing/pricing-content'

const MOBILE_MEDIA_QUERY = '(max-width: 767px)'

/**
 * Pricing FAQ section (`bg-background`) reusing F02 Accordion.
 * First item ("How does AI usage work?") is expanded initially per `public.figcraft`.
 */
export function PricingFaqSection() {
  const [isMobile, setIsMobile] = useState(false)
  const [openItems, setOpenItems] = useState<string[]>([PRICING_FAQ_ITEMS[0]!.id])

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return
    }

    const mq = window.matchMedia(MOBILE_MEDIA_QUERY)
    const syncViewport = (matches: boolean) => {
      setIsMobile(matches)
      if (matches) {
        setOpenItems((prev) => (prev.length > 1 ? [prev[prev.length - 1]!] : prev))
      }
    }

    syncViewport(mq.matches)
    const handleChange = (event: MediaQueryListEvent) => syncViewport(event.matches)

    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', handleChange)
      return () => mq.removeEventListener('change', handleChange)
    }

    mq.addListener(handleChange)
    return () => mq.removeListener(handleChange)
  }, [])

  const handleValueChange = (nextValue: unknown[]) => {
    const stringValues = nextValue.filter((entry): entry is string => typeof entry === 'string')
    if (isMobile && stringValues.length > 1) {
      setOpenItems([stringValues[stringValues.length - 1]!])
      return
    }
    setOpenItems(stringValues)
  }

  return (
    <section
      aria-labelledby="pricing-faq-heading"
      className="border-t border-border-subtle bg-background py-14 md:py-16 lg:py-20"
    >
      <PublicContainer>
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-[380px_1fr] lg:gap-16">
          <div className="lg:sticky lg:top-24 lg:self-start">
            <h2
              id="pricing-faq-heading"
              className="text-[28px] font-normal leading-[1.2] tracking-[-0.02em] text-foreground md:text-[32px]"
            >
              Frequently asked questions
            </h2>
            <p className="mt-3 text-[15px] leading-[1.6] text-foreground-secondary">
              Answers about plans, monthly AI usage, and optional extra usage.
            </p>
            <div className="mt-4">
              <Link
                to="/contact"
                className="inline-flex items-center gap-1.5 text-[13px] font-medium text-foreground transition-colors hover:text-accent-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                <span>Contact support</span>
                <ArrowUpRight className="size-3.5 text-foreground-secondary" aria-hidden="true" />
              </Link>
            </div>
          </div>

          <div>
            <Accordion
              multiple={!isMobile}
              value={openItems}
              onValueChange={handleValueChange}
              className="border-t border-border-subtle"
            >
              {PRICING_FAQ_ITEMS.map((item) => (
                <AccordionItem key={item.id} value={item.id}>
                  <AccordionTrigger>{item.question}</AccordionTrigger>
                  <AccordionContent>{item.answer}</AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </div>
        </div>
      </PublicContainer>
    </section>
  )
}
