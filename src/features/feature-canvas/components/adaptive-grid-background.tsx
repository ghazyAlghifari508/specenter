import { useId } from 'react'
import { cn } from '@/lib/cn'
import { computeAdaptiveGridMetrics, type CanvasGridViewport } from '../domain/adaptive-grid'

/**
 * One intentional SVG dot pattern per canvas (R38.42). The tile contains the
 * four fine-grid positions of a coarse cell: the surviving major dot at the
 * world origin and three minor dots that fade during the level transition.
 *
 * Pattern origin: a dot lands exactly on the viewport's world origin, so pan
 * and zoom stay locked to canvas content; the positive modulo keeps negative
 * viewport translations continuous.
 */
export function AdaptiveGridBackground({
  viewport,
  className,
}: {
  viewport: CanvasGridViewport | null | undefined
  className?: string
}) {
  const rawId = useId()
  const patternId = `canvas-grid-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`
  const metrics = computeAdaptiveGridMetrics(viewport)
  const tile = metrics.majorScreenSpacing
  const majorRadius = metrics.majorDotDiameter / 2
  const minorRadius = metrics.dotDiameter / 2
  const primary = tile / 4
  const secondary = (tile * 3) / 4

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      data-testid="adaptive-grid-background"
      data-grid-level={metrics.level}
      className={cn('canvas-adaptive-grid', className)}
    >
      <defs>
        <pattern
          id={patternId}
          x={metrics.offsetX}
          y={metrics.offsetY}
          width={tile}
          height={tile}
          patternUnits="userSpaceOnUse"
        >
          <circle cx={primary} cy={primary} r={majorRadius} fill="var(--feature-canvas-dot)" />
          <circle
            cx={secondary}
            cy={primary}
            r={minorRadius}
            fill="var(--feature-canvas-dot)"
            fillOpacity={metrics.minorOpacity}
          />
          <circle
            cx={primary}
            cy={secondary}
            r={minorRadius}
            fill="var(--feature-canvas-dot)"
            fillOpacity={metrics.minorOpacity}
          />
          <circle
            cx={secondary}
            cy={secondary}
            r={minorRadius}
            fill="var(--feature-canvas-dot)"
            fillOpacity={metrics.minorOpacity}
          />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${patternId})`} />
    </svg>
  )
}
