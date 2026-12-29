import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createLatestProgressWriter } from '@/server/ai/progress-writer'

describe('latest-wins generation progress writer', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-29T00:00:00.000Z'))
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('writes the first snapshot immediately and coalesces a burst into its newest value', async () => {
    const writes: string[] = []
    const writer = createLatestProgressWriter<string>(
      async (value) => {
        writes.push(value)
      },
      { minIntervalMs: 100 },
    )
    writer.push('a')
    await vi.advanceTimersByTimeAsync(0)
    expect(writes).toEqual(['a'])
    writer.push('ab')
    writer.push('abc')
    await vi.advanceTimersByTimeAsync(99)
    expect(writes).toEqual(['a'])
    // The provider stays silent afterwards; the received content still lands.
    await vi.advanceTimersByTimeAsync(1)
    expect(writes).toEqual(['a', 'abc'])
  })

  it('never makes the producer wait for a slow write and never overlaps writes', async () => {
    let release: (() => void) | undefined
    let concurrent = 0
    let maxConcurrent = 0
    const writes: number[] = []
    const writer = createLatestProgressWriter<number>(
      async (value) => {
        concurrent += 1
        maxConcurrent = Math.max(maxConcurrent, concurrent)
        writes.push(value)
        if (value === 1) await new Promise<void>((resolve) => (release = resolve))
        concurrent -= 1
      },
      { minIntervalMs: 10 },
    )
    expect(writer.push(1)).toBeUndefined()
    writer.push(2)
    writer.push(3)
    await vi.advanceTimersByTimeAsync(500)
    expect(writes).toEqual([1])
    release?.()
    await vi.advanceTimersByTimeAsync(10)
    expect(writes).toEqual([1, 3])
    expect(maxConcurrent).toBe(1)
  })

  it('flushes the newest pending snapshot exactly once and leaves no timer behind', async () => {
    const writes: string[] = []
    const writer = createLatestProgressWriter<string>(
      async (value) => {
        writes.push(value)
      },
      { minIntervalMs: 1_000 },
    )
    writer.push('first')
    writer.push('last')
    await writer.flush()
    expect(writes).toEqual(['first', 'last'])
    await vi.advanceTimersByTimeAsync(5_000)
    expect(writes).toEqual(['first', 'last'])
    expect(vi.getTimerCount()).toBe(0)
  })

  it('keeps the most complete snapshot while a repair attempt restarts from the beginning', async () => {
    const writes: string[] = []
    const writer = createLatestProgressWriter<string>(
      async (value) => {
        writes.push(value)
      },
      { minIntervalMs: 0, measure: (value) => value.length },
    )
    writer.push('one two three')
    await vi.advanceTimersByTimeAsync(0)
    writer.push('one')
    writer.push('one two')
    await vi.advanceTimersByTimeAsync(10)
    expect(writes).toEqual(['one two three'])
    writer.push('one two three four')
    await writer.flush()
    expect(writes).toEqual(['one two three', 'one two three four'])
  })

  it('keeps accepting snapshots after a failed write', async () => {
    const writes: string[] = []
    const writer = createLatestProgressWriter<string>(
      async (value) => {
        if (value === 'bad') throw new Error('storage unavailable')
        writes.push(value)
      },
      { minIntervalMs: 10 },
    )
    writer.push('bad')
    await vi.advanceTimersByTimeAsync(10)
    writer.push('good')
    await writer.flush()
    expect(writes).toEqual(['good'])
  })
})
