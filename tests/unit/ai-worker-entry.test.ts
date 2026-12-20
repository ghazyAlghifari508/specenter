import { afterEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  startAiWorker: vi.fn(),
  closeDatabase: vi.fn(async () => undefined),
}))

vi.mock('@/server/ai/worker-runtime', () => ({
  startAiWorker: mocks.startAiWorker,
}))

vi.mock('@/db', () => ({
  closeDatabase: mocks.closeDatabase,
}))

import { runWorkerMain } from '@/server/ai/worker-entry'

describe('AI worker process lifecycle', () => {
  const originalExitCode = process.exitCode

  afterEach(() => {
    process.exitCode = originalExitCode
    mocks.startAiWorker.mockReset()
    mocks.closeDatabase.mockClear()
  })

  it('stops the worker and closes the database once on SIGTERM', async () => {
    const stop = vi.fn(async () => undefined)
    mocks.startAiWorker.mockResolvedValueOnce({ stop, queueName: 'ai-operation-execute' })
    const initialTermListeners = process.listenerCount('SIGTERM')
    const run = runWorkerMain()

    await vi.waitFor(() =>
      expect(process.listenerCount('SIGTERM')).toBeGreaterThan(initialTermListeners),
    )
    process.emit('SIGTERM')
    await run

    expect(stop).toHaveBeenCalledTimes(1)
    expect(mocks.closeDatabase).toHaveBeenCalledTimes(1)
  })

  it('sets a failing exit code and closes the database when startup fails', async () => {
    mocks.startAiWorker.mockRejectedValueOnce(new Error('startup failed'))

    await runWorkerMain()

    expect(mocks.closeDatabase).toHaveBeenCalledTimes(1)
    expect(process.exitCode).toBe(1)
  })
})
