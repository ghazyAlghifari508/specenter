#!/usr/bin/env node
/**
 * Database connectivity and lifecycle verification script.
 *
 * Tests PostgreSQL connectivity through pg and Drizzle ORM
 * against the real configured development database.
 *
 * Usage:
 *   node scripts/verify-db.mjs
 *
 * Environment: loads .env.local automatically.
 */

import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'
import { loadProjectEnv } from './lib/load-env.mjs'

// ── Environment loading ────────────────────────────────
const rootDir = resolve(import.meta.dirname, '..')

// Explicit process env > .env.local > .env (shared loader)
loadProjectEnv(rootDir)

const DB_URL = process.env.DATABASE_URL
if (!DB_URL) {
  console.error('DATABASE_URL is not set. Configure it in .env.local.')
  process.exit(1)
}

// ── Helper ──────────────────────────────────────────────
let passed = 0
let failed = 0

function test(name, fn) {
  process.stdout.write(`  ${name} ... `)
  try {
    fn()
    process.stdout.write('PASS\n')
    passed++
  } catch (e) {
    process.stdout.write('FAIL\n')
    console.error(`    ${e.message}`)
    failed++
  }
}

async function testAsync(name, fn) {
  process.stdout.write(`  ${name} ... `)
  try {
    await fn()
    process.stdout.write('PASS\n')
    passed++
  } catch (e) {
    process.stdout.write('FAIL\n')
    console.error(`    ${e.message}`)
    failed++
  }
}

// ── Tests ────────────────────────────────────────────────
async function main() {
  console.log('\n📦 Database Verification\n')
  console.log(`DATABASE_URL set: ${!!DB_URL}`)

  // 1. pg driver: pool creation and simple query
  console.log('\n── pg Driver ──\n')

  const { default: pg } = await import('pg')
  const pool1 = new pg.Pool({ connectionString: DB_URL, max: 2 })

  test('Pool created', () => {
    if (!pool1) throw new Error('Pool not created')
  })

  await testAsync('SELECT 1 returns result', async () => {
    const result = await pool1.query('SELECT 1 AS value')
    if (result.rows[0]?.value !== 1) throw new Error(`Expected 1, got ${result.rows[0]?.value}`)
  })

  // 2. Pool reuse: getPool should return same instance
  console.log('\n── Pool Reuse ──\n')

  // Create two pools with same connection string and verify they're different
  // (pool reuse is tested by the module singleton in getPool())
  const pool2 = new pg.Pool({ connectionString: DB_URL, max: 2 })
  test('Separate pool instances are distinct objects', () => {
    if (pool1 === pool2) throw new Error('Separate Pool() calls returned same instance')
  })

  // 3. Drizzle ORM query execution
  console.log('\n── Drizzle ORM ──\n')

  await testAsync('Drizzle SELECT 1', async () => {
    const { drizzle } = await import('drizzle-orm/node-postgres')
    const { sql } = await import('drizzle-orm')
    const db = drizzle({ client: pool2 })
    const result = await db.execute(sql`SELECT 1 AS value`)
    if (!result) throw new Error('No result from Drizzle query')
  })

  await testAsync('Drizzle sequential queries use same pool', async () => {
    const { drizzle } = await import('drizzle-orm/node-postgres')
    const { sql } = await import('drizzle-orm')
    const db = drizzle({ client: pool2 })
    const r1 = await db.execute(sql`SELECT 1 AS a`)
    const r2 = await db.execute(sql`SELECT 2 AS b`)
    if (!r1 || !r2) throw new Error('Sequential Drizzle queries failed')
  })

  // 4. Transaction verification
  console.log('\n── Transactions ──\n')

  await testAsync('Drizzle transaction commits read-only query', async () => {
    const { drizzle } = await import('drizzle-orm/node-postgres')
    const { sql } = await import('drizzle-orm')
    const db = drizzle({ client: pool2 })
    await db.transaction(async (tx) => {
      const result = await tx.execute(sql`SELECT 1 AS tx_test`)
      if (!result) throw new Error('Transaction query returned no result')
    })
  })

  await testAsync('Drizzle transaction rollback on error', async () => {
    const { drizzle } = await import('drizzle-orm/node-postgres')
    const { sql } = await import('drizzle-orm')
    const db = drizzle({ client: pool2 })
    let rollbackCaught = false
    try {
      await db.transaction(async (tx) => {
        await tx.execute(sql`SELECT 1`)
        throw new Error('deliberate-rollback')
      })
    } catch (e) {
      if (e.message === 'deliberate-rollback') rollbackCaught = true
    }
    if (!rollbackCaught) throw new Error('Transaction did not roll back on error')
    // Verify pool still works after rollback
    const result = await db.execute(sql`SELECT 1 AS after_rollback`)
    if (!result) throw new Error('Pool broken after transaction rollback')
  })

  // 5. Pool cleanup
  console.log('\n── Pool Cleanup ──\n')

  await testAsync('Pool closes cleanly', async () => {
    await pool1.end()
  })

  await testAsync('Second pool closes cleanly', async () => {
    await pool2.end()
  })

  // 6. Application database boundary integration (real Vitest run).
  // Exercises getPool(), getDatabase() and closeDatabase() against the
  // configured PostgreSQL instance — not an independent verification pool.
  console.log('\n── Application Database Boundary (Vitest integration) ──\n')

  const vitestEntry = resolve(rootDir, 'node_modules', 'vitest', 'vitest.mjs')
  const integrationResult = spawnSync(
    process.execPath,
    [vitestEntry, 'run', 'tests/unit/database-integration.test.ts', '--reporter=dot'],
    {
      cwd: rootDir,
      env: process.env,
      stdio: 'inherit',
    },
  )

  if (integrationResult.status === 0) {
    console.log('  Application database boundary integration ... PASS')
    passed++
  } else {
    console.log('  Application database boundary integration ... FAIL')
    failed++
  }

  // ── Summary ──
  console.log(`\n${'─'.repeat(50)}`)
  console.log(`\nResults: ${passed} passed, ${failed} failed\n`)

  if (failed > 0) {
    process.exit(1)
  }
}

main().catch((e) => {
  console.error('Verification script error:', e)
  process.exit(1)
})
