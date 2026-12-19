import { motion, type Transition } from 'motion/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useInView } from '@/features/landing/lib/use-in-view'
import { ExpenseTrackerDashboardScreen } from './design-dashboard-screen'
import { ExpenseTrackerInsightsScreen } from './design-insights-screen'
import { DESIGN_PALETTE } from './design-screen-shell'
import { ExpenseTrackerTransactionsScreen } from './design-transactions-screen'
import { EASE_IN_OUT, EASE_OUT } from './primitives'
import { useArtifactPlayback } from './sequence'

/** Desktop world: three screens at their final, unhurried positions. */
const WORLD_WIDTH = 1100
const WORLD_HEIGHT = 420
/** Narrow viewport world: the dashboard stays readable while two screens peek behind it. */
const NARROW_WORLD_WIDTH = 700
const NARROW_WORLD_HEIGHT = 420
/** The completed composition is held, then the sequence restarts from zero. */
const CYCLE_MS = 13_000
/** Design motion is slightly staggered after the other artifact previews. */
const START_DELAY_MS = 1_800

/**
 * The dashboard camera settles onto the completed overview before widening to
 * the full three-screen system. Positions are world coordinates in pixels.
 */
const DESKTOP_TRANSFORMS = {
  initial: { x: -110, y: 0, scale: 1.24 },
  focus: { x: -102, y: 0, scale: 1.29 },
  wide: { x: 12, y: 0, scale: 1 },
} as const

const NARROW_TRANSFORMS = {
  initial: { x: 34, y: 20, scale: 0.5 },
  focus: { x: 34, y: 20, scale: 0.53 },
  wide: { x: 34, y: 20, scale: 0.53 },
} as const

type CameraKey = keyof typeof DESKTOP_TRANSFORMS

const DESKTOP_SCREEN_POSITIONS = {
  dashboard: { x: 16, y: 0 },
  transactions: { x: 380, y: 0 },
  insights: { x: 744, y: 0 },
} as const

/** On narrow viewports the additional screens peek in from the right edge. */
const NARROW_SCREEN_POSITIONS = {
  dashboard: { x: 24, y: 108 },
  transactions: { x: 388, y: 38 },
  insights: { x: 464, y: 300 },
} as const

const LABEL =
  'Illustration: Expense Tracker interface designs assembling themselves. The dashboard enters, its typography settles, metrics and a spending chart grow, and then the transactions and insights screens join the composition as one connected design system.'

function cameraKey(elapsedMs: number): CameraKey {
  if (elapsedMs < 1_000) return 'initial'
  if (elapsedMs < 6_000) return 'focus'
  return 'wide'
}

const BEATS = [650, 1_000, 2_000, 4_000, 6_000, 6_400, 6_800, 8_350, 8_750] as const

/** Next phase boundary for the single playback timer. */
function nextBeat(elapsedMs: number): number {
  for (const beat of BEATS) {
    if (elapsedMs < beat) {
      return beat
    }
  }
  return elapsedMs < CYCLE_MS ? CYCLE_MS : 0
}

function transitionFor(key: CameraKey, reducedMotion: boolean): Transition {
  if (reducedMotion) {
    return { duration: 0 }
  }
  if (key === 'focus') {
    return { duration: 1.6, ease: EASE_IN_OUT }
  }
  if (key === 'wide') {
    return { duration: 3.1, ease: EASE_IN_OUT }
  }
  return { duration: 0.9, ease: EASE_OUT }
}

export function DesignIllustration() {
  const { reducedMotion, documentVisible } = useArtifactPlayback()
  const { ref, inView } = useInView<HTMLDivElement>({ threshold: 0.1 })
  const active = inView && documentVisible
  const [elapsedMs, setElapsedMs] = useState(0)
  const bootedRef = useRef(false)
  const stageRef = useRef<HTMLDivElement | null>(null)
  const [narrow, setNarrow] = useState(false)
  const [fitScale, setFitScale] = useState(1)

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return
    }
    const query = window.matchMedia('(max-width: 767px)')
    const update = () => setNarrow(query.matches)
    update()
    if (typeof query.addEventListener === 'function') {
      query.addEventListener('change', update)
      return () => query.removeEventListener('change', update)
    }
    query.addListener(update)
    return () => query.removeListener(update)
  }, [])

  /**
   * One timer per phase: the clock wakes at the next beat instead of running a
   * per-frame loop. Visibility, reduced motion, and the first-cycle delay are
   * all handled here; returning to the first frame happens by resetting elapsed
   * time to zero when the 13-second cycle completes.
   */
  useEffect(() => {
    if (reducedMotion || !active) {
      return
    }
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

  useEffect(() => {
    const node = stageRef.current
    if (!node || typeof ResizeObserver !== 'function') {
      return
    }
    const update = () => {
      const rect = node.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0) {
        return
      }
      const widthFit = (rect.width - 8) / world.width
      const heightFit = (rect.height - 8) / world.height
      const fit = Math.min(widthFit, heightFit, 1.35)
      if (!Number.isFinite(fit) || fit <= 0) {
        return
      }
      setFitScale(Math.max(fit, 0.25))
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(node)
    return () => observer.disconnect()
  }, [world.height, world.width])

  const effectiveElapsed = reducedMotion ? CYCLE_MS : elapsedMs
  const key = cameraKey(effectiveElapsed)
  const transforms = narrow ? NARROW_TRANSFORMS : DESKTOP_TRANSFORMS
  const positions = narrow ? NARROW_SCREEN_POSITIONS : DESKTOP_SCREEN_POSITIONS
  const camera = transforms[narrow ? 'focus' : key]

  const navVisible = reducedMotion || effectiveElapsed >= 650
  const introVisible = reducedMotion || effectiveElapsed >= 2_000
  const dataVisible = reducedMotion || effectiveElapsed >= 4_000
  const transactionsEntered = reducedMotion || effectiveElapsed >= 6_400
  const transactionsContentVisible = reducedMotion || effectiveElapsed >= 6_800
  const insightsEntered = reducedMotion || effectiveElapsed >= 8_350
  const insightsContentVisible = reducedMotion || effectiveElapsed >= 8_750

  const cameraTransition = transitionFor(key, reducedMotion)
  const screenTransition = useMemo<Transition>(
    () =>
      reducedMotion
        ? { duration: 0 }
        : {
            opacity: { duration: 0.65, ease: EASE_OUT, delay: 0.55 },
            x: { duration: 0.9, ease: EASE_OUT, delay: 0.55 },
            y: { duration: 0.8, ease: EASE_OUT, delay: 0.55 },
            scale: { duration: 0.9, ease: EASE_OUT, delay: 0.55 },
          },
    [reducedMotion],
  )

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
        style={{ background: DESIGN_PALETTE.canvas }}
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
            <CanvasGround />

            <motion.div
              className="absolute top-0 left-0"
              style={{ transformOrigin: '0 0' }}
              initial={false}
              animate={{
                x: camera.x,
                y: camera.y,
                scale: camera.scale,
              }}
              transition={cameraTransition}
            >
              <motion.div
                data-design-screen-position="dashboard"
                className="absolute"
                style={{ left: positions.dashboard.x, top: positions.dashboard.y }}
                initial={reducedMotion ? false : { opacity: 0.12, y: 8, scale: 0.985 }}
                animate={{
                  opacity: 1,
                  x: 0,
                  y: 0,
                  scale: 1,
                }}
                transition={{
                  duration: reducedMotion ? 0 : 0.9,
                  ease: EASE_OUT,
                }}
              >
                <ExpenseTrackerDashboardScreen
                  navVisible={navVisible}
                  introVisible={introVisible}
                  dataVisible={dataVisible}
                />
              </motion.div>

              <motion.div
                data-design-screen-position="transactions"
                className="absolute"
                style={{ left: positions.transactions.x, top: positions.transactions.y }}
                initial={false}
                animate={{
                  opacity: transactionsEntered ? 1 : 0,
                  x: transactionsEntered ? 0 : narrow ? 44 : 32,
                  y: transactionsEntered ? 0 : 12,
                  scale: transactionsEntered ? 1 : 0.97,
                }}
                transition={screenTransition}
              >
                <ExpenseTrackerTransactionsScreen
                  navVisible={transactionsContentVisible}
                  contentVisible={transactionsContentVisible}
                />
              </motion.div>

              <motion.div
                data-design-screen-position="insights"
                className="absolute"
                style={{ left: positions.insights.x, top: positions.insights.y }}
                initial={false}
                animate={{
                  opacity: insightsEntered ? 1 : 0,
                  x: insightsEntered ? 0 : narrow ? 34 : 24,
                  y: insightsEntered ? 0 : narrow ? 16 : 20,
                  scale: insightsEntered ? 1 : 0.97,
                }}
                transition={screenTransition}
              >
                <ExpenseTrackerInsightsScreen
                  navVisible={insightsContentVisible}
                  contentVisible={insightsContentVisible}
                />
              </motion.div>
            </motion.div>
          </div>
        </div>
      </div>
    </div>
  )
}

/**
 * Dark canvas ground with restrained grid ticks. The ground stays fixed while
 * the camera transforms the screens above it, so the composition never floats.
 */
function CanvasGround() {
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden="true">
      <div
        className="absolute inset-0"
        style={{
          backgroundImage: `linear-gradient(to right, ${DESIGN_PALETTE.screenBorder}22 1px, transparent 1px), linear-gradient(to bottom, ${DESIGN_PALETTE.screenBorder}22 1px, transparent 1px)`,
          backgroundSize: '24px 24px',
          backgroundPosition: '-1px -1px',
          opacity: 0.12,
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 46%, rgba(116, 145, 122, 0.13), transparent 52%)',
        }}
      />
    </div>
  )
}
