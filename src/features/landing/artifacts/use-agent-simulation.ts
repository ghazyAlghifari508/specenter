import { useEffect, useMemo, useState } from 'react'
import {
  applySimulationEvent,
  createAgentSimulationEvents,
  initialSimulationState,
  simulationColumns,
  simulationProgress,
  type SimulationEvent,
} from './agent-simulation'

/**
 * Single timer for the whole agent showcase: each event holds for its own
 * duration, then the next one applies. Leaving the viewport or preferring
 * reduced motion jumps the same stream, so the transcript, changed files, and
 * board can never disagree. The run ends on the completed state and holds there
 * instead of restarting from an empty transcript.
 */
export function useAgentSimulation({
  active,
  reducedMotion,
}: {
  active: boolean
  reducedMotion: boolean
}) {
  const events = useMemo<readonly SimulationEvent[]>(() => createAgentSimulationEvents(), [])
  const [applied, setApplied] = useState(0)
  const visible = reducedMotion ? events.length : applied

  useEffect(() => {
    if (reducedMotion || !active || applied >= events.length) {
      return
    }
    const hold = events[applied]?.hold ?? 700
    const timer = window.setTimeout(
      () => setApplied((current) => Math.min(events.length, current + 1)),
      hold,
    )
    return () => window.clearTimeout(timer)
  }, [active, applied, events, reducedMotion])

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
