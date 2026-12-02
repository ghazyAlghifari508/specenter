import { motion } from 'motion/react'
import { createRef, useEffect, useRef, useState, type RefObject } from 'react'
import { PublicContainer } from '@/components/layout/public/public-container'
import { BrandMark } from '@/components/shared/brand-mark'
import { CODING_AGENTS, type AgentHandoffItem } from '@/features/landing/data/landing-content'
import { useInView } from '@/features/landing/lib/use-in-view'
import { useMediaQuery } from '@/features/landing/lib/use-media-query'
import { usePrefersReducedMotion } from '@/features/landing/lib/use-prefers-reduced-motion'
import { cn } from '@/lib/cn'

/** Desktop topology: three destinations left, the hub in the middle, three right. */
const DESKTOP_QUERY = '(min-width: 768px)'

/** Length of the travelling accent light, in artwork pixels. */
const LIGHT_LENGTH = 34
/**
 * Constant speed shared by all six cables, so every beam leaves the hub at the
 * same moment and travels at the same rate. There is no per-cable stagger.
 */
const TRAVEL_SPEED = 450
/** Extra travel so the light enters and leaves the cable completely. */
const LIGHT_OVERRUN = 8
/** Shared start offset; the beams are never staggered against each other. */
const BEAM_DELAY = 0.2
/** Rest between two passes; every cable restarts together after it. */
const LOOP_PAUSE = 0.5

/**
 * Handoff topology: three cables leave the middle of each hub side and reach
 * their coding agent directly, one cubic Bézier per cable.
 */
const ECOSYSTEM_AGENTS = [
  { id: 'claude-code', placement: 'md:col-start-1 md:row-start-1 md:justify-self-start' },
  { id: 'google-antigravity', placement: 'md:col-start-3 md:row-start-1 md:justify-self-end' },
  { id: 'codex', placement: 'md:col-start-1 md:row-start-2 md:justify-self-start' },
  { id: 'opencode', placement: 'md:col-start-3 md:row-start-2 md:justify-self-end' },
  { id: 'cursor', placement: 'md:col-start-1 md:row-start-3 md:justify-self-start' },
  { id: 'github-copilot', placement: 'md:col-start-3 md:row-start-3 md:justify-self-end' },
] as const

type EcosystemAgentId = (typeof ECOSYSTEM_AGENTS)[number]['id']

const AGENT_DETAILS = new Map<string, AgentHandoffItem>(
  CODING_AGENTS.map((agent) => [agent.id, agent]),
)

function agentDetails(id: EcosystemAgentId): AgentHandoffItem {
  const details = AGENT_DETAILS.get(id)
  if (!details) {
    throw new Error(`No local brand mark registered for coding agent "${id}".`)
  }
  return details
}

type NodeRefs = Record<EcosystemAgentId, RefObject<HTMLDivElement | null>>

function createNodeRefs(): NodeRefs {
  return Object.fromEntries(
    ECOSYSTEM_AGENTS.map((agent) => [agent.id, createRef<HTMLDivElement>()]),
  ) as NodeRefs
}

interface Point {
  readonly x: number
  readonly y: number
}

interface MeasuredCard {
  readonly id: EcosystemAgentId
  readonly left: number
  readonly right: number
  readonly centerX: number
  readonly centerY: number
}

interface CableRoute {
  readonly id: EcosystemAgentId
  readonly d: string
  readonly dashArray: string
  readonly dashStart: number
  readonly dashEnd: number
  readonly duration: number
}

interface HubBounds {
  readonly left: number
  readonly right: number
  readonly centerY: number
}

interface Cubic {
  readonly p0: Point
  readonly c1: Point
  readonly c2: Point
  readonly p1: Point
}

/** Walks a cubic so dash timing matches the length actually drawn. */
function cubicLength({ p0, c1, c2, p1 }: Cubic, samples = 24): number {
  let length = 0
  let previousX = p0.x
  let previousY = p0.y

  for (let index = 1; index <= samples; index += 1) {
    const t = index / samples
    const inverse = 1 - t
    const a = inverse * inverse * inverse
    const b = 3 * inverse * inverse * t
    const c = 3 * inverse * t * t
    const d = t * t * t
    const x = a * p0.x + b * c1.x + c * c2.x + d * p1.x
    const y = a * p0.y + b * c1.y + c * c2.y + d * p1.y

    length += Math.hypot(x - previousX, y - previousY)
    previousX = x
    previousY = y
  }

  return length
}

/**
 * One cable per destination: it leaves the hub edge flat and lands on the
 * destination edge flat, spreading the whole horizontal span into one cubic
 * S-curve. A card directly behind the hub (same y) stays a straight line.
 */
function cableCurve(origin: Point, end: Point): Cubic {
  const midX = origin.x + (end.x - origin.x) / 2

  return {
    p0: origin,
    c1: { x: midX, y: origin.y },
    c2: { x: midX, y: end.y },
    p1: end,
  }
}

function cubicCommand({ c1, c2, p1 }: Cubic): string {
  return `C ${c1.x},${c1.y} ${c2.x},${c2.y} ${p1.x},${p1.y}`
}

/** Builds the six direct cables that leave the middle of each hub side. */
function buildRoutes(
  cards: readonly MeasuredCard[],
  hub: HubBounds,
  isDesktop: boolean,
): CableRoute[] {
  const hubCenterX = (hub.left + hub.right) / 2

  return cards.map((card) => {
    const isLeft = card.centerX < hubCenterX
    const origin = { x: isLeft ? hub.left : hub.right, y: hub.centerY }
    // Desktop lands on the card edge facing the hub; compact keeps the cable
    // outside the deck, so it lands on the card's outer edge instead.
    const end = isDesktop
      ? { x: isLeft ? card.right : card.left, y: card.centerY }
      : { x: isLeft ? card.left : card.right, y: card.centerY }
    const curve = cableCurve(origin, end)
    const length = cubicLength(curve)

    return {
      id: card.id,
      d: `M ${origin.x},${origin.y} ${cubicCommand(curve)}`,
      dashArray: `${LIGHT_LENGTH} ${length + LIGHT_LENGTH}`,
      dashStart: LIGHT_LENGTH + LIGHT_OVERRUN,
      dashEnd: -(length + LIGHT_LENGTH + LIGHT_OVERRUN),
      duration: (length + 2 * LIGHT_LENGTH + 2 * LIGHT_OVERRUN) / TRAVEL_SPEED,
    }
  })
}

/**
 * Coding-agent ecosystem: the Specenter mark sits at the hub, three cables
 * leave each side of it and reach the six agents along smooth cubic S-curves.
 * The nodes never move; only one synchronised accent light runs the cables.
 */
export function AgentHandoffSection() {
  const reducedMotion = usePrefersReducedMotion()
  const isDesktop = useMediaQuery(DESKTOP_QUERY)
  const { ref: artworkRef, inView } = useInView<HTMLDivElement>({ threshold: 0.25 })
  const hubRef = useRef<HTMLDivElement | null>(null)
  const [nodeRefs] = useState(createNodeRefs)
  const [stage, setStage] = useState<{ width: number; height: number; routes: CableRoute[] }>({
    width: 0,
    height: 0,
    routes: [],
  })

  const beamsActive = inView && !reducedMotion
  const cycleDuration = stage.routes.reduce(
    (longest, route) => Math.max(longest, route.duration),
    0,
  )

  useEffect(() => {
    const container = artworkRef.current
    const hub = hubRef.current
    if (!container || !hub) {
      return
    }

    const measure = () => {
      const bounds = container.getBoundingClientRect()
      if (bounds.width === 0 || bounds.height === 0) {
        return
      }

      const cards: MeasuredCard[] = ECOSYSTEM_AGENTS.flatMap((agent): MeasuredCard[] => {
        const node = nodeRefs[agent.id].current
        if (!node) {
          return []
        }
        const rect = node.getBoundingClientRect()
        return [
          {
            id: agent.id,
            left: rect.left - bounds.left,
            right: rect.right - bounds.left,
            centerX: rect.left - bounds.left + rect.width / 2,
            centerY: rect.top - bounds.top + rect.height / 2,
          },
        ]
      })
      if (cards.length !== ECOSYSTEM_AGENTS.length) {
        return
      }

      const hubBounds = hub.getBoundingClientRect()
      const routes = buildRoutes(
        cards,
        {
          left: hubBounds.left - bounds.left,
          right: hubBounds.right - bounds.left,
          centerY: hubBounds.top - bounds.top + hubBounds.height / 2,
        },
        isDesktop,
      )
      setStage({ width: bounds.width, height: bounds.height, routes })
    }

    measure()
    if (typeof ResizeObserver !== 'function') {
      return
    }
    const observer = new ResizeObserver(() => measure())
    observer.observe(container)
    return () => observer.disconnect()
  }, [artworkRef, isDesktop, nodeRefs])

  return (
    <section
      aria-labelledby="agent-handoff-heading"
      className="border-t border-border-subtle bg-surface-subtle py-16 md:py-20 lg:py-24"
    >
      <PublicContainer>
        <div className="mx-auto max-w-[620px] text-center">
          <h2
            id="agent-handoff-heading"
            className="text-[28px] font-normal leading-[1.2] tracking-[-0.02em] text-foreground md:text-[34px] lg:text-[38px]"
          >
            One plan. Your choice of agent.
          </h2>
          <p className="mt-3 text-[16px] leading-[1.6] text-foreground-secondary md:text-[17px]">
            Export your planning documents as Markdown and use them with your preferred coding
            agent.
          </p>
        </div>

        <div ref={artworkRef} className="relative mx-auto mt-8 w-full max-w-[1000px] md:mt-10">
          <svg
            aria-hidden="true"
            width={stage.width}
            height={stage.height}
            viewBox={`0 0 ${stage.width} ${stage.height}`}
            fill="none"
            className="pointer-events-none absolute top-0 left-0"
          >
            {stage.routes.map((route) => (
              <g key={route.id}>
                <path
                  d={route.d}
                  stroke="var(--canvas-edge)"
                  strokeWidth={1.5}
                  strokeLinecap="round"
                />
                {beamsActive ? (
                  <motion.path
                    d={route.d}
                    stroke="var(--accent)"
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeDasharray={route.dashArray}
                    initial={{ strokeDashoffset: route.dashStart }}
                    animate={{ strokeDashoffset: route.dashEnd }}
                    transition={{
                      duration: route.duration,
                      ease: 'linear',
                      delay: BEAM_DELAY,
                      repeat: Infinity,
                      // Each cable keeps its own speed, then waits out the rest of
                      // the shared cycle so all six restart at the same moment.
                      repeatDelay: Math.max(0, cycleDuration - route.duration) + LOOP_PAUSE,
                    }}
                  />
                ) : null}
              </g>
            ))}
          </svg>

          <div className="relative z-10 grid grid-cols-2 gap-x-3 gap-y-5 px-4 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] md:gap-x-8 md:gap-y-6 md:px-0 lg:gap-x-16">
            <div
              ref={hubRef}
              className="col-span-2 flex size-[96px] items-center justify-center justify-self-center rounded-[18px] border border-border bg-surface shadow-[0_1px_2px_rgba(23,23,23,0.04)] md:col-span-1 md:col-start-2 md:row-span-3 md:row-start-1 md:size-[112px] md:self-center"
            >
              <BrandMark size={44} />
            </div>

            {ECOSYSTEM_AGENTS.map((agent) => {
              const details = agentDetails(agent.id)

              return (
                <div
                  key={agent.id}
                  ref={nodeRefs[agent.id]}
                  className={cn(
                    'flex flex-col items-center gap-1.5 rounded-[10px] border border-border-subtle bg-surface px-2 py-2.5 text-center md:w-[168px] md:gap-2 md:px-3 md:py-3.5',
                    agent.placement,
                  )}
                >
                  <img
                    src={details.logoSrc}
                    alt=""
                    aria-hidden="true"
                    loading="lazy"
                    decoding="async"
                    className={cn(
                      'size-7 object-contain md:size-9',
                      details.monochrome && 'dark:invert',
                    )}
                  />
                  <span className="text-[12px] leading-[1.25] text-foreground md:text-[13px]">
                    {details.name}
                  </span>
                </div>
              )
            })}
          </div>
        </div>

        <p className="mt-8 text-center text-[12px] leading-[1.5] text-foreground-muted">
          Compatible with your favorite coding agents.
        </p>
      </PublicContainer>
    </section>
  )
}
