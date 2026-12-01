import { Link } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'
import { PublicContainer } from '@/components/layout/public/public-container'
import { getButtonClassName } from '@/components/ui/button'

/**
 * Shared Support Contact strip (`HC05 — Contact Support`, `14717`).
 * Links directly to established `/contact` destination (implemented in F07).
 */
export function ContactSupportBand() {
  return (
    <section
      aria-labelledby="help-contact-heading"
      className="border-t border-border bg-surface-subtle py-12 md:py-14"
    >
      <PublicContainer>
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2
              id="help-contact-heading"
              className="text-[22px] font-normal leading-[1.3] tracking-[-0.02em] text-foreground"
            >
              Need more help?
            </h2>
            <p className="mt-1 text-[15px] text-foreground-secondary">
              Get help with your project, account, or billing.
            </p>
          </div>

          <Link to="/contact" className={getButtonClassName({ variant: 'secondary', size: 'md' })}>
            <span>Contact support</span>
            <ArrowRight className="size-4 text-foreground-secondary" aria-hidden="true" />
          </Link>
        </div>
      </PublicContainer>
    </section>
  )
}
