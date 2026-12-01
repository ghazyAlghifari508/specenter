import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { PublicContainer } from '@/components/layout/public/public-container'
import { LANDING_ANCHOR_IDS } from '@/components/layout/public/public-navigation'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'
import { LANDING_FAQ_ITEMS } from '@/features/landing/data/landing-content'

const MOBILE_MEDIA_QUERY = '(max-width: 767px)'

/**
 * Landing FAQ section (`#faq`) reusing F02 `Accordion` (`@base-ui/react/accordion`).
 * Q1 ("What is Specenter?") starts expanded; supports multi-expand on tablet/desktop and single-expand on mobile.
 */
export function FaqSection() {
  const [isMobile, setIsMobile] = useState(false)
  const [openItems, setOpenItems] = useState<string[]>([LANDING_FAQ_ITEMS[0]!.id])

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
      id={LANDING_ANCHOR_IDS.faq}
      aria-labelledby="faq-section-heading"
      className="scroll-mt-20 border-t border-border-subtle bg-surface-subtle py-16 md:py-20 lg:py-24"
    >
      <PublicContainer>
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-[360px_1fr] lg:gap-16">
          <div className="lg:sticky lg:top-24 lg:self-start">
            <h2
              id="faq-section-heading"
              className="text-[28px] font-normal leading-[1.2] tracking-[-0.02em] text-foreground md:text-[34px] lg:text-[36px]"
            >
              Frequently asked questions
            </h2>
            <p className="mt-3 text-[15px] leading-[1.6] text-foreground-secondary">
              If something is not covered here, ask on the{' '}
              <Link
                to="/contact"
                className="underline decoration-border-strong underline-offset-4 transition-colors hover:text-foreground"
              >
                feedback link
              </Link>{' '}
              in the footer.
            </p>
          </div>

          <div>
            <Accordion
              multiple={!isMobile}
              value={openItems}
              onValueChange={handleValueChange}
              className="border-t border-border-subtle"
            >
              {LANDING_FAQ_ITEMS.map((item) => (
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
