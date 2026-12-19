import { Hand, MousePointer2, RectangleHorizontal, Square, Type } from 'lucide-react'
import { motion, type Transition } from 'motion/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useInView } from '@/features/landing/lib/use-in-view'
import { ExpenseTrackerDashboardScreen } from './design-dashboard-screen'
import { ExpenseTrackerInsightsScreen } from './design-insights-screen'
import { DESIGN_SCREEN_WIDTH } from './design-screen-shell'
import { ExpenseTrackerTransactionsScreen } from './design-transactions-screen'
import { EASE_IN_OUT, EASE_OUT } from './primitives'
import { useArtifactPlayback } from './sequence'

/* -------------------------------------------------------------------------- */
/*  World & layout constants                                                  */
/* -------------------------------------------------------------------------- */

/** Gap between adjacent screens in world units. */
const SCREEN_GAP = 24
/** Three-screen full width: dashboard + gap + transactions + gap + insights. */
const FULL_GROUP_WIDTH = DESIGN_SCREEN_WIDTH * 3 + SCREEN_GAP * 2

/** World width tall enough to hold three screens + toolbar comfortably. */
const WORLD_WIDTH = Math.max(1100, FULL_GROUP_WIDTH + 80)
const WORLD_HEIGHT = 520
const NARROW_WORLD_WIDTH = 700
const NARROW_WORLD_HEIGHT = 420

const CYCLE_MS = 13_000
const START_DELAY_MS = 1_800

/** A single screen is 340px wide. When it's the only visible screen, center it. */

/* -------------------------------------------------------------------------- */
/*  Timing constants — matches original phase timing for test compat          */
/* -------------------------------------------------------------------------- */

/**
 * Phase mapping (matching original test expectations):
 * 0–1000ms   → 'initial'  — dashboard assembles in center
 * 1000–6000ms → 'focus'    — dashboard settled, data visible
 * 6000ms+     → 'wide'     — all three screens
 */

const DASHBOARD_NAV_IN = 650
const DASHBOARD_INTRO_IN = 2_000
const DASHBOARD_DATA_IN = 4_000
const TRANSACTIONS_ENTER = 6_400
const TRANSACTIONS_CONTENT = 6_800
const INSIGHTS_ENTER = 8_350
const INSIGHTS_CONTENT = 8_750

const BEATS = [650, 1_000, 2_000, 4_000, 6_000, 6_400, 6_800, 8_350, 8_750] as const

/* -------------------------------------------------------------------------- */
/*  Group offsets — each stage shifts the whole screen group                  */
/* -------------------------------------------------------------------------- */

/**
 * The group x offset that centers N screens.
 * The world is positioned centered in the card via `left: 50%; marginLeft: -world/2`.
 * The group's center aligns with the world center.
 * - 1 screen centered: groupX = (world.width - DESIGN_SCREEN_WIDTH) / 2
 * - 2 screens: groupX = (world.width - (DESIGN_SCREEN_WIDTH*2 + SCREEN_GAP)) / 2
 * - 3 screens: groupX = (world.width - FULL_GROUP_WIDTH) / 2
 */
function groupXForScreenCount(count: number, worldWidth: number): number {
  if (count <= 1) return Math.max(0, (worldWidth - DESIGN_SCREEN_WIDTH) / 2)
  if (count === 2) return Math.max(0, (worldWidth - (DESIGN_SCREEN_WIDTH * 2 + SCREEN_GAP)) / 2)
  return Math.max(0, (worldWidth - FULL_GROUP_WIDTH) / 2)
}

/* -------------------------------------------------------------------------- */
/*  Animation helpers                                                         */
/* -------------------------------------------------------------------------- */

/** Next phase boundary for the single playback timer. */
function nextBeat(elapsedMs: number): number {
  for (const beat of BEATS) {
    if (elapsedMs < beat) return beat
  }
  return elapsedMs < CYCLE_MS ? CYCLE_MS : 0
}

function cameraKey(elapsedMs: number): 'initial' | 'focus' | 'wide' {
  if (elapsedMs < 1_000) return 'initial'
  if (elapsedMs < 6_000) return 'focus'
  return 'wide'
}

/* -------------------------------------------------------------------------- */
/*  Toolbar tool defs                                                         */
/* -------------------------------------------------------------------------- */

const TOOLS = [
  { icon: MousePointer2, label: 'Select' },
  { icon: Hand, label: 'Hand' },
  { icon: RectangleHorizontal, label: 'Frame' },
  { icon: Square, label: 'Shape' },
  { icon: Type, label: 'Text' },
] as const

/* -------------------------------------------------------------------------- */
/*  Label                                                                     */
/* -------------------------------------------------------------------------- */

const LABEL =
  'Illustration: Expense Tracker interface designs assembling themselves inside a design canvas. The dashboard screen generates in the centre, then shifts left as the transactions screen appears, and both shift again as the insights screen joins the composition.'

/* -------------------------------------------------------------------------- */
/*  Component                                                                 */
/* -------------------------------------------------------------------------- */

export function DesignIllustration() {
  const { reducedMotion, documentVisible } = useArtifactPlayback()
  const { ref, inView } = useInView<HTMLDivElement>({ threshold: 0.1 })
  const active = inView && documentVisible
  const [elapsedMs, setElapsedMs] = useState(0)
  const bootedRef = useRef(false)
  const stageRef = useRef<HTMLDivElement | null>(null)
  const [narrow, setNarrow] = useState(false)
  const [fitScale, setFitScale] = useState(1)

  /* ---- responsive breakpoint ---- */
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const query = window.matchMedia('(max-width: 767px)')
    const update = () => setNarrow(query.matches)
    update()
    if (typeof query.addEventListener === 'function') {
      query.addEventListener('change', update)
      return () => query.removeEventListener('change', update)
    }
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])

  /* ---- playback timer ---- */
  useEffect(() => {
    if (reducedMotion || !active) return
    const delay = bootedRef.current ? 0 : START_DELAY_MS
    const next = nextBeat(elapsedMs)
    const restart = next === 0 || next >= CYCLE_MS
    const wait = (restart ? CYCLE_MS - elapsedMs : Math.max(1, next - elapsedMs)) + delay
    const timer = window.setTimeout(() => {
      bootedRef.current = true
      setElapsedMs(restart ? 0 : next)
    }, wait)
    return () => window.clearTimeout(timer)
  }, [active, elapsedMs, reducedMotion])

  const world = useMemo(
    () =>
      narrow
        ? { width: NARROW_WORLD_WIDTH, height: NARROW_WORLD_HEIGHT }
        : { width: WORLD_WIDTH, height: WORLD_HEIGHT },
    [narrow],
  )

  /* ---- fit scale ---- */
  useEffect(() => {
    const node = stageRef.current
    if (!node || typeof ResizeObserver !== 'function') return
    const update = () => {
      const rect = node.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0) return
      const widthFit = (rect.width - 8) / world.width
      const heightFit = (rect.height - 8) / world.height
      const fit = Math.min(widthFit, heightFit, 1.35)
      if (!Number.isFinite(fit) || fit <= 0) return
      setFitScale(Math.max(fit, 0.25))
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(node)
    return () => observer.disconnect()
  }, [world.height, world.width])

  /* ---- derived timing ---- */
  const effectiveElapsed = reducedMotion ? CYCLE_MS : elapsedMs
  const key = cameraKey(effectiveElapsed)

  const navVisible = reducedMotion || effectiveElapsed >= DASHBOARD_NAV_IN
  const introVisible = reducedMotion || effectiveElapsed >= DASHBOARD_INTRO_IN
  const dataVisible = reducedMotion || effectiveElapsed >= DASHBOARD_DATA_IN

  const transactionsEntered = reducedMotion || effectiveElapsed >= TRANSACTIONS_ENTER
  const transactionsContent = reducedMotion || effectiveElapsed >= TRANSACTIONS_CONTENT

  const insightsEntered = reducedMotion || effectiveElapsed >= INSIGHTS_ENTER
  const insightsContent = reducedMotion || effectiveElapsed >= INSIGHTS_CONTENT

  /* ---- group transform (animates the whole block left/right) ---- */
  const groupTarget = useMemo(() => {
    const one = groupXForScreenCount(1, world.width)
    const two = groupXForScreenCount(2, world.width)
    const three = groupXForScreenCount(3, world.width)

    if (reducedMotion) return { x: three }

    // Phase-based: interpolate smoothly between the target positions
    if (effectiveElapsed < 3_000) return { x: one }
    if (effectiveElapsed < 6_000) return { x: two }
    return { x: three }
  }, [effectiveElapsed, reducedMotion])

  const groupTransition: Transition = reducedMotion
    ? { duration: 0 }
    : { duration: 0.9, ease: EASE_IN_OUT }

  /* ---- individual screen entry transitions ---- */
  const dashboardEntryTransition: Transition = reducedMotion
    ? { duration: 0 }
    : { duration: 0.9, ease: EASE_OUT }

  const slideInTransition: Transition = reducedMotion
    ? { duration: 0 }
    : {
        opacity: { duration: 0.65, ease: EASE_OUT, delay: 0.2 },
        x: { duration: 0.8, ease: EASE_OUT, delay: 0.2 },
        y: { duration: 0.7, ease: EASE_OUT, delay: 0.2 },
        scale: { duration: 0.8, ease: EASE_OUT, delay: 0.2 },
      }

  return (
    <div
      ref={ref}
      data-artifact-idle={!active ? 'true' : undefined}
      data-design-illustration=""
      data-design-phase={key}
      data-design-dashboard-data={dataVisible ? 'visible' : 'hidden'}
      data-design-transactions={transactionsEntered ? 'visible' : 'hidden'}
      data-design-insights={insightsEntered ? 'visible' : 'hidden'}
      className="h-[320px] sm:h-[380px] lg:h-[520px]"
    >
      <div
        data-artifact-preview=""
        className="relative h-full w-full overflow-hidden rounded-[10px] border border-border-subtle"
        style={{ background: 'var(--canvas-background)' }}
      >
        <div
          ref={stageRef}
          role="img"
          aria-label={LABEL}
          className="relative h-full w-full overflow-hidden"
        >
          <div
            aria-hidden="true"
            className="absolute top-1/2 left-1/2"
            style={{
              width: world.width,
              height: world.height,
              marginLeft: -world.width / 2,
              marginTop: -world.height / 2,
              transform: `scale(${fitScale})`,
            }}
          >
            {/* Canvas ground grid — neutral, no green glow */}
            <CanvasGround />

            {/* Canvas toolbar — stationary above the screens */}
            <CanvasToolbar narrow={narrow} />

            {/* Screen group — animates as one block */}
            <motion.div
              className="absolute top-[62px]"
              style={{ left: 0 }}
              animate={{ x: groupTarget.x }}
              transition={groupTransition}
            >
              {/* Dashboard screen */}
              <motion.div
                data-design-screen-position="dashboard"
                className="absolute"
                style={{ left: 0, top: 0 }}
                initial={reducedMotion ? false : { opacity: 0.08, y: 10, scale: 0.98 }}
                animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
                transition={dashboardEntryTransition}
              >
                <ExpenseTrackerDashboardScreen
                  navVisible={navVisible}
                  introVisible={introVisible}
                  dataVisible={dataVisible}
                />
              </motion.div>

              {/* Transactions screen */}
              <motion.div
                data-design-screen-position="transactions"
                className="absolute"
                style={{ left: DESIGN_SCREEN_WIDTH + SCREEN_GAP, top: 0 }}
                initial={false}
                animate={{
                  opacity: transactionsEntered ? 1 : 0,
                  x: transactionsEntered ? 0 : 28,
                  y: transactionsEntered ? 0 : 14,
                  scale: transactionsEntered ? 1 : 0.97,
                }}
                transition={slideInTransition}
              >
                <ExpenseTrackerTransactionsScreen
                  navVisible={transactionsContent}
                  contentVisible={transactionsContent}
                />
              </motion.div>

              {/* Insights screen */}
              <motion.div
                data-design-screen-position="insights"
                className="absolute"
                style={{ left: (DESIGN_SCREEN_WIDTH + SCREEN_GAP) * 2, top: 0 }}
                initial={false}
                animate={{
                  opacity: insightsEntered ? 1 : 0,
                  x: insightsEntered ? 0 : 28,
                  y: insightsEntered ? 0 : 14,
                  scale: insightsEntered ? 1 : 0.97,
                }}
                transition={slideInTransition}
              >
                <ExpenseTrackerInsightsScreen
                  navVisible={insightsContent}
                  contentVisible={insightsContent}
                />
              </motion.div>
            </motion.div>
          </div>
        </div>
      </div>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/*  Canvas ground                                                             */
/* -------------------------------------------------------------------------- */

/**
 * Neutral canvas background with subtle grid. Uses theme CSS variables so it
 * adapts to both light and dark mode — no green glow.
 */
function CanvasGround() {
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden="true">
      <div
        className="absolute inset-0"
        style={{
          backgroundImage: [
            'linear-gradient(to right, var(--canvas-grid) 1px, transparent 1px)',
            'linear-gradient(to bottom, var(--canvas-grid) 1px, transparent 1px)',
          ].join(', '),
          backgroundSize: '24px 24px',
          backgroundPosition: '-1px -1px',
          opacity: 0.15,
        }}
      />
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/*  Canvas toolbar                                                            */
/* -------------------------------------------------------------------------- */

function CanvasToolbar({ narrow }: { readonly narrow: boolean }) {
  return (
    <div
      className="pointer-events-none absolute top-0 left-0 right-0 z-10 flex select-none items-center gap-1 rounded-[8px] border px-2 py-[6px]"
      style={{
        borderColor: 'var(--border-subtle)',
        background: 'var(--surface)',
        boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
      }}
    >
      {TOOLS.map((tool, index) => {
        const Icon = tool.icon
        const isFirst = index === 0
        return (
          <span
            key={tool.label}
            className="flex size-[28px] items-center justify-center rounded-[6px]"
            style={{
              background: isFirst ? 'var(--accent-subtle)' : 'transparent',
              color: isFirst ? 'var(--accent)' : 'var(--foreground-muted)',
            }}
            title={tool.label}
          >
            <Icon size={14} strokeWidth={1.7} aria-hidden="true" />
          </span>
        )
      })}

      {!narrow && (
        <>
          <span
            className="mx-2 h-4 w-px shrink-0"
            style={{ background: 'var(--border-subtle)' }}
            aria-hidden="true"
          />

          <span
            className="ml-auto flex items-center gap-1.5 rounded-[5px] border px-[7px] py-[3px] text-[10px] leading-none tabular-nums"
            style={{
              borderColor: 'var(--border-subtle)',
              color: 'var(--foreground-muted)',
              background: 'var(--surface-subtle)',
            }}
          >
            <svg width={10} height={10} viewBox="0 0 10 10" fill="none" aria-hidden="true">
              <circle cx={5} cy={5} r={4.5} stroke="currentColor" strokeWidth={1} />
              <circle cx={5} cy={5} r={3} stroke="currentColor" strokeWidth={0.8} opacity={0.5} />
              <line x1={5} y1={1} x2={5} y2={9} stroke="currentColor" strokeWidth={0.6} />
              <line x1={1} y1={5} x2={9} y2={5} stroke="currentColor" strokeWidth={0.6} />
            </svg>
            <span>100%</span>
          </span>
        </>
      )}
    </div>
  )
}
