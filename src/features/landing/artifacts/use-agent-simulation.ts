import { useCallback, useMemo } from 'react'
import {
  buildSimulationWindows,
  createAgentSimulationEvents,
  nextSimulationStop,
  simulationColumns,
  simulationProgress,
  simulationStateAt,
} from './agent-simulation'
import { usePlaybackClock } from './playback-clock'

/**
 * One playback clock for the whole agent showcase. Every event holds for its own
 * duration while the assistant messages reveal their text character by
 * character, and the transcript, changed files, status strip, and board are all
 * projected from the same elapsed time — so they can never disagree, and the next
 * cycle begins from the initial snapshot instead of leaving the previous run's
 * tasks behind. Leaving the viewport freezes the run; reduced motion shows the
 * completed run without scheduling anything.
 */
export function useAgentSimulation({
  active,
  reducedMotion,
}: {
  active: boolean
  reducedMotion: boolean
}) {
  const events = useMemo(() => createAgentSimulationEvents(), [])
  const windows = useMemo(() => buildSimulationWindows(events), [events])
  const schedule = useCallback(
    (elapsedMs: number) => ({
      nextStopMs: nextSimulationStop(events, windows, elapsedMs),
      restartAtMs: windows.restartAtMs,
    }),
    [events, windows],
  )
  const { elapsedMs, cycle } = usePlaybackClock({ active, reducedMotion, schedule })
  const state = useMemo(
    () => simulationStateAt(events, windows, elapsedMs),
    [elapsedMs, events, windows],
  )

  return {
    state,
    columns: simulationColumns(state),
    progress: simulationProgress(state),
    cycle,
  }
}
