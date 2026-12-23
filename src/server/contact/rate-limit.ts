import '@tanstack/react-start/server-only'

/**
 * Bounded, process-local fixed-window rate limiter.
 *
 * This is operational abuse protection for a single deployment (one web
 * process). It is deliberately NOT a distributed limiter: with several web
 * instances each process keeps its own window. Redis is not introduced for
 * speculative scale. See docs/backend/security.md.
 */
export interface FixedWindowRateLimitResult {
  allowed: boolean
  remaining: number
  /** Milliseconds until the current window resets (0 when allowed). */
  retryAfterMs: number
}

export interface FixedWindowRateLimiter {
  consume(key: string): FixedWindowRateLimitResult
}

export interface FixedWindowRateLimiterOptions {
  windowMs: number
  max: number
  now?: () => number
  /** Upper bound on tracked keys so hostile traffic cannot grow memory. */
  maxKeys?: number
}

interface WindowEntry {
  windowStart: number
  count: number
}

export function createFixedWindowRateLimiter(
  options: FixedWindowRateLimiterOptions,
): FixedWindowRateLimiter {
  const { windowMs, max } = options
  if (!Number.isFinite(windowMs) || windowMs <= 0) {
    throw new Error('Rate limit windowMs must be a positive number')
  }
  if (!Number.isInteger(max) || max <= 0) {
    throw new Error('Rate limit max must be a positive integer')
  }

  const now = options.now ?? Date.now
  const maxKeys = options.maxKeys ?? 10_000
  const windows = new Map<string, WindowEntry>()

  const evict = (currentTime: number) => {
    for (const [key, entry] of windows) {
      if (currentTime - entry.windowStart >= windowMs) {
        windows.delete(key)
      }
    }
    while (windows.size > maxKeys) {
      const oldest = windows.keys().next()
      if (oldest.done) break
      windows.delete(oldest.value)
    }
  }

  return {
    consume(key: string): FixedWindowRateLimitResult {
      const currentTime = now()
      const existing = windows.get(key)

      if (!existing || currentTime - existing.windowStart >= windowMs) {
        if (windows.size >= maxKeys) {
          evict(currentTime)
        }
        windows.set(key, { windowStart: currentTime, count: 1 })
        return { allowed: true, remaining: max - 1, retryAfterMs: 0 }
      }

      if (existing.count >= max) {
        return {
          allowed: false,
          remaining: 0,
          retryAfterMs: Math.max(0, windowMs - (currentTime - existing.windowStart)),
        }
      }

      existing.count += 1
      return { allowed: true, remaining: max - existing.count, retryAfterMs: 0 }
    },
  }
}
