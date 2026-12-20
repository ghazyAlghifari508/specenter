// @vitest-environment node
/**
 * Database integration verification.
 *
 * These tests exercise the actual application database boundary (getPool,
 * getDatabase, closeDatabase) against the configured real PostgreSQL
 * instance. They require DATABASE_URL to be set in .env.local.
 *
 * Skipped automatically when no DATABASE_URL is available.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { sql } from 'drizzle-orm'

const HAS_DATABASE = !!process.env.DATABASE_URL

describe.runIf(HAS_DATABASE)('Application Database Boundary', () => {
  beforeAll(() => {
    // Ensure clean state: close any lingering pool from previous tests
    // that may have been created during module import.
  })

  afterAll(async () => {
    const { closeDatabase } = await import('@/db')
    await closeDatabase()
  })

  it('getPool returns a Pool instance', async () => {
    const { getPool } = await import('@/db/pool')
    const p = getPool()
    expect(p).toBeDefined()
    expect(typeof p.query).toBe('function')
  })

  it('getPool returns the same shared instance on repeated calls', async () => {
    const { getPool } = await import('@/db/pool')
    const p1 = getPool()
    const p2 = getPool()
    expect(p1).toBe(p2)
  })

  it('getDatabase executes a real PostgreSQL query', async () => {
    const { getDatabase } = await import('@/db')
    const db = getDatabase()
    const result = await db.execute(sql`SELECT 1 AS app_boundary`)
    expect(result).toBeDefined()
  })

  it('getDatabase returns the same shared instance', async () => {
    const { getDatabase } = await import('@/db')
    const d1 = getDatabase()
    const d2 = getDatabase()
    expect(d1).toBe(d2)
  })

  it('transactions work through the application database', async () => {
    const { getDatabase } = await import('@/db')
    const db = getDatabase()
    let committed = false
    await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT 1 AS app_tx`)
      committed = true
    })
    expect(committed).toBe(true)
  })

  it('closeDatabase and reinitialization work', async () => {
    const { getDatabase, closeDatabase } = await import('@/db')
    const { sql } = await import('drizzle-orm')

    // Close the database
    await closeDatabase()

    // Verify that a subsequent call reinitializes
    const db = getDatabase()
    const result = await db.execute(sql`SELECT 1 AS reinit`)
    expect(result).toBeDefined()
  })

  it('pool shutdown is idempotent (repeated close is safe)', async () => {
    const { closeDatabase } = await import('@/db')
    // First close
    await closeDatabase()
    // Second close — should not throw
    await closeDatabase()
    // Third close — should not throw
    await closeDatabase()
  })

  it('database access works after close and reinit cycle', async () => {
    const { getDatabase, closeDatabase } = await import('@/db')
    // Close
    await closeDatabase()
    // Reinit
    const db1 = getDatabase()
    await db1.execute(sql`SELECT 1 AS cycle_1`)
    // Close again
    await closeDatabase()
    // Reinit again
    const db2 = getDatabase()
    await db2.execute(sql`SELECT 1 AS cycle_2`)
    expect(db1).not.toBe(db2)
  })
})
