import { useEffect, useState, useSyncExternalStore } from 'react'
import { Pause, Play } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useInView } from '@/features/landing/lib/use-in-view'
import { usePrefersReducedMotion } from '@/features/landing/lib/use-prefers-reduced-motion'
import { cn } from '@/lib/cn'

/**
 * Motion configuration from the React Bits `RotatingText` slide effect
 * (https://reactbits.dev/text-animations/rotating-text), adapted so one
 * complete headline is one animation unit instead of one unit per character.
 *
 * The active headline and the next headline overlap while both travel upward:
 * the outgoing block exits above the mask while the incoming block enters from
 * below. The interval is longer than the 2000ms demo because these are full
 * sentences rather than single words.
 */
const ROTATION_INTERVAL_MS = 5700
const HEADLINE_TRANSITION_SECONDS = 0.52
const HEADLINE_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1]

const HEADLINE_ENTER = { y: '100%', opacity: 0 }
const HEADLINE_REST = { y: '0%', opacity: 1 }
const HEADLINE_EXIT = { y: '-120%', opacity: 0 }

function subscribeToDocumentVisibility(callback: () => void): () => void {
  if (typeof document === 'undefined') {
    return () => {}
  }

  document.addEventListener('visibilitychange', callback)
  return () => document.removeEventListener('visibilitychange', callback)
}

function getDocumentVisible(): boolean {
  return typeof document === 'undefined' || document.visibilityState !== 'hidden'
}

function getServerDocumentVisible(): boolean {
  return true
}

function useDocumentVisible(): boolean {
  return useSyncExternalStore(
    subscribeToDocumentVisibility,
    getDocumentVisible,
    getServerDocumentVisible,
  )
}

/**
 * Rotating headline using the React Bits `RotatingText` animation engine
 * (Motion for React + `AnimatePresence`) with whole-sentence units.
 *
 * The animated layer is `aria-hidden`; a static `sr-only` heading carries the
 * primary value proposition so screen readers never re-announce rotation.
 * Rotation pauses while the hero is offscreen or the document is hidden, and
 * an explicit pause control covers WCAG 2.2.2.
 */
export function RotatingHeadline({
  headlines,
  className,
  id,
}: {
  headlines: readonly string[]
  className?: string
  id?: string
}) {
  const prefersReducedMotion = usePrefersReducedMotion()
  const { ref, inView } = useInView<HTMLHeadingElement>({ threshold: 0.4, triggerOnce: false })
  const documentVisible = useDocumentVisible()
  const [activeIndex, setActiveIndex] = useState(0)
  const [isPaused, setIsPaused] = useState(false)

  const primaryHeadline = headlines[0] ?? ''
  const activeHeadline = headlines[activeIndex] ?? primaryHeadline
  const canRotate = headlines.length > 1

  useEffect(() => {
    if (prefersReducedMotion || !canRotate || !inView || !documentVisible || isPaused) {
      return
    }

    const timer = window.setTimeout(() => {
      setActiveIndex((current) => (current + 1) % headlines.length)
    }, ROTATION_INTERVAL_MS)

    return () => window.clearTimeout(timer)
  }, [
    activeIndex,
    canRotate,
    documentVisible,
    headlines.length,
    inView,
    isPaused,
    prefersReducedMotion,
  ])

  return (
    <>
      <h1 ref={ref} id={id} className={cn('mx-auto', className)}>
        {prefersReducedMotion ? (
          primaryHeadline
        ) : (
          <>
            <span className="sr-only">{primaryHeadline}</span>
            <span
              aria-hidden="true"
              data-testid="rotating-headline"
              className="relative grid w-full overflow-hidden"
            >
              {headlines.map((headline, index) => (
                <span
                  key={`sizing-${index}`}
                  className="invisible col-start-1 row-start-1 block py-[0.1em] select-none"
                >
                  {headline}
                </span>
              ))}
              <span className="col-start-1 row-start-1 block">
                <AnimatePresence initial={false} mode="sync">
                  <motion.span
                    key={activeIndex}
                    data-testid="rotating-headline-item"
                    className="absolute inset-0 block py-[0.1em]"
                    initial={HEADLINE_ENTER}
                    animate={HEADLINE_REST}
                    exit={HEADLINE_EXIT}
                    transition={{
                      type: 'tween',
                      duration: HEADLINE_TRANSITION_SECONDS,
                      ease: HEADLINE_EASE,
                    }}
                  >
                    {activeHeadline}
                  </motion.span>
                </AnimatePresence>
              </span>
            </span>
          </>
        )}
      </h1>
      {canRotate && !prefersReducedMotion ? (
        <button
          type="button"
          onClick={() => setIsPaused((current) => !current)}
          aria-label={isPaused ? 'Resume headline rotation' : 'Pause headline rotation'}
          className="mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded-full px-2 py-1 text-[12px] leading-4 text-foreground-muted transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          {isPaused ? (
            <Play className="size-3" aria-hidden="true" />
          ) : (
            <Pause className="size-3" aria-hidden="true" />
          )}
          <span>{isPaused ? 'Resume rotation' : 'Pause rotation'}</span>
        </button>
      ) : null}
    </>
  )
}
