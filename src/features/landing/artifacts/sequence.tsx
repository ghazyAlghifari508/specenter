import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

/** One frame of a scene timeline. */
export interface SequenceStep {
  /** Scene value rendered by the illustration. */
  readonly scene: number
  /** How long the scene holds before advancing, in ms. */
  readonly hold: number
}

export interface ArtifactPlayback {
  readonly reducedMotion: boolean
  /** The tab is foregrounded; each preview observes its own visibility. */
  readonly documentVisible: boolean
}

const ArtifactPlaybackContext = createContext<ArtifactPlayback>({
  reducedMotion: false,
  documentVisible: false,
})

export function ArtifactPlaybackProvider({
  value,
  children,
}: {
  value: ArtifactPlayback
  children: ReactNode
}) {
  return <ArtifactPlaybackContext value={value}>{children}</ArtifactPlaybackContext>
}

export function useArtifactPlayback(): ArtifactPlayback {
  return useContext(ArtifactPlaybackContext)
}

interface UseArtifactSequenceOptions {
  readonly steps: readonly SequenceStep[]
  /** Frame shown under reduced motion, where the build never plays. */
  readonly finalScene: number
  readonly active: boolean
  readonly reducedMotion: boolean
  /** Staggers the four previews so they never start in lockstep. */
  readonly startDelayMs?: number
  /** First step of the build; defaults to the first step. */
  readonly startIndex?: number
}

export interface ArtifactSequence {
  /** Scene the illustration renders right now. */
  readonly scene: number
  /** How many times the build has restarted; used to reset derived state. */
  readonly cycle: number
}

/**
 * Scene timeline shared by the previews. Each scene holds for a fixed duration,
 * then the next one runs; the final scene holds while the completed illustration
 * is read and the build then restarts from its first scene, so the construction
 * repeats instead of settling. Leaving the viewport freezes the build where it
 * stands and resuming continues from the same scene.
 */
export function useArtifactSequence({
  steps,
  finalScene,
  active,
  reducedMotion,
  startDelayMs = 0,
  startIndex = 0,
}: UseArtifactSequenceOptions): ArtifactSequence {
  const lastIndex = Math.max(steps.length - 1, 0)
  const [state, setState] = useState<{ index: number | null; cycle: number }>({
    index: null,
    cycle: 0,
  })

  useEffect(() => {
    if (reducedMotion || !active || state.index !== null) {
      return
    }
    const timer = window.setTimeout(
      () =>
        setState((previous) =>
          previous.index === null ? { index: startIndex, cycle: previous.cycle } : previous,
        ),
      startDelayMs,
    )
    return () => window.clearTimeout(timer)
  }, [active, reducedMotion, startDelayMs, startIndex, state.index])

  useEffect(() => {
    if (reducedMotion || !active || state.index === null) {
      return
    }
    const step = steps[state.index]
    if (!step) {
      return
    }
    const timer = window.setTimeout(() => {
      setState((previous) => {
        if (previous.index === null) {
          return previous
        }
        const next = previous.index + 1
        return next > lastIndex
          ? { index: 0, cycle: previous.cycle + 1 }
          : { index: next, cycle: previous.cycle }
      })
    }, step.hold)
    return () => window.clearTimeout(timer)
  }, [active, lastIndex, reducedMotion, state.index, steps])

  if (reducedMotion) {
    return { scene: finalScene, cycle: state.cycle }
  }
  return { scene: steps[state.index ?? startIndex]?.scene ?? finalScene, cycle: state.cycle }
}
