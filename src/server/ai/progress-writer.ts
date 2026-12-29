import '@tanstack/react-start/server-only'

export const GENERATION_PROGRESS_WRITE_INTERVAL_MS = 400

export interface LatestProgressWriterOptions<T> {
  minIntervalMs?: number
  /**
   * Size of a snapshot. When provided, a snapshot smaller than the largest one
   * already accepted is ignored, so a repair attempt that restarts from the
   * first section never removes content the user can already read.
   */
  measure?: (value: T) => number
}

export interface LatestProgressWriter<T> {
  push(value: T): void
  flush(): Promise<void>
}

/**
 * Coalesces streamed snapshots into bounded, non-overlapping writes.
 *
 * `push` never waits for storage: the provider stream applies backpressure to
 * its consumer, so an awaited write would slow generation down. A trailing
 * timer guarantees that the newest received snapshot is written even when the
 * provider goes quiet, and `flush` persists it before a terminal transition.
 *
 * Progress is a preview. A failed write is dropped here (the persistence hook
 * reports it) and the next snapshot supersedes it.
 */
export function createLatestProgressWriter<T>(
  write: (value: T) => Promise<void>,
  {
    minIntervalMs = GENERATION_PROGRESS_WRITE_INTERVAL_MS,
    measure,
  }: LatestProgressWriterOptions<T> = {},
): LatestProgressWriter<T> {
  let pending: { value: T } | null = null
  let activeWrite: Promise<void> | null = null
  let timer: ReturnType<typeof setTimeout> | null = null
  let lastWriteAt: number | null = null
  let largest = -1

  const start = (): Promise<void> => {
    if (!pending) return Promise.resolve()
    const { value } = pending
    pending = null
    lastWriteAt = Date.now()
    activeWrite = write(value)
      .catch(() => undefined)
      .finally(() => {
        activeWrite = null
        schedule()
      })
    return activeWrite
  }

  const schedule = (): void => {
    if (!pending || activeWrite || timer) return
    const wait = lastWriteAt === null ? 0 : lastWriteAt + minIntervalMs - Date.now()
    if (wait <= 0) {
      void start()
      return
    }
    timer = setTimeout(() => {
      timer = null
      void start()
    }, wait)
  }

  return {
    push(value) {
      if (measure) {
        const size = measure(value)
        if (size < largest) return
        largest = size
      }
      pending = { value }
      schedule()
    },
    async flush() {
      while (activeWrite || pending) {
        if (timer) {
          clearTimeout(timer)
          timer = null
        }
        await (activeWrite ?? start())
      }
    },
  }
}
