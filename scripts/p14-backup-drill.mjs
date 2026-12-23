#!/usr/bin/env node
/**
 * P14 backup/restore drill.
 *
 * Creates two disposable databases on the configured PostgreSQL server:
 *   specenter_p14_drill_source
 *   specenter_p14_drill_restore
 * Applies the complete migration chain to the source, seeds representative
 * canonical records, produces a real pg_dump backup, restores it into the
 * second database, verifies schema/data/migration state and an application
 * database read path, then drops only those two drill databases.
 *
 * Safety: refuses to run if either drill database already exists (so it can
 * never drop a database it did not create) and never touches DATABASE_URL's
 * own database.
 */

import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'
import { loadProjectEnv } from './lib/load-env.mjs'
import { parseDatabaseUrl } from './lib/pg-connection.mjs'

const SOURCE_DB = 'specenter_p14_drill_source'
const RESTORE_DB = 'specenter_p14_drill_restore'
const DRILL_PREFIX = 'specenter_p14_drill_'

const rootDir = resolve(import.meta.dirname, '..')
loadProjectEnv(rootDir)

const databaseUrl = process.env.DATABASE_URL
if (!databaseUrl) {
  console.error('DATABASE_URL is not set. Configure it in .env.local or the environment.')
  process.exit(1)
}

const server = parseDatabaseUrl(databaseUrl)
if (server.database === SOURCE_DB || server.database === RESTORE_DB) {
  console.error('Configured DATABASE_URL already points at a drill database. Refusing to run.')
  process.exit(1)
}

const drillDir = resolve(rootDir, 'backups', `p14-drill-${Date.now()}`)
mkdirSync(drillDir, { recursive: true })

const sourceUrl = new URL(databaseUrl)
sourceUrl.pathname = `/${SOURCE_DB}`
const restoreUrl = new URL(databaseUrl)
restoreUrl.pathname = `/${RESTORE_DB}`

const { default: pg } = await import('pg')
const maintenance = new pg.Client({
  host: server.host,
  port: Number(server.port),
  user: server.user,
  password: server.password,
  database: 'postgres',
})
await maintenance.connect()

let sourceCreated = false
let restoreCreated = false
let failed = false

async function assertDrillDatabasesAbsent() {
  const existing = await maintenance.query(
    'SELECT datname FROM pg_database WHERE datname = ANY($1)',
    [[SOURCE_DB, RESTORE_DB]],
  )
  if (existing.rowCount > 0) {
    throw new Error(
      `Drill database already exists (${existing.rows
        .map((row) => row.datname)
        .join(', ')}). Refusing to touch an existing database.`,
    )
  }
}

function runStep(label, command, args, env = {}) {
  process.stdout.write(`${label} ... `)
  const result = spawnSync(command, args, {
    cwd: rootDir,
    env: { ...process.env, ...env },
    encoding: 'utf8',
    windowsHide: true,
  })
  if (result.status !== 0) {
    process.stdout.write('FAIL\n')
    console.error((result.stderr ?? '').trim().split('\n').slice(-8).join('\n'))
    throw new Error(`${label} failed with exit code ${result.status}`)
  }
  process.stdout.write('PASS\n')
  return result
}

async function snapshot(client) {
  const tables = await client.query(
    "SELECT count(*)::int AS count FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'",
  )
  const foreignKeys = await client.query(
    "SELECT count(*)::int AS count FROM pg_constraint c JOIN pg_namespace n ON n.oid = c.connamespace WHERE c.contype = 'f' AND n.nspname = 'public'",
  )
  const indexes = await client.query(
    "SELECT count(*)::int AS count FROM pg_indexes WHERE schemaname = 'public'",
  )
  const migrations = await client.query(
    'SELECT count(*)::int AS count FROM drizzle.__drizzle_migrations',
  )
  return {
    tables: tables.rows[0].count,
    foreignKeys: foreignKeys.rows[0].count,
    indexes: indexes.rows[0].count,
    migrations: migrations.rows[0].count,
  }
}

try {
  await assertDrillDatabasesAbsent()

  await maintenance.query(`CREATE DATABASE "${SOURCE_DB}"`)
  sourceCreated = true
  await maintenance.query(`CREATE DATABASE "${RESTORE_DB}"`)
  restoreCreated = true

  runStep('Apply complete migration chain to source', process.execPath, ['scripts/migrate.mjs'], {
    DATABASE_URL: sourceUrl.toString(),
  })
  runStep('Re-run migration chain (must be a no-op)', process.execPath, ['scripts/migrate.mjs'], {
    DATABASE_URL: sourceUrl.toString(),
  })

  const sourceClient = new pg.Client({
    host: server.host,
    port: Number(server.port),
    user: server.user,
    password: server.password,
    database: SOURCE_DB,
  })
  await sourceClient.connect()
  await sourceClient.query(`
    INSERT INTO "user" (id, name, email) VALUES ('p14-drill-user', 'P14 Drill', 'p14-drill@example.test');
    INSERT INTO "accounts" (id, user_id, full_name)
      VALUES ('11111111-1111-4111-8111-111111111111', 'p14-drill-user', 'P14 Drill Account');
    INSERT INTO "onboarding_preferences" (account_id, preferences)
      VALUES ('11111111-1111-4111-8111-111111111111', '{"role":"engineer"}'::jsonb);
    INSERT INTO "projects" (id, owner_id, name, description)
      VALUES ('p14-drill-project', '11111111-1111-4111-8111-111111111111', 'Drill Project', 'Representative canonical record');
  `)
  const sourceSnapshot = await snapshot(sourceClient)

  runStep(
    'Create real backup artifact',
    process.execPath,
    ['scripts/backup-db.mjs', '--out', drillDir, '--label', 'drill'],
    { DATABASE_URL: sourceUrl.toString() },
  )

  const dumpFiles = readdirSync(drillDir).filter((name) => name.endsWith('.dump'))
  if (dumpFiles.length !== 1) {
    throw new Error(`Expected exactly one dump artifact, found ${dumpFiles.length}`)
  }
  const dumpPath = resolve(drillDir, dumpFiles[0])

  runStep('Restore backup into separate database', process.execPath, [
    'scripts/restore-db.mjs',
    '--file',
    dumpPath,
    '--target',
    restoreUrl.toString(),
    '--yes',
  ])

  const restoreClient = new pg.Client({
    host: server.host,
    port: Number(server.port),
    user: server.user,
    password: server.password,
    database: RESTORE_DB,
  })
  await restoreClient.connect()

  const restoredSnapshot = await snapshot(restoreClient)
  const project = await restoreClient.query(
    "SELECT id, owner_id::text AS owner_id, name, description FROM projects WHERE id = 'p14-drill-project'",
  )
  const owner = await restoreClient.query(
    'SELECT a.id::text AS id, u.email FROM accounts a JOIN "user" u ON u.id = a.user_id WHERE a.id = \'11111111-1111-4111-8111-111111111111\'',
  )
  const preferences = await restoreClient.query('SELECT preferences FROM onboarding_preferences')

  console.log(`Schema/state source:   ${JSON.stringify(sourceSnapshot)}`)
  console.log(`Schema/state restored: ${JSON.stringify(restoredSnapshot)}`)

  const schemaMatches = JSON.stringify(sourceSnapshot) === JSON.stringify(restoredSnapshot)
  const dataMatches =
    project.rowCount === 1 &&
    project.rows[0].owner_id === '11111111-1111-4111-8111-111111111111' &&
    project.rows[0].name === 'Drill Project' &&
    owner.rowCount === 1 &&
    owner.rows[0].email === 'p14-drill@example.test' &&
    preferences.rowCount === 1 &&
    preferences.rows[0].preferences?.role === 'engineer'

  console.log(`Schema, constraints, indexes and migration state preserved: ${schemaMatches}`)
  console.log(`Representative data and ownership relationships preserved: ${dataMatches}`)

  await restoreClient.end()
  await sourceClient.end()

  if (!schemaMatches || !dataMatches) {
    throw new Error('Restored database did not match the source evidence')
  }

  runStep(
    'Verify application database read path against the restored database',
    process.execPath,
    ['scripts/verify-db.mjs'],
    { DATABASE_URL: restoreUrl.toString() },
  )
} catch (error) {
  failed = true
  console.error(`Drill failed: ${error.message}`)
} finally {
  try {
    if (restoreCreated) {
      await maintenance.query(`DROP DATABASE IF EXISTS "${RESTORE_DB}" WITH (FORCE)`)
    }
    if (sourceCreated) {
      await maintenance.query(`DROP DATABASE IF EXISTS "${SOURCE_DB}" WITH (FORCE)`)
    }
    await maintenance.end()
    if (existsSync(drillDir)) {
      rmSync(drillDir, { recursive: true, force: true })
    }
    console.log(`Cleaned up drill-owned databases (${DRILL_PREFIX}*) and backup artifacts.`)
  } catch (cleanupError) {
    failed = true
    console.error(`Cleanup failed: ${cleanupError.message}`)
  }
}

process.exit(failed ? 1 : 0)
