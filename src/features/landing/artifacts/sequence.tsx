import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

/** One frame of a scene timeline. */
export interface SequenceStep {
  /** Scene value rendered by the illustration. */
  readonly scene: number
  /** How long the scene holds before advancing, in ms. */
  readonly hold: number
}

export interface ArtifactPlayback {
  /** Continuous illustration motion is stopped while true. */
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
  /** Frame shown under reduced motion, where the build never plays. */
  readonly finalScene: number
  readonly active: boolean
  readonly reducedMotion: boolean
  /** Staggers the four previews so they never start in lockstep. */
  readonly startDelayMs?: number
  /** First step of the build; defaults to the first step. */
  readonly startIndex?: number
}

/**
 * Scene timeline shared by the previews. Each scene holds for a fixed duration,
 * then the next one runs; reaching the final scene settles there instead of
 * restarting, so a completed illustration is never cleared back to an empty
 * frame. Leaving the viewport freezes the build where it stands.
 */
export function useArtifactSequence({
  steps,
  finalScene,
  active,
  reducedMotion,
  startDelayMs = 0,
  startIndex = 0,
}: UseArtifactSequenceOptions): number {
  const lastIndex = Math.max(steps.length - 1, 0)
  const [index, setIndex] = useState<number | null>(null)

  useEffect(() => {
    if (reducedMotion || !active || index !== null) {
      return
    }
    const timer = window.setTimeout(() => setIndex(startIndex), startDelayMs)
    return () => window.clearTimeout(timer)
  }, [active, index, reducedMotion, startDelayMs, startIndex])

  useEffect(() => {
    if (reducedMotion || !active || index === null || index >= lastIndex) {
      return
    }
    const step = steps[index]
    if (!step) {
      return
    }
    const timer = window.setTimeout(() => {
      setIndex((current) => (current === null ? lastIndex : Math.min(current + 1, lastIndex)))
    }, step.hold)
    return () => window.clearTimeout(timer)
  }, [active, index, lastIndex, reducedMotion, steps])

  if (reducedMotion) {
    return finalScene
  }
  return steps[index ?? startIndex]?.scene ?? finalScene
}
