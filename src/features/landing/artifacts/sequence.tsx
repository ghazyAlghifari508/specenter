import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

/** One frame of a scene timeline. */
export interface SequenceStep {
  /** Scene value rendered by the illustration. */
  readonly scene: number
  /** How long the scene holds before advancing, in ms. */
  readonly hold: number
  /**
   * Never freeze a pause on this step. Used for the brief blank/reset frames so
   * pausing always leaves a readable illustration on screen.
   */
  readonly barrier?: boolean
}

export interface ArtifactPlayback {
  readonly paused: boolean
  readonly reducedMotion: boolean
  /** The tab is foregrounded; each preview observes its own visibility. */
  readonly documentVisible: boolean
}

const ArtifactPlaybackContext = createContext<ArtifactPlayback>({
  paused: false,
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
  /** Frame shown while idle (offscreen, before first play) and under reduced motion. */
  readonly finalScene: number
  readonly active: boolean
  readonly paused: boolean
  readonly reducedMotion: boolean
  /** Staggers the four previews so they never reset in lockstep. */
  readonly startDelayMs?: number
  /** First step of the loop; defaults to the first step. */
  readonly startIndex?: number
}

/**
 * Scene timeline shared by the four previews. Each scene holds for a fixed
 * duration, then the next one runs; the loop restarts from the reset frame.
 * Pausing clears the pending advance and freezes the current frame, while the
 * idle state keeps the completed illustration on screen.
 */
export function useArtifactSequence({
  steps,
  finalScene,
  active,
  paused,
  reducedMotion,
  startDelayMs = 0,
  startIndex = 0,
}: UseArtifactSequenceOptions): number {
  const [index, setIndex] = useState<number | null>(null)

  useEffect(() => {
    if (reducedMotion || paused || !active || index !== null) {
      return
    }
    const timer = window.setTimeout(() => setIndex(startIndex), startDelayMs)
    return () => window.clearTimeout(timer)
  }, [active, index, paused, reducedMotion, startDelayMs, startIndex])

  useEffect(() => {
    if (reducedMotion || !active || index === null) {
      return
    }
    const step = steps[index]
    if (!step) {
      return
    }
    if (paused && !step.barrier) {
      return
    }
    const timer = window.setTimeout(() => {
      setIndex((current) => (current === null ? 0 : (current + 1) % steps.length))
    }, step.hold)
    return () => window.clearTimeout(timer)
  }, [active, index, paused, reducedMotion, steps])

  if (reducedMotion || index === null) {
    return finalScene
  }
  return steps[index]?.scene ?? finalScene
}
