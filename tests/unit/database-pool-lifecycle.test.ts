import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const created: FakePool[] = []

class FakePool {
  readonly id: number
  ended = false
  endCalls = 0
  end = vi.fn(async () => {
    this.endCalls += 1
    this.ended = true
  })
  on = vi.fn(() => this)
  query = vi.fn()

  constructor() {
    this.id = created.length + 1
    created.push(this)
  }
}

vi.mock('pg', () => ({ Pool: FakePool }))

const GLOBAL_KEY = '__specenter_db_pool__'

function resetGlobalCache() {
  delete (globalThis as Record<string, unknown>)[GLOBAL_KEY]
}

describe('database pool lifecycle', () => {
  beforeEach(() => {
    created.length = 0
    resetGlobalCache()
  })

  afterEach(() => {
    resetGlobalCache()
    vi.resetModules()
  })

  it('reuses one shared pool instance across repeated getPool() calls', async () => {
    const { getPool } = await import('@/db/pool')

    const first = getPool()
    const second = getPool()

    expect(second).toBe(first)
    expect(created).toHaveLength(1)
  })

  it('ends the pool exactly once even when the global cache still references it', async () => {
    const { getPool, closePool } = await import('@/db/pool')

    const pool = getPool()
    await closePool()

    expect((pool as unknown as FakePool).endCalls).toBe(1)
    expect((globalThis as Record<string, unknown>)[GLOBAL_KEY]).toBeUndefined()
  })

  it('is idempotent across repeated sequential shutdown calls', async () => {
    const { getPool, closePool } = await import('@/db/pool')
    const pool = getPool() as unknown as FakePool

    await closePool()
    await closePool()
    await closePool()

    expect(pool.endCalls).toBe(1)
    expect(created).toHaveLength(1)
  })

  it('serializes concurrent shutdown calls so the same pool ends once', async () => {
    const { getPool, closePool } = await import('@/db/pool')
    const pool = getPool() as unknown as FakePool

    await Promise.all([closePool(), closePool(), closePool()])

    expect(pool.endCalls).toBe(1)
  })

  it('creates a fresh pool after shutdown (reinitialization)', async () => {
    const { getPool, closePool } = await import('@/db/pool')

    const first = getPool() as unknown as FakePool
    await closePool()
    const second = getPool() as unknown as FakePool

    expect(second).not.toBe(first)
    expect(first.ended).toBe(true)
    expect(second.ended).toBe(false)
    expect(created).toHaveLength(2)
  })

  it('closes a pool cached by another module instance exactly once', async () => {
    const firstModule = await import('@/db/pool')
    const cached = firstModule.getPool() as unknown as FakePool

    // Simulate HMR re-evaluation: fresh module scope, same globalThis cache.
    vi.resetModules()
    const secondModule = await import('@/db/pool')

    const reused = secondModule.getPool() as unknown as FakePool
    expect(reused).toBe(cached)

    await secondModule.closePool()
    expect(cached.endCalls).toBe(1)
    expect((globalThis as Record<string, unknown>)[GLOBAL_KEY]).toBeUndefined()
  })

  it('closeDatabase releases the shared query boundary so a new one is created', async () => {
    const { getDatabase, closeDatabase } = await import('@/db')
    const { getPool } = await import('@/db/pool')

    const db1 = getDatabase()
    const pool1 = getPool() as unknown as FakePool

    await closeDatabase()

    const db2 = getDatabase()
    const pool2 = getPool() as unknown as FakePool

    expect(db2).not.toBe(db1)
    expect(pool2).not.toBe(pool1)
    expect(pool1.endCalls).toBe(1)
  })
})
