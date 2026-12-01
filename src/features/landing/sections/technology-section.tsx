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

/** Arch ("n") offsets: edges sit lowest, the middle is raised. */
function archOffset(index: number, total: number): number {
  if (total <= 1) {
    return 0
  }
  const progress = index / (total - 1)
  return Math.sin(progress * Math.PI) * 62
}

/**
 * Technology showcase as a curved arch of genuine logos with names.
 * Category switching animates opacity/position only; the section height is fixed.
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
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div className="max-w-[560px]">
            <h2
              id="tech-stack-heading"
              className="text-[28px] font-normal leading-[1.2] tracking-[-0.02em] text-foreground md:text-[34px] lg:text-[38px]"
            >
              Plan with the stack you actually ship
            </h2>
            <p className="mt-3 text-[16px] leading-[1.6] text-foreground-secondary md:text-[17px]">
              Name your own technologies during discovery, or start from a suggested stack and
              adjust it before the specifications are written.
            </p>
          </div>

          <div className="overflow-x-auto pb-1 md:pb-0">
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
          className="mt-12 flex min-h-[200px] items-start justify-center gap-1.5 overflow-visible sm:gap-5 md:mt-16 md:min-h-[240px]"
        >
          {activeCategory.items.map((item, index) => {
            const total = activeCategory.items.length
            const lift = archOffset(index, total)
            const tilt = (index / Math.max(total - 1, 1) - 0.5) * 7
            return (
              <div
                key={`${activeCategory.id}-${item.name}`}
                data-testid={`tech-arch-${activeCategory.id}-${index}`}
                style={{
                  animationDelay: prefersReducedMotion ? '0ms' : `${index * 55}ms`,
                  marginTop: `${lift * 0.55}px`,
                }}
                className="tech-arch-item group flex min-w-0 flex-1 flex-col items-center gap-2.5 sm:flex-none"
              >
                <span
                  style={{ transform: prefersReducedMotion ? undefined : `rotate(${tilt}deg)` }}
                  className="inline-flex size-10 items-center justify-center rounded-[10px] border border-border-subtle bg-surface text-foreground shadow-[0_1px_2px_rgba(23,23,23,0.04)] transition-[transform,box-shadow] duration-200 ease-out group-hover:-translate-y-1 group-hover:shadow-[0_6px_16px_rgba(23,23,23,0.08)] motion-reduce:transition-none md:size-12"
                >
                  <img
                    src={item.logoSrc}
                    alt=""
                    aria-hidden="true"
                    loading="lazy"
                    decoding="async"
                    className="size-[18px] object-contain md:size-5"
                  />
                </span>
                <span className="w-full truncate text-center text-[11px] leading-[1.3] text-foreground-secondary md:text-[12px]">
                  {item.name}
                </span>
              </div>
            )
          })}
        </div>

        <p className="mt-8 text-center text-[12px] leading-[1.5] text-foreground-muted">
          Technologies are examples of what a project can use. Specenter does not guarantee
          compatibility between them.
        </p>
      </PublicContainer>
    </section>
  )
}
