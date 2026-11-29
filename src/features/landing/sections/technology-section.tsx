import { useState } from 'react'
import { PublicContainer } from '@/components/layout/public/public-container'
import { LANDING_ANCHOR_IDS } from '@/components/layout/public/public-navigation'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { TECH_STACK_CATEGORIES, type TechCategoryId } from '@/features/landing/data/landing-content'
import { usePrefersReducedMotion } from '@/features/landing/lib/use-prefers-reduced-motion'

const TECH_SEGMENT_OPTIONS: { value: TechCategoryId; label: string }[] = TECH_STACK_CATEGORIES.map(
  (category) => ({
    value: category.id,
    label: category.label,
  }),
)

/**
 * Technology Stack Showcase (`#tech-stack`) with category switching across Web, Mobile, and Backend targets.
 */
export function TechnologySection() {
  const prefersReducedMotion = usePrefersReducedMotion()
  const [selectedCategory, setSelectedCategory] = useState<TechCategoryId>('web')

  const activeCategory =
    TECH_STACK_CATEGORIES.find((cat) => cat.id === selectedCategory) ?? TECH_STACK_CATEGORIES[0]!

  return (
    <section
      id={LANDING_ANCHOR_IDS.techStack}
      aria-labelledby="tech-stack-heading"
      className="scroll-mt-20 bg-background py-16 md:py-20 lg:py-24"
    >
      <PublicContainer>
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-[640px]">
            <h2
              id="tech-stack-heading"
              className="text-[28px] font-normal leading-[1.2] tracking-[-0.02em] text-foreground md:text-[34px] lg:text-[38px]"
            >
              Plan with the stack you actually ship
            </h2>
            <p className="mt-3 text-[16px] leading-[1.6] text-foreground-secondary md:text-[17px]">
              Pick your own technologies during discovery, or let Specenter suggest a stack and
              adjust it afterwards.
            </p>
          </div>

          <div className="overflow-x-auto pb-1 lg:pb-0">
            <SegmentedControl
              ariaLabel="Technology stack category"
              options={TECH_SEGMENT_OPTIONS}
              value={selectedCategory}
              onValueChange={setSelectedCategory}
              size="md"
            />
          </div>
        </div>

        <div
          key={activeCategory.id}
          role="region"
          aria-label={activeCategory.label}
          className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:mt-10 lg:grid-cols-4"
        >
          {activeCategory.items.map((item, idx) => (
            <div
              key={`${activeCategory.id}-${item.name}`}
              style={{
                transitionDelay: prefersReducedMotion ? '0ms' : `${Math.min(idx * 45, 240)}ms`,
              }}
              className="flex items-center gap-3 rounded-[10px] border border-border bg-surface px-4 py-3 transition-opacity duration-200 motion-reduce:transition-none"
            >
              <span
                aria-hidden="true"
                className="inline-flex size-8 shrink-0 items-center justify-center rounded-[6px] border border-border-subtle bg-surface-subtle font-mono text-[13px] font-medium text-foreground"
              >
                {item.monogram}
              </span>
              <div className="min-w-0">
                <p className="truncate text-[14px] font-medium leading-[1.3] text-foreground">
                  {item.name}
                </p>
                <p className="truncate text-[12px] leading-[1.3] text-foreground-secondary">
                  {item.role}
                </p>
              </div>
            </div>
          ))}
        </div>

        <p className="mt-5 text-[12px] text-foreground-muted">
          Brand names shown are examples, not a compatibility guarantee.
        </p>
      </PublicContainer>
    </section>
  )
}
