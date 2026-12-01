import { useEffect, useState } from 'react'
import { useInView } from '@/features/landing/lib/use-in-view'
import { usePrefersReducedMotion } from '@/features/landing/lib/use-prefers-reduced-motion'
import { cn } from '@/lib/cn'

const ROTATION_INTERVAL_MS = 6200
const HEADLINE_TRANSITION_MS = 480

/**
 * Vertical masked headline rotation adapted from Magic UI `Word Rotate` /
 * React Bits `Rotating Text` behaviour, reimplemented with plain CSS transitions
 * so no animation runtime is added.
 *
 * The rotating layer is `aria-hidden`; a static `sr-only` heading carries the
 * primary value proposition so screen readers never re-announce the rotation.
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
  const { ref, inView } = useInView<HTMLDivElement>({ threshold: 0.4, triggerOnce: false })
  const [activeIndex, setActiveIndex] = useState(0)

  useEffect(() => {
    if (prefersReducedMotion || !inView || headlines.length < 2) {
      return
    }

    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return
      }
      setActiveIndex((prev) => (prev + 1) % headlines.length)
    }, ROTATION_INTERVAL_MS)

    return () => clearInterval(timer)
  }, [headlines.length, inView, prefersReducedMotion])

  const primaryHeadline = headlines[0] ?? ''

  return (
    <h1 id={id} className={cn('mx-auto', className)}>
      <span className="sr-only">{primaryHeadline}</span>
      <span
        ref={ref}
        aria-hidden="true"
        data-testid="rotating-headline"
        className="relative grid overflow-hidden"
        style={{ transitionDuration: `${HEADLINE_TRANSITION_MS}ms` }}
      >
        {headlines.map((headline, index) => {
          const delta = (index - activeIndex + headlines.length) % headlines.length
          const isActive = delta === 0
          const isEntering = delta === 1
          return (
            <span
              key={headline}
              className={cn(
                'col-start-1 row-start-1 block transition-[opacity,transform] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
                isActive
                  ? 'translate-y-0 opacity-100'
                  : isEntering
                    ? 'translate-y-[0.55em] opacity-0'
                    : '-translate-y-[0.55em] opacity-0',
              )}
              style={{ transitionDuration: `${HEADLINE_TRANSITION_MS}ms` }}
            >
              {headline}
            </span>
          )
        })}
      </span>
    </h1>
  )
}
