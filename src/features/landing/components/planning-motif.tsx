import { useInView } from '@/features/landing/lib/use-in-view'
import { usePrefersReducedMotion } from '@/features/landing/lib/use-prefers-reduced-motion'
import { cn } from '@/lib/cn'

/**
 * Specenter's decorative motif: modular planning blocks connected into one
 * structure (idea → document → features → tasks).
 *
 * Drawn as flat SVG geometry in semantic tokens, so it belongs to the product
 * language instead of being a generic orb or gradient. Purely decorative:
 * `aria-hidden` and `pointer-events-none`, and it only fades in once.
 */
export function PlanningMotif({
  className,
  orientation = 'right',
}: {
  className?: string
  orientation?: 'right' | 'left'
}) {
  const prefersReducedMotion = usePrefersReducedMotion()
  const { ref, inView } = useInView<HTMLDivElement>({ threshold: 0.2, triggerOnce: true })
  const revealed = inView || prefersReducedMotion

  const nodes = [
    { x: 58, y: 6, w: 68, h: 26, label: 'idea' },
    { x: 26, y: 62, w: 60, h: 24 },
    { x: 98, y: 62, w: 60, h: 24, accent: true },
    { x: 6, y: 118, w: 46, h: 20 },
    { x: 60, y: 118, w: 46, h: 20 },
    { x: 114, y: 118, w: 46, h: 20 },
  ] as const

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className={cn(
        'pointer-events-none absolute select-none text-foreground',
        orientation === 'left' && '-scale-x-100',
        className,
      )}
    >
      <svg
        viewBox="0 0 184 148"
        width="184"
        height="148"
        fill="none"
        className={cn(
          'transition-opacity duration-700 ease-out motion-reduce:transition-none',
          revealed ? 'opacity-100' : 'opacity-0',
        )}
      >
        <g stroke="var(--border-strong)" strokeWidth="1">
          <path d="M92 32 V47 M92 47 H56 V62 M92 47 H128 V62" />
          <path d="M56 86 V102 H29 V118 M56 86 V102 H83 V118 M128 86 V102 H137 V118" />
        </g>
        {nodes.map((node, index) => (
          <g
            key={`${node.x}-${node.y}`}
            className={cn(
              'transition-[opacity,transform] duration-500 ease-out motion-reduce:transition-none',
              revealed ? 'translate-y-0 opacity-100' : 'translate-y-1 opacity-0',
            )}
            style={{ transitionDelay: prefersReducedMotion ? '0ms' : `${index * 70}ms` }}
          >
            <rect
              x={node.x}
              y={node.y}
              width={node.w}
              height={node.h}
              rx="5"
              fill="var(--surface)"
              stroke={'accent' in node && node.accent ? 'var(--accent)' : 'var(--border-strong)'}
              strokeWidth="1"
            />
            <rect
              x={node.x + 8}
              y={node.y + node.h / 2 - 1}
              width={Math.max(node.w - 16 - (index === 0 ? 0 : 14), 8)}
              height="2"
              rx="1"
              fill={
                'accent' in node && node.accent ? 'var(--accent)' : 'var(--foreground-muted)'
              }
              opacity={index === 0 ? 0.5 : 0.32}
            />
          </g>
        ))}
      </svg>
    </div>
  )
}
