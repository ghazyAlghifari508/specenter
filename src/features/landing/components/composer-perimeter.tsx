import { useEffect, useRef, useState } from 'react'
import { usePrefersReducedMotion } from '@/features/landing/lib/use-prefers-reduced-motion'
import { cn } from '@/lib/cn'

const TRACE_LENGTH = 22
const PERIMETER_CYCLE_SECONDS = 8
const CORNER_RADIUS = 15

/**
 * Thin cyan trace travelling around the composer perimeter.
 *
 * Research: Magic UI `Border Beam` animates a gradient element along an
 * `offsetPath`; the same visual result is produced here with a single SVG
 * `rect` whose stroke dash offset is animated by CSS. That keeps the trace on
 * the real rounded border, costs no extra dependency, never repaints a large
 * gradient area and pauses cleanly.
 *
 * The overlay is `aria-hidden` and `pointer-events-none`, so it cannot intercept
 * typing, selection or the submit button.
 */
export function ComposerPerimeter({
  active = true,
  className,
}: {
  active?: boolean
  className?: string
}) {
  const prefersReducedMotion = usePrefersReducedMotion()
  const hostRef = useRef<HTMLSpanElement | null>(null)
  const [size, setSize] = useState<{ width: number; height: number } | null>(null)

  useEffect(() => {
    const node = hostRef.current
    if (!node || typeof ResizeObserver !== 'function') {
      return
    }

    const update = () => {
      const rect = node.getBoundingClientRect()
      if (rect.width > 0 && rect.height > 0) {
        setSize({ width: rect.width, height: rect.height })
      }
    }

    update()
    const observer = new ResizeObserver(update)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  const animated = active && !prefersReducedMotion

  return (
    <span
      ref={hostRef}
      aria-hidden="true"
      data-testid="composer-perimeter"
      className={cn('pointer-events-none absolute inset-0 z-10', className)}
    >
      {size ? (
        <svg
          width={size.width}
          height={size.height}
          viewBox={`0 0 ${size.width} ${size.height}`}
          fill="none"
          className="block"
        >
          <rect
            x="0.75"
            y="0.75"
            width={Math.max(size.width - 1.5, 0)}
            height={Math.max(size.height - 1.5, 0)}
            rx={CORNER_RADIUS}
            ry={CORNER_RADIUS}
            stroke="var(--accent)"
            strokeWidth="1.5"
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray={animated ? `${TRACE_LENGTH} ${100 - TRACE_LENGTH}` : undefined}
            strokeOpacity={animated ? 0.9 : 0.28}
            className={animated ? 'composer-perimeter-trace' : undefined}
            style={
              animated
                ? { animationDuration: `${PERIMETER_CYCLE_SECONDS}s` }
                : undefined
            }
          />
        </svg>
      ) : null}
    </span>
  )
}
