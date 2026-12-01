import { useEffect, useMemo, useState } from 'react'
import {
  applySimulationEvent,
  createAgentSimulationEvents,
  initialSimulationState,
  simulationColumns,
  simulationProgress,
  type SimulationEvent,
} from './agent-simulation'

const RESTART_HOLD_MS = 6500

/**
 * Single timer for the whole agent showcase: each event holds for its own
 * duration, then the next one applies. Offscreen, paused, or reduced motion all
 * freeze or jump the same stream, so the transcript, terminal, and board can
 * never disagree.
 */
export function useAgentSimulation({
  active,
  paused,
  reducedMotion,
}: {
  active: boolean
  paused: boolean
  reducedMotion: boolean
}) {
  const events = useMemo<readonly SimulationEvent[]>(() => createAgentSimulationEvents(), [])
  const [applied, setApplied] = useState(0)
  const visible = reducedMotion ? events.length : applied

  useEffect(() => {
    if (reducedMotion || !active || paused) {
      return
    }
    if (applied >= events.length) {
      const restart = window.setTimeout(() => setApplied(0), RESTART_HOLD_MS)
      return () => window.clearTimeout(restart)
    }
    const hold = events[applied]?.hold ?? 700
    const timer = window.setTimeout(
      () => setApplied((current) => Math.min(events.length, current + 1)),
      hold,
    )
    return () => window.clearTimeout(timer)
  }, [active, applied, events, paused, reducedMotion])

  const state = useMemo(
    () => events.slice(0, visible).reduce(applySimulationEvent, initialSimulationState()),
    [events, visible],
  )

  return {
    events,
    applied: visible,
    state,
    columns: simulationColumns(state),
    progress: simulationProgress(state),
    complete: visible >= events.length,
  }
}
