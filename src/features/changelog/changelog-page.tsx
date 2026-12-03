import { useEffect, useRef, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowUpRight, Loader2 } from 'lucide-react'
import { PublicContainer } from '@/components/layout/public/public-container'
import { getButtonClassName } from '@/components/ui/button'
import { ChangelogReleaseArtwork } from '@/features/changelog/components/release-artwork'
import {
  CHANGELOG_FILTERS,
  CHANGELOG_RELEASES,
  filterReleases,
  getReleaseCategoryLabel,
  type ReleaseEntry,
  type ReleaseFilter,
} from '@/features/changelog/release-content'
import { usePrefersReducedMotion } from '@/features/landing/lib/use-prefers-reduced-motion'
import { cn } from '@/lib/cn'

const STACK_TOP_BASE = 96
const STACK_STEP = 14
const STACK_END_GAP = 32

export type OlderReleasesLoader = (
  loadedCount: number,
  activeFilter: ReleaseFilter,
) => Promise<readonly ReleaseEntry[]>

const defaultOlderReleasesLoader: OlderReleasesLoader = async () => []

export interface ChangelogPageProps {
  initialReleases?: readonly ReleaseEntry[]
  loadOlderReleases?: OlderReleasesLoader
}

/**
 * Public Changelog Page (`06 · Changelog`, Desktop/Tablet/Mobile Light & Dark).
 * Supports category filters, filtered & global empty states, guide resolution, and clean older-update pagination.
 */
export function ChangelogPage({
  initialReleases = CHANGELOG_RELEASES,
  loadOlderReleases = defaultOlderReleasesLoader,
}: ChangelogPageProps) {
  const [releases, setReleases] = useState<readonly ReleaseEntry[]>(initialReleases)
  const [activeFilter, setActiveFilter] = useState<ReleaseFilter>('all')
  const [isLoadingMore, setIsLoadingMore] = useState(false)
  const [stacked, setStacked] = useState(false)
  const [stackEndPadding, setStackEndPadding] = useState(0)
  const stackRegionRef = useRef<HTMLDivElement | null>(null)
  const prefersReducedMotion = usePrefersReducedMotion()
  const [hasMoreUpdates, setHasMoreUpdates] = useState(initialReleases.length > 0)
  const isLoadingMoreRef = useRef(false)
  const isMountedRef = useRef(true)

  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
    }
  }, [])

  const visibleReleases = filterReleases(releases, activeFilter)

  /**
   * Stacking is enabled only when it cannot hide content: wide viewport, motion
   * allowed, and every entry short enough to read while stuck below the navbar.
   * Otherwise the timeline keeps its natural flow.
   */
  useEffect(() => {
    const region = stackRegionRef.current
    if (!region) {
      return
    }

    const evaluate = () => {
      const cards = Array.from(region.querySelectorAll<HTMLElement>('[data-release-card]'))
      if (prefersReducedMotion || cards.length < 2) {
        setStacked(false)
        setStackEndPadding(0)
        return
      }
      const wideEnough = window.matchMedia('(min-width: 1024px)').matches
      const heights = cards.map((card) => card.getBoundingClientRect().height)
      const tallest = Math.max(...heights)
      const canStack = wideEnough && tallest + STACK_TOP_BASE + STACK_END_GAP < window.innerHeight
      const lastTopOffset = (cards.length - 1) * STACK_STEP
      const lastCardHeight = heights.at(-1) ?? 0
      setStacked(canStack)
      setStackEndPadding(canStack ? lastTopOffset + lastCardHeight + STACK_END_GAP : 0)
    }

    evaluate()
    window.addEventListener('resize', evaluate)
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(evaluate) : null
    observer?.observe(region)
    return () => {
      window.removeEventListener('resize', evaluate)
      observer?.disconnect()
    }
  }, [prefersReducedMotion, visibleReleases.length, activeFilter])

  const handleSelectFilter = (nextFilter: ReleaseFilter) => {
    setActiveFilter(nextFilter)
  }

  const handleLoadOlder = async () => {
    if (isLoadingMoreRef.current || isLoadingMore || !hasMoreUpdates) {
      return
    }

    isLoadingMoreRef.current = true
    setIsLoadingMore(true)
    try {
      const older = await loadOlderReleases(releases.length, activeFilter)
      if (!isMountedRef.current) {
        return
      }
      if (older.length === 0) {
        setHasMoreUpdates(false)
        return
      }

      setReleases((prev) => {
        const existingIds = new Set(prev.map((item) => item.id))
        const fresh = older.filter((item) => !existingIds.has(item.id))
        if (fresh.length === 0) {
          setHasMoreUpdates(false)
          return prev
        }
        return [...prev, ...fresh]
      })
    } finally {
      isLoadingMoreRef.current = false
      if (isMountedRef.current) {
        setIsLoadingMore(false)
      }
    }
  }

  return (
    <div className="py-12 md:py-14 lg:py-16">
      <PublicContainer>
        {/* CL02 — Changelog Header & Filters */}
        <header className="flex flex-col gap-6 border-b border-border pb-8 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h1 className="text-[32px] font-normal leading-[1.15] tracking-[-0.03em] text-foreground md:text-[42px] lg:text-[48px]">
              Changelog
            </h1>
            <p className="mt-2.5 text-[16px] leading-[1.55] text-foreground-secondary md:text-[18px]">
              Product updates and improvements.
            </p>
          </div>

          <div
            role="group"
            aria-label="Filter updates by category"
            className="flex flex-wrap items-center gap-2"
          >
            {CHANGELOG_FILTERS.map((filter) => {
              const isSelected = activeFilter === filter.id
              return (
                <button
                  key={filter.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => handleSelectFilter(filter.id)}
                  className={cn(
                    'h-9 cursor-pointer rounded-[6px] border px-3.5 text-[13px] leading-none transition-colors duration-150',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]',
                    isSelected
                      ? 'border-border-strong bg-surface font-medium text-foreground'
                      : 'border-border bg-transparent text-foreground-secondary hover:bg-surface-subtle hover:text-foreground',
                  )}
                >
                  {filter.label}
                </button>
              )
            })}
          </div>
        </header>

        {/* Initial empty catalog state vs filtered empty state vs timeline */}
        {releases.length === 0 ? (
          <div
            data-testid="changelog-initial-empty"
            className="mx-auto my-12 max-w-[646px] rounded-[12px] border border-border bg-surface px-6 py-10 text-center"
          >
            <h2 className="text-[18px] font-medium text-foreground">No updates yet</h2>
            <p className="mt-1.5 text-[14px] text-foreground-secondary">
              Product updates will appear here as they are released.
            </p>
          </div>
        ) : visibleReleases.length === 0 ? (
          <div
            data-testid="changelog-filtered-empty"
            className="mx-auto my-12 max-w-[646px] rounded-[12px] border border-border bg-surface px-6 py-10 text-center"
          >
            <h2 className="text-[18px] font-medium text-foreground">No updates in this category</h2>
            <p className="mt-1.5 text-[14px] text-foreground-secondary">
              Browse all product updates.
            </p>
            <div className="mt-5">
              <button
                type="button"
                onClick={() => setActiveFilter('all')}
                className={getButtonClassName({ variant: 'secondary', size: 'sm' })}
              >
                View all
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* CL03 — Release Timeline */}
            <div
              ref={stackRegionRef}
              style={stacked ? { paddingBottom: stackEndPadding } : undefined}
              className={cn(stacked ? 'space-y-3' : 'divide-y divide-border')}
            >
              {visibleReleases.map((entry, entryIndex) => {
                const isFeature = entry.category === 'feature'
                return (
                  <article
                    key={entry.id}
                    data-release-card=""
                    data-testid={`release-entry-${entry.id}`}
                    style={
                      stacked
                        ? {
                            top: `${STACK_TOP_BASE + entryIndex * STACK_STEP}px`,
                            zIndex: entryIndex + 1,
                          }
                        : undefined
                    }
                    className={cn(
                      'grid grid-cols-1 gap-4 md:grid-cols-[156px_minmax(0,1fr)] md:gap-8 lg:grid-cols-[210px_minmax(0,1fr)] lg:gap-12',
                      stacked
                        ? 'changelog-stack-card rounded-[12px] border border-border bg-surface px-0 py-8'
                        : 'py-10 lg:py-12',
                    )}
                  >
                    {/* Date & illustrative version column */}
                    <div className="md:pt-1">
                      <p className="text-[14px] font-medium text-foreground">{entry.displayDate}</p>
                      {entry.version ? (
                        <p className="mt-1 text-[13px] text-foreground-muted">{entry.version}</p>
                      ) : null}
                    </div>

                    {/* Main release content column */}
                    <div className="min-w-0 max-w-[942px]">
                      <span
                        className={cn(
                          'inline-flex rounded-[4px] px-2.5 py-0.5 text-[12px] font-medium leading-[18px]',
                          isFeature
                            ? 'bg-accent-subtle text-accent-text'
                            : 'bg-surface-subtle text-foreground-secondary',
                        )}
                      >
                        {getReleaseCategoryLabel(entry.category)}
                      </span>

                      <h2 className="mt-3 text-[22px] font-normal leading-[1.3] tracking-[-0.02em] text-foreground md:text-[26px]">
                        {entry.title}
                      </h2>

                      {entry.description ? (
                        <p className="mt-2.5 text-[15px] leading-[1.6] text-foreground-secondary md:text-[16px]">
                          {entry.description}
                        </p>
                      ) : null}

                      {entry.artwork ? <ChangelogReleaseArtwork kind={entry.artwork} /> : null}

                      {entry.highlights && entry.highlights.length > 0 ? (
                        <ul className="mt-4 list-disc space-y-1.5 pl-5 text-[15px] leading-[1.55] text-foreground-secondary">
                          {entry.highlights.map((bullet) => (
                            <li key={bullet}>{bullet}</li>
                          ))}
                        </ul>
                      ) : null}

                      {entry.guideSlug ? (
                        <div className="mt-5">
                          <Link
                            to="/help/$slug"
                            params={{ slug: entry.guideSlug }}
                            className="inline-flex items-center gap-1.5 text-[14px] font-medium text-accent-text transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] dark:text-accent-text"
                          >
                            <span>Read the guide</span>
                            <ArrowUpRight className="size-4" aria-hidden="true" />
                          </Link>
                        </div>
                      ) : null}
                    </div>
                  </article>
                )
              })}
            </div>

            {/* CL07 — Older Updates */}
            <div className="border-t border-border pt-8 text-center">
              {hasMoreUpdates ? (
                <button
                  type="button"
                  onClick={() => void handleLoadOlder()}
                  disabled={isLoadingMore}
                  className={cn(
                    getButtonClassName({ variant: 'secondary', size: 'md' }),
                    'min-w-[165px]',
                  )}
                >
                  {isLoadingMore ? (
                    <>
                      <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                      <span>Loading older updates...</span>
                    </>
                  ) : (
                    <span>Load older updates</span>
                  )}
                </button>
              ) : (
                <p
                  data-testid="changelog-no-more-updates"
                  className="text-[13px] text-foreground-muted"
                >
                  All listed updates shown.
                </p>
              )}
            </div>
          </>
        )}
      </PublicContainer>
    </div>
  )
}
