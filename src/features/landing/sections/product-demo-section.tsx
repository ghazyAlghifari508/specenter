import { useCallback, useEffect, useRef, useState } from 'react'
import { Pause, Play, RotateCcw } from 'lucide-react'
import { PublicContainer } from '@/components/layout/public/public-container'
import { useInView } from '@/features/landing/lib/use-in-view'
import { usePrefersReducedMotion } from '@/features/landing/lib/use-prefers-reduced-motion'

const POSTER_SRC = '/videos/workspace-walkthrough-poster.jpg'
const MP4_SRC = '/videos/workspace-walkthrough.mp4'
const WEBM_SRC = '/videos/workspace-walkthrough.webm'

function formatTimecode(totalSeconds: number): string {
  const safe = Number.isFinite(totalSeconds) ? Math.max(0, Math.floor(totalSeconds)) : 0
  const minutes = Math.floor(safe / 60)
  const seconds = safe % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

/**
 * Product walkthrough stage.
 *
 * Plays the recorded Specenter workspace (`recording/scenes` → `public/videos`)
 * with real product UI, real cursor movement and selective zoom. Autoplay is
 * muted, inline and paused whenever the stage leaves the viewport; reduced-motion
 * users get the poster with an explicit play control.
 */
export function ProductDemoSection() {
  const prefersReducedMotion = usePrefersReducedMotion()
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const { ref: stageRef, inView } = useInView<HTMLDivElement>({
    threshold: 0.35,
    triggerOnce: false,
    fallbackInView: true,
  })

  const [isPlaying, setIsPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)

  const play = useCallback(async () => {
    const video = videoRef.current
    if (!video) {
      return
    }
    try {
      await video.play()
    } catch {
      // Autoplay refused: the poster and the play control stay available.
    }
  }, [])

  const pause = useCallback(() => {
    videoRef.current?.pause()
  }, [])

  useEffect(() => {
    const video = videoRef.current
    if (!video) {
      return
    }

    if (!inView || prefersReducedMotion) {
      video.pause()
      return
    }

    void play()
  }, [inView, play, prefersReducedMotion])

  useEffect(() => {
    if (typeof document === 'undefined') {
      return
    }
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        videoRef.current?.pause()
      }
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => document.removeEventListener('visibilitychange', onVisibilityChange)
  }, [])

  const handleTogglePlayback = () => {
    const video = videoRef.current
    if (!video) {
      return
    }
    if (video.paused) {
      void play()
    } else {
      pause()
    }
  }

  const handleReplay = () => {
    const video = videoRef.current
    if (!video) {
      return
    }
    video.currentTime = 0
    void play()
  }

  const progressPercent = duration > 0 ? Math.min((currentTime / duration) * 100, 100) : 0

  return (
    <section
      aria-labelledby="product-demo-heading"
      className="bg-background pb-14 md:pb-16 lg:pb-24"
    >
      <PublicContainer>
        <h2 id="product-demo-heading" className="sr-only">
          Specenter workspace walkthrough
        </h2>

        <div
          ref={stageRef}
          data-testid="product-demo-stage"
          className="rounded-[16px] border border-[var(--dark-surface-3)] bg-[var(--dark-surface)] p-3 shadow-[var(--shadow-video-stage)] sm:p-4 md:p-6"
        >
          <div className="relative overflow-hidden rounded-[10px] bg-[var(--dark-surface-2)]">
            <video
              ref={videoRef}
              data-testid="workspace-walkthrough-video"
              className="block aspect-video w-full bg-[var(--dark-surface-2)] object-cover"
              poster={POSTER_SRC}
              muted
              loop
              playsInline
              preload="metadata"
              aria-label="Recorded Specenter workspace walkthrough: describe an idea, choose a stack, shape features, review an AI revision, and export the plan"
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
              onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
              onLoadedMetadata={(event) => setDuration(event.currentTarget.duration)}
            >
              <source src={WEBM_SRC} type="video/webm" />
              <source src={MP4_SRC} type="video/mp4" />
            </video>
          </div>

          <div className="mt-3 flex flex-col gap-3 sm:mt-4 sm:flex-row sm:items-center sm:gap-4">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleTogglePlayback}
                aria-label={isPlaying ? 'Pause walkthrough' : 'Play walkthrough'}
                aria-pressed={isPlaying}
                className="inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--dark-surface-3)] bg-[var(--dark-surface-2)] text-white transition-colors hover:bg-[var(--dark-surface-3)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                {isPlaying ? (
                  <Pause className="size-4" aria-hidden="true" />
                ) : (
                  <Play className="size-4 translate-x-[1px]" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                onClick={handleReplay}
                aria-label="Replay walkthrough"
                className="inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#B9B9B9] transition-colors hover:bg-[var(--dark-surface-2)] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                <RotateCcw className="size-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex min-w-0 flex-1 items-center gap-3">
              <span
                data-testid="demo-current-time"
                className="font-mono text-[12px] tabular-nums text-[#B9B9B9]"
              >
                {formatTimecode(currentTime)}
              </span>

              <div
                className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-[var(--dark-surface-3)]"
                role="presentation"
              >
                <div
                  className="h-full rounded-full bg-accent transition-[width] duration-200 motion-reduce:transition-none"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>

              <span className="font-mono text-[12px] tabular-nums text-[#B9B9B9]">
                {formatTimecode(duration)}
              </span>
            </div>

            <p className="hidden shrink-0 text-[12px] text-[#B9B9B9] sm:block">
              Recorded in the Specenter workspace
            </p>
          </div>
        </div>
      </PublicContainer>
    </section>
  )
}
