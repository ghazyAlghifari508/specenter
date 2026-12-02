import { useRef, type CSSProperties } from 'react'
import {
  motion,
  useMotionValue,
  useScroll,
  useSpring,
  useTransform,
  type MotionValue,
} from 'motion/react'
import { PublicContainer } from '@/components/layout/public/public-container'
import { LANDING_ANCHOR_IDS } from '@/components/layout/public/public-navigation'
import {
  TECHNOLOGY_SCATTER_ITEMS,
  TECHNOLOGY_SCATTER_ITEMS_COMPACT,
  type TechnologyScatterItem,
} from '@/features/landing/data/technology-scatter'
import { usePrefersReducedMotion } from '@/features/landing/lib/use-prefers-reduced-motion'
import { cn } from '@/lib/cn'

/**
 * Critically damped, so the scatter settles shortly after the user stops
 * scrolling: no bounce, no repeated oscillation, no rubber banding.
 */
const SCATTER_SPRING = { stiffness: 100, damping: 20, mass: 1 } as const

/**
 * Brand marks are single-path masks, so one local SVG renders in its official
 * brand colour, with a light variant for marks that are black by definition.
 */
type TechnologyMarkStyle = CSSProperties & {
  '--tech-brand': string
  '--tech-brand-dark': string
  '--tech-mark': string
}

interface TechnologyScatterTileProps {
  item: TechnologyScatterItem
  progress: MotionValue<number>
  /** Which composition this tile belongs to at the current breakpoint. */
  placement: string
}

function TechnologyScatterTile({ item, progress, placement }: TechnologyScatterTileProps) {
  const x = useTransform(progress, [0, 1], [0, item.scatterX * item.depth])
  const y = useTransform(progress, [0, 1], [0, item.scatterY * item.depth])
  const rotate = useTransform(progress, [0, 1], [0, item.scatterRotation])

  return (
    <div
      className={cn('absolute', placement)}
      style={{
        left: `${item.x}%`,
        top: `${item.y}%`,
        width: item.size,
        height: item.size,
        // Static positioning transform: centring plus the curated initial
        // rotation. Motion only ever writes on the surface below, so the two
        // never overwrite each other.
        transform: `translate(-50%, -50%) rotate(${item.rotation}deg)`,
      }}
    >
      <motion.div
        className="flex h-full w-full items-center justify-center rounded-[12px] border border-border-subtle bg-surface shadow-[0_1px_2px_rgba(23,23,23,0.05)] dark:border-border dark:shadow-[0_1px_2px_rgba(0,0,0,0.45)]"
        style={{ x, y, rotate }}
      >
        <span
          role="img"
          aria-label={item.name}
          data-testid={`tech-scatter-${item.id}`}
          className="tech-scatter-mark h-[52%] w-[52%]"
          style={
            {
              '--tech-brand': item.brandColor,
              '--tech-brand-dark': item.brandColorDark ?? item.brandColor,
              '--tech-mark': `url("${item.logoSrc}")`,
            } as TechnologyMarkStyle
          }
        />
      </motion.div>
    </div>
  )
}

/**
 * Technology ecosystem: a deterministic asymmetric scatter of genuine brand
 * marks around the centred copy. Scrolling the section gently pushes every tile
 * outward along its own vector, with parallax between the size layers and a
 * restrained spring smoothing the movement. The heading never moves.
 */
export function TechnologySection() {
  const sectionRef = useRef<HTMLElement | null>(null)
  const reducedMotion = usePrefersReducedMotion()
  // Progress runs from the section entering the viewport to it reaching the
  // middle of the viewport, so the drift happens while the artwork is read.
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start end', 'end center'],
  })
  const smoothedProgress = useSpring(scrollYProgress, SCATTER_SPRING)
  const stillProgress = useMotionValue(0)

  // Reduced motion keeps the complete curated artwork and drops every
  // displacement and animated rotation.
  const progress = reducedMotion ? stillProgress : smoothedProgress

  return (
    <section
      ref={sectionRef}
      id={LANDING_ANCHOR_IDS.techStack}
      aria-labelledby="tech-stack-heading"
      className="scroll-mt-20 bg-background py-16 md:py-20 lg:py-24"
    >
      <PublicContainer>
        <div className="relative mx-auto flex min-h-[560px] w-full max-w-[1160px] items-center justify-center md:min-h-[600px]">
          <div>
            {TECHNOLOGY_SCATTER_ITEMS.map((item) => (
              <TechnologyScatterTile
                key={item.id}
                item={item}
                progress={progress}
                placement="hidden md:block"
              />
            ))}
            {TECHNOLOGY_SCATTER_ITEMS_COMPACT.map((item) => (
              <TechnologyScatterTile
                key={item.id}
                item={item}
                progress={progress}
                placement="md:hidden"
              />
            ))}
          </div>

          <div className="relative z-10 w-full max-w-[min(520px,58%)] text-center">
            <h2
              id="tech-stack-heading"
              className="text-[28px] font-normal leading-[1.2] tracking-[-0.02em] text-foreground md:text-[34px] lg:text-[38px]"
            >
              Plan with your preferred stack.
            </h2>
            <p className="mt-3 text-[16px] leading-[1.6] text-foreground-secondary md:text-[17px]">
              Choose your own technologies or start with a suggested stack.
            </p>
          </div>
        </div>

        <p className="mt-10 text-center text-[12px] leading-[1.5] text-foreground-muted">
          Technologies are examples of what a project can use. Specenter does not guarantee
          compatibility between them.
        </p>
      </PublicContainer>
    </section>
  )
}
