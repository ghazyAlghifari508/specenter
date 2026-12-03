import type { ReactNode } from 'react'
import { PublicContainer } from '@/components/layout/public/public-container'

interface FaqSectionLayoutProps {
  id?: string
  labelledBy: string
  className: string
  gridClassName: string
  heading: ReactNode
  headingClassName: string
  description: ReactNode
  action?: ReactNode
  children: ReactNode
}

/** Shared two-column FAQ presentation for the Landing, Pricing, and Help pages. */
export function FaqSectionLayout({
  id,
  labelledBy,
  className,
  gridClassName,
  heading,
  headingClassName,
  description,
  action,
  children,
}: FaqSectionLayoutProps) {
  return (
    <section id={id} aria-labelledby={labelledBy} className={className}>
      <PublicContainer>
        <div className={gridClassName}>
          <div className="lg:sticky lg:top-24 lg:self-start">
            <h2 id={labelledBy} className={headingClassName}>
              {heading}
            </h2>
            <div className="mt-3 text-[15px] leading-[1.6] text-foreground-secondary">
              {description}
            </div>
            {action ? <div className="mt-4">{action}</div> : null}
          </div>
          <div>{children}</div>
        </div>
      </PublicContainer>
    </section>
  )
}
