import { ArrowUp } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode, type Ref, type UIEventHandler } from 'react'
import { cn } from '@/lib/cn'
import { CanvasCable } from '../artifacts/primitives'
import { COMPARISON_COPY, COMPARISON_IDEA } from './comparison-content'

/** Presentation-only miniature of the Specenter composer, shared by both sides. */
export function SharedIdeaComposer() {
  return (
    <div className="mx-auto w-full max-w-[520px] rounded-[14px] border border-border bg-surface p-4 shadow-[var(--shadow-composer)]">
      <p className="text-[10px] font-medium tracking-[0.06em] text-foreground-muted uppercase">
        {COMPARISON_COPY.ideaLabel}
      </p>
      <p className="mt-2 text-[15px] leading-[22px] text-foreground">{COMPARISON_IDEA}</p>
      <div className="mt-3 flex justify-end">
        <span
          aria-hidden="true"
          className="inline-flex size-7 items-center justify-center rounded-full bg-accent text-accent-foreground"
        >
          <ArrowUp className="size-3.5 stroke-[2.25]" />
        </span>
      </div>
    </div>
  )
}

const CONNECTOR_HEIGHT = 88
const FORK_Y = 30
const MOBILE_CONNECTOR_HEIGHT = 44
/** Matches the `lg:gap-4` grid gap, so the fork lands on each panel centre. */
const PANEL_GAP = 16

function useElementWidth<T extends HTMLElement>() {
  const ref = useRef<T | null>(null)
  const [width, setWidth] = useState(0)

  useEffect(() => {
    const node = ref.current
    if (!node || typeof ResizeObserver !== 'function') {
      return
    }
    const update = () => setWidth(node.clientWidth)
    update()
    const observer = new ResizeObserver(update)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  return { ref, width }
}

/**
 * The shared idea forks into both workflow panels with the same cable language
 * the canvas illustration uses: bezier paths with travelling accent beams.
 * Reduced motion keeps the paths and drops the beams.
 */
export function BranchConnector({
  active,
  reducedMotion,
}: {
  active: boolean
  reducedMotion: boolean
}) {
  const { ref, width } = useElementWidth<HTMLDivElement>()
  const viewBoxWidth = Math.max(width, 1)
  const centerX = width / 2
  const columnWidth = Math.max((width - PANEL_GAP) / 2, 0)
  const leftX = columnWidth / 2
  const rightX = width - columnWidth / 2
  const showBeams = !reducedMotion

  return (
    <div ref={ref} aria-hidden="true" data-artifact-paused={!active ? 'true' : undefined}>
      <svg
        width={width}
        height={CONNECTOR_HEIGHT}
        viewBox={`0 0 ${viewBoxWidth} ${CONNECTOR_HEIGHT}`}
        fill="none"
        data-artifact-cables=""
        className="hidden lg:block"
      >
        <CanvasCable
          from={{ x: centerX, y: 0 }}
          to={{ x: centerX, y: FORK_Y }}
          drawn
          duration={0}
        />
        <CanvasCable
          from={{ x: centerX, y: FORK_Y }}
          to={{ x: leftX, y: CONNECTOR_HEIGHT }}
          drawn
          showBeam={showBeams}
        />
        <CanvasCable
          from={{ x: centerX, y: FORK_Y }}
          to={{ x: rightX, y: CONNECTOR_HEIGHT }}
          drawn
          showBeam={showBeams}
          beamDelay={0.5}
        />
      </svg>

      <svg
        width={width}
        height={MOBILE_CONNECTOR_HEIGHT}
        viewBox={`0 0 ${viewBoxWidth} ${MOBILE_CONNECTOR_HEIGHT}`}
        fill="none"
        data-artifact-cables=""
        className="lg:hidden"
      >
        <CanvasCable
          from={{ x: centerX, y: 0 }}
          to={{ x: centerX, y: MOBILE_CONNECTOR_HEIGHT }}
          drawn
          showBeam={showBeams}
        />
      </svg>
    </div>
  )
}

interface ComparisonPanelProps {
  readonly title: string
  readonly description: string
  readonly takeaway: string
  readonly supporting: string
  readonly children: ReactNode
}

/** One comparison panel: title, description, illustration, and final takeaway. */
export function ComparisonPanel({
  title,
  description,
  takeaway,
  supporting,
  children,
}: ComparisonPanelProps) {
  return (
    <article className="flex min-w-0 flex-col rounded-[16px] border border-border-subtle bg-surface p-4 lg:p-5">
      <h3 className="text-[15px] leading-[20px] font-medium tracking-[-0.01em] text-foreground">
        {title}
      </h3>
      <p className="mt-1 min-h-[38px] text-[13px] leading-[19px] text-foreground-secondary">
        {description}
      </p>
      <div className="mt-3 shrink-0">{children}</div>
      <div className="mt-auto pt-3">
        <p className="text-[13.5px] font-medium text-foreground">{takeaway}</p>
        <p className="mt-1 text-[12.5px] leading-[18px] text-foreground-secondary">{supporting}</p>
      </div>
    </article>
  )
}

interface WorkflowFrameProps {
  readonly label: string
  readonly meta: string
  readonly scrollerRef: Ref<HTMLDivElement>
  readonly onScroll: UIEventHandler<HTMLDivElement>
  readonly children: ReactNode
}

/**
 * Stable illustration viewport for one workflow. The simulated activity streams
 * into its own scroller, so the section layout never moves.
 */
export function WorkflowFrame({
  label,
  meta,
  scrollerRef,
  onScroll,
  children,
}: WorkflowFrameProps) {
  return (
    <div
      role="img"
      aria-label={label}
      className="flex h-[360px] flex-col overflow-hidden rounded-[12px] border border-border-subtle bg-background lg:h-[400px]"
    >
      <div className="flex h-[30px] shrink-0 items-center justify-between gap-2 border-b border-border-subtle px-3">
        <span className="text-[11px] font-medium text-foreground">{meta}</span>
        <span className="font-mono text-[9px] text-foreground-muted">Example session</span>
      </div>
      <div
        ref={scrollerRef}
        onScroll={onScroll}
        className="min-h-0 flex-1 overflow-y-auto px-3 py-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {children}
      </div>
    </div>
  )
}

/** Section label used inside the illustrations. */
export function WorkflowLabel({ children }: { children: ReactNode }) {
  return (
    <p className="text-[9.5px] font-medium tracking-[0.06em] text-foreground-muted uppercase">
      {children}
    </p>
  )
}

/** Final in-illustration state for one workflow. */
export function WorkflowOutcome({ title, text }: { title: string; text: string }) {
  return (
    <div
      className={cn(
        'mt-2.5 rounded-[10px] border border-border-subtle bg-surface-subtle px-3 py-2.5',
      )}
    >
      <p className="text-[11.5px] leading-[16px] font-medium text-foreground">{title}</p>
      <p className="mt-1 text-[11px] leading-[16px] text-foreground-secondary">{text}</p>
    </div>
  )
}
