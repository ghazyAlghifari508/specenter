import { useCallback, useEffect, useState } from 'react'
import { Check, Pause, Play, RotateCcw } from 'lucide-react'
import { PublicContainer } from '@/components/layout/public/public-container'
import {
  DEMO_CHAPTERS,
  DEMO_INITIAL_SECOND,
  DEMO_TOTAL_SECONDS,
} from '@/features/landing/data/landing-content'
import { useInView } from '@/features/landing/lib/use-in-view'
import { usePrefersReducedMotion } from '@/features/landing/lib/use-prefers-reduced-motion'
import { cn } from '@/lib/cn'

function formatTimecode(totalSeconds: number): string {
  const clamped = Math.max(0, Math.min(DEMO_TOTAL_SECONDS, Math.floor(totalSeconds)))
  const minutes = Math.floor(clamped / 60)
  const seconds = clamped % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

function getActiveChapterIndex(second: number): number {
  let active = 0
  for (let i = 0; i < DEMO_CHAPTERS.length; i += 1) {
    if (second >= DEMO_CHAPTERS[i]!.startSecond) {
      active = i
    }
  }
  return active
}

/**
 * Interactive Product Demo stage matching FigCraft persistent dark bezel (`#1D1D1D`)
 * with theme-aware inner workspace preview and synchronized chapter/timeline playback.
 */
export function ProductDemoSection() {
  const prefersReducedMotion = usePrefersReducedMotion()
  const { ref: stageRef, inView } = useInView<HTMLDivElement>({
    threshold: 0.25,
    triggerOnce: false,
    fallbackInView: false,
  })

  const [currentSecond, setCurrentSecond] = useState<number>(DEMO_INITIAL_SECOND)
  const [userPaused, setUserPaused] = useState<boolean>(false)
  const [isDocumentHidden, setIsDocumentHidden] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.visibilityState === 'hidden' : false,
  )

  useEffect(() => {
    if (typeof document === 'undefined') {
      return
    }
    const onVisibilityChange = () => {
      setIsDocumentHidden(document.visibilityState === 'hidden')
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => document.removeEventListener('visibilitychange', onVisibilityChange)
  }, [])

  const isPlaying =
    inView &&
    !userPaused &&
    !prefersReducedMotion &&
    !isDocumentHidden &&
    currentSecond < DEMO_TOTAL_SECONDS

  useEffect(() => {
    if (!isPlaying) {
      return
    }

    const intervalId = setInterval(() => {
      setCurrentSecond((prev) => {
        if (prev >= DEMO_TOTAL_SECONDS) {
          return DEMO_TOTAL_SECONDS
        }
        return prev + 1
      })
    }, 1000)

    return () => clearInterval(intervalId)
  }, [isPlaying])

  const handleTogglePlayPause = useCallback(() => {
    if (isPlaying) {
      setUserPaused(true)
      return
    }

    setUserPaused(false)
    if (currentSecond >= DEMO_TOTAL_SECONDS) {
      setCurrentSecond(0)
    }
  }, [isPlaying, currentSecond])

  const handleReplay = useCallback(() => {
    setUserPaused(false)
    setCurrentSecond(0)
  }, [])

  const handleSelectChapter = useCallback((startSecond: number) => {
    setCurrentSecond(startSecond)
  }, [])

  const activeChapterIndex = getActiveChapterIndex(currentSecond)
  const activeChapter = DEMO_CHAPTERS[activeChapterIndex] ?? DEMO_CHAPTERS[1]!
  const progressPercent = (currentSecond / DEMO_TOTAL_SECONDS) * 100

  return (
    <section
      aria-label="Interactive product walkthrough"
      className="bg-background pb-14 md:pb-16 lg:pb-24"
    >
      <PublicContainer>
        <div
          ref={stageRef}
          data-testid="product-demo-stage"
          className="rounded-[16px] border border-[var(--dark-surface-3)] bg-[var(--dark-surface)] p-4 shadow-[var(--shadow-video-stage)] sm:p-6 md:p-8 lg:p-10"
        >
          {/* Inner workspace preview adapts between Light and Dark theme */}
          <div className="overflow-hidden rounded-[12px] border border-border bg-surface text-foreground">
            {/* Top window bar */}
            <div className="flex items-center justify-between gap-3 border-b border-border-subtle px-4 py-3 sm:px-5">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="size-2.5 shrink-0 rounded-full bg-accent" aria-hidden="true" />
                <span className="truncate text-[13px] font-medium text-foreground">
                  Habit tracker — Feature plan
                </span>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-border-subtle bg-surface-subtle px-2.5 py-0.5 text-[11px] font-medium text-foreground-secondary">
                <Check className="size-3 text-success" aria-hidden="true" />
                {activeChapter.statusLabel}
              </span>
            </div>

            {/* 3-pane desktop layout matching FigCraft 11969 */}
            <div className="grid grid-cols-1 divide-y divide-border-subtle md:grid-cols-[200px_1fr] md:divide-x md:divide-y-0 lg:grid-cols-[210px_1fr_260px]">
              {/* Left features tree */}
              <div className="bg-sidebar p-4">
                <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-foreground-muted">
                  Features
                </p>
                <div className="mt-3 space-y-1">
                  <div className="rounded-[6px] px-2 py-1 text-[13px] font-medium text-foreground">
                    Habit tracker
                  </div>
                  <ul className="space-y-1 pl-2">
                    {[
                      'Habit log',
                      'Daily check-in',
                      'Streak counter',
                      'Weekly insights',
                      'Reminders',
                    ].map((item, idx) => {
                      const revealed = activeChapter.activeSidebarItems.includes(item)
                      const isPrimary = idx === 0
                      return (
                        <li
                          key={item}
                          style={{
                            transitionDelay: prefersReducedMotion ? '0ms' : `${idx * 120}ms`,
                          }}
                          className={cn(
                            'rounded-[6px] px-2.5 py-1 text-[12px] transition-all duration-150 motion-reduce:transition-none',
                            isPrimary
                              ? 'bg-accent-subtle font-medium text-accent-text'
                              : revealed
                                ? 'text-foreground-secondary'
                                : 'text-foreground-muted opacity-55',
                          )}
                        >
                          {item}
                        </li>
                      )
                    })}
                  </ul>
                </div>
              </div>

              {/* Center graph canvas */}
              <div className="relative flex min-h-[240px] flex-col justify-between bg-[var(--canvas-background)] p-5 sm:p-6">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 py-1 font-mono text-[11px] text-foreground-secondary">
                    <span
                      className={cn(
                        'size-1.5 rounded-full bg-accent',
                        isPlaying && !prefersReducedMotion ? 'animate-pulse' : '',
                      )}
                      aria-hidden="true"
                    />
                    {activeChapterIndex === 0 ? 'Generating…' : activeChapter.label}
                  </span>
                </div>

                <div className="my-5 flex flex-col items-center gap-5">
                  {/* Root node */}
                  <div className="rounded-[8px] border border-border-strong bg-surface px-4 py-2 text-[13px] font-medium text-foreground">
                    Habit tracker
                  </div>

                  {/* Connector lines */}
                  <div className="relative h-5 w-full max-w-[360px]" aria-hidden="true">
                    <svg
                      viewBox="0 0 360 20"
                      className="h-full w-full overflow-visible stroke-[var(--canvas-edge)]"
                      fill="none"
                    >
                      <path d="M180 0 V10 M48 10 H312 M48 10 V20 M180 10 V20 M312 10 V20" />
                    </svg>
                  </div>

                  {/* Feature nodes */}
                  <div className="grid w-full max-w-[400px] grid-cols-3 gap-2.5">
                    {activeChapter.canvasNodes.map((node, idx) => (
                      <div
                        key={node.id}
                        style={{
                          transitionDelay: prefersReducedMotion ? '0ms' : `${idx * 120}ms`,
                        }}
                        className={cn(
                          'rounded-[8px] border px-2.5 py-2 text-center text-[12px] font-medium transition-all duration-150 motion-reduce:transition-none',
                          node.highlighted
                            ? 'border-[var(--accent)] bg-surface text-foreground shadow-[0_0_0_2px_var(--accent-glow)]'
                            : 'border-border bg-surface text-foreground-secondary',
                        )}
                      >
                        {node.label}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] text-foreground-muted">
                  <span>3 modules mapped</span>
                  <span className="font-mono">{activeChapter.statusLabel}</span>
                </div>
              </div>

              {/* Right inspector */}
              <div className="bg-surface p-4 md:col-span-2 lg:col-span-1">
                <div className="border-b border-border-subtle pb-3">
                  <p className="text-[14px] font-medium text-foreground">
                    {activeChapter.inspectorTitle}
                  </p>
                  <p className="mt-1 text-[11px] font-medium uppercase tracking-[0.05em] text-foreground-muted">
                    Goal
                  </p>
                  <p className="mt-0.5 text-[13px] text-foreground-secondary">
                    {activeChapter.inspectorGoal}
                  </p>
                </div>

                <div className="pt-3">
                  <p className="text-[11px] font-medium uppercase tracking-[0.05em] text-foreground-muted">
                    Acceptance criteria
                  </p>
                  <div className="mt-2 space-y-2">
                    {activeChapter.criteria.map((line) => (
                      <div
                        key={line}
                        className="rounded-[6px] border border-border-subtle bg-surface-subtle px-2.5 py-2 text-[12px] leading-[1.45] text-foreground-secondary"
                      >
                        {line}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Synchronized playback controls */}
          <div className="mt-4 flex flex-col gap-3 sm:mt-5 sm:flex-row sm:items-center sm:gap-4">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleTogglePlayPause}
                aria-label={isPlaying ? 'Pause demo' : 'Play demo'}
                aria-pressed={isPlaying}
                className="inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--dark-surface-3)] bg-[var(--dark-surface-2)] text-white transition-colors hover:bg-[var(--dark-surface-3)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                {isPlaying ? (
                  <Pause className="size-4" aria-hidden="true" />
                ) : (
                  <Play className="size-4 translate-x-[1px]" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                onClick={handleReplay}
                aria-label="Replay demo"
                className="inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-transparent text-[#B9B9B9] transition-colors hover:bg-[var(--dark-surface-2)] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                <RotateCcw className="size-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex min-w-0 flex-1 items-center gap-3">
              <span
                data-testid="demo-current-time"
                className="font-mono text-[12px] tabular-nums text-[#B9B9B9]"
              >
                {formatTimecode(currentSecond)}
              </span>

              {/* Chapter progress bar */}
              <div className="relative min-w-0 flex-1 py-2">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--dark-surface-3)]">
                  <div
                    className="h-full rounded-full bg-accent transition-[width] duration-200 motion-reduce:transition-none"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
                <div className="mt-1.5 flex items-center gap-1 overflow-x-auto pb-0.5">
                  {DEMO_CHAPTERS.map((chapter, idx) => {
                    const isCurrent = idx === activeChapterIndex
                    return (
                      <button
                        key={chapter.id}
                        type="button"
                        onClick={() => handleSelectChapter(chapter.startSecond)}
                        aria-current={isCurrent ? 'step' : undefined}
                        className={cn(
                          'shrink-0 cursor-pointer whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent)]',
                          isCurrent
                            ? 'font-medium text-white'
                            : 'text-[#8A8A8A] hover:text-[#D4D4D4]',
                        )}
                      >
                        {chapter.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              <span className="font-mono text-[12px] tabular-nums text-[#B9B9B9]">
                {formatTimecode(DEMO_TOTAL_SECONDS)}
              </span>
            </div>

            <div className="hidden sm:block">
              <span className="inline-flex rounded-[6px] border border-[var(--dark-surface-3)] bg-[var(--dark-surface-2)] px-2.5 py-1 text-[12px] font-medium text-white">
                {activeChapter.label}
              </span>
            </div>
          </div>
        </div>
      </PublicContainer>
    </section>
  )
}
