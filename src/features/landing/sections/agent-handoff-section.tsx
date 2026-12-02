import { FileText } from 'lucide-react'
import { createRef, useRef, useState, type RefObject } from 'react'
import { PublicContainer } from '@/components/layout/public/public-container'
import { BrandMark } from '@/components/shared/brand-mark'
import { AnimatedBeam } from '@/components/ui/animated-beam'
import { CODING_AGENTS, type AgentHandoffItem } from '@/features/landing/data/landing-content'
import { useInView } from '@/features/landing/lib/use-in-view'
import { useMediaQuery } from '@/features/landing/lib/use-media-query'
import { usePrefersReducedMotion } from '@/features/landing/lib/use-prefers-reduced-motion'
import { cn } from '@/lib/cn'

/** Package filenames produced by `src/features/project-export/domain/export-snapshot.ts`. */
const EXPORTED_ARTIFACTS = ['prd.md', 'acceptance-criteria.md', 'tasks.md'] as const

/** Desktop topology: three destinations left, the package in the middle, three right. */
const DESKTOP_QUERY = '(min-width: 768px)'

/**
 * Handoff pacing. One finite pass: the light travels outward from the package,
 * the six destinations receive it in a staggered wave, then the composition
 * settles into static cables. Re-entering the viewport replays the pass.
 */
const BEAM_DURATION = 1.2
/** Below `md` the package sits above the agents, so cables fan downward instead. */
const COMPACT_CURVATURE = -48

interface AgentLayout {
  /** Desktop grid cell and alignment; the mobile pairing comes from DOM order. */
  readonly placement: string
  /** Bow above the package centre (positive) or below it (negative). */
  readonly curvature: number
  /** Reversed gradient for the destinations left of the package. */
  readonly reverse: boolean
  readonly delay: number
}

const ECOSYSTEM_AGENTS = [
  {
    id: 'claude-code',
    placement: 'md:col-start-1 md:row-start-1 md:justify-self-start',
    curvature: 64,
    reverse: true,
    delay: 0,
  },
  {
    id: 'google-antigravity',
    placement: 'md:col-start-3 md:row-start-1 md:justify-self-end',
    curvature: 64,
    reverse: false,
    delay: 0.45,
  },
  {
    id: 'codex',
    placement: 'md:col-start-1 md:row-start-2 md:justify-self-start',
    curvature: 40,
    reverse: true,
    delay: 1,
  },
  {
    id: 'opencode',
    placement: 'md:col-start-3 md:row-start-2 md:justify-self-end',
    curvature: 40,
    reverse: false,
    delay: 1.5,
  },
  {
    id: 'cursor',
    placement: 'md:col-start-1 md:row-start-3 md:justify-self-start',
    curvature: -64,
    reverse: true,
    delay: 2.05,
  },
  {
    id: 'github-copilot',
    placement: 'md:col-start-3 md:row-start-3 md:justify-self-end',
    curvature: -64,
    reverse: false,
    delay: 2.55,
  },
] as const satisfies readonly (AgentLayout & { id: string })[]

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

/**
 * Coding-agent ecosystem: the exported planning package sits at the centre and
 * six Animated Beams hand its context to the agents a reader already uses. The
 * nodes never move; only the permanent cables and the travelling light do.
 */
export function AgentHandoffSection() {
  const reducedMotion = usePrefersReducedMotion()
  const isDesktop = useMediaQuery(DESKTOP_QUERY)
  const { ref: artworkRef, inView } = useInView<HTMLDivElement>({ threshold: 0.25 })
  const packageRef = useRef<HTMLDivElement | null>(null)
  const [nodeRefs] = useState(createNodeRefs)

  const beamsActive = inView && !reducedMotion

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
            Take your requirements and implementation tasks into the coding tools you already use.
          </p>
          <p className="mt-2.5 text-[13px] leading-[1.5] text-foreground-muted">
            Export your plan as Markdown. No account linking required.
          </p>
        </div>

        <div ref={artworkRef} className="relative mx-auto mt-8 w-full max-w-[1000px] md:mt-10">
          <div aria-hidden="true">
            {ECOSYSTEM_AGENTS.map((agent) => (
              <AnimatedBeam
                key={`${agent.id}-beam`}
                containerRef={artworkRef}
                fromRef={packageRef}
                toRef={nodeRefs[agent.id]}
                curvature={isDesktop ? agent.curvature : COMPACT_CURVATURE}
                reverse={agent.reverse}
                pathColor="var(--canvas-edge)"
                pathWidth={1.5}
                pathOpacity={1}
                gradientStartColor="var(--accent)"
                gradientStopColor="var(--accent-text)"
                duration={BEAM_DURATION}
                ease="linear"
                delay={agent.delay}
                repeat={0}
                active={beamsActive}
              />
            ))}
          </div>

          <div className="relative z-10 grid grid-cols-2 gap-x-3 gap-y-5 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] md:gap-x-8 md:gap-y-6 lg:gap-x-16">
            <div
              ref={packageRef}
              className="col-span-2 w-full max-w-[300px] justify-self-center rounded-[14px] border border-border bg-surface px-4 py-3.5 shadow-[0_1px_2px_rgba(23,23,23,0.04)] md:col-span-1 md:col-start-2 md:row-span-3 md:row-start-1 md:w-[220px] md:max-w-none md:self-center md:px-5 md:py-4"
            >
              <div className="flex items-center gap-2.5">
                <BrandMark size={24} />
                <span className="text-[14px] font-medium text-foreground">Specenter</span>
              </div>
              <ul className="mt-3.5 space-y-1 border-t border-border-subtle pt-3.5">
                {EXPORTED_ARTIFACTS.map((artifact) => (
                  <li
                    key={artifact}
                    className="flex items-center gap-2 font-mono text-[11px] leading-[1.4] text-foreground-secondary"
                  >
                    <FileText
                      className="size-3.5 shrink-0 text-foreground-muted"
                      aria-hidden="true"
                    />
                    <span>{artifact}</span>
                  </li>
                ))}
              </ul>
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
          Product names and logos belong to their respective owners. Specenter is not affiliated
          with these tools.
        </p>
      </PublicContainer>
    </section>
  )
}
