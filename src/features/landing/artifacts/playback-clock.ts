import { useEffect, useRef, useState } from 'react'

/** Where a looping illustration should wake next, and where its cycle restarts. */
export interface PlaybackStop {
  /** Elapsed time to advance to next; strictly after the current elapsed time. */
  readonly nextStopMs: number
  /** Elapsed time at which the loop restarts from zero. */
  readonly restartAtMs: number
}

export interface PlaybackClockOptions {
  readonly active: boolean
  readonly reducedMotion: boolean
  /**
   * Next stop and restart point for a given elapsed time. Reaching the restart
   * point begins the next cycle from zero, so a loop resets by construction:
   * every consumer derives its frame from the elapsed time alone and no
   * presentation state can leak into the next cycle.
   */
  readonly schedule: (elapsedMs: number) => PlaybackStop
  /** One-off delay before the very first cycle starts; staggers the previews. */
  readonly startDelayMs?: number
}

export interface PlaybackClock {
  /**
   * Elapsed time of the current cycle. `Infinity` under reduced motion, so every
   * consumer renders its completed frame without scheduling any work.
   */
  readonly elapsedMs: number
  /** How many times the illustration has restarted; drives internal scroll resets. */
  readonly cycle: number
}

/**
 * One chained timer for a looping illustration. The clock wakes exactly on the
 * stops its schedule reports — character reveals and event boundaries — advances
 * the elapsed time to that stop, and restarts the cycle from zero at the end.
 *
 * Nothing runs while the illustration is inactive: the frame is frozen instead,
 * so leaving the viewport or hiding the tab stops the work without corrupting the
 * position, and only ever one timer exists per illustration.
 */
export function usePlaybackClock({
  active,
  reducedMotion,
  schedule,
  startDelayMs = 0,
}: PlaybackClockOptions): PlaybackClock {
  const [clock, setClock] = useState({ elapsedMs: 0, cycle: 0 })
  const bootedRef = useRef(false)

  useEffect(() => {
    if (reducedMotion || !active) {
      return
    }
    const stop = schedule(clock.elapsedMs)
    const target = Math.max(stop.nextStopMs, clock.elapsedMs + 1)
    const bootDelay = bootedRef.current ? 0 : startDelayMs
    const timer = window.setTimeout(
      () => {
        bootedRef.current = true
        setClock((previous) => {
          const next = schedule(previous.elapsedMs)
          const at = Math.max(next.nextStopMs, previous.elapsedMs + 1)
          return at >= next.restartAtMs
            ? { elapsedMs: 0, cycle: previous.cycle + 1 }
            : { elapsedMs: at, cycle: previous.cycle }
        })
      },
      Math.max(1, target - clock.elapsedMs + bootDelay),
    )
    return () => window.clearTimeout(timer)
  }, [active, clock.cycle, clock.elapsedMs, reducedMotion, schedule, startDelayMs])

  return reducedMotion ? { elapsedMs: Number.POSITIVE_INFINITY, cycle: clock.cycle } : clock
}
