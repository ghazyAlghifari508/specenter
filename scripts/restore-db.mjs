#!/usr/bin/env node
/**
 * PostgreSQL restore.
 *
 * Usage:
 *   node scripts/restore-db.mjs --file <backup.dump> --target <postgres-url> [--yes]
 *
 * Safety rules:
 * - The target must be supplied explicitly; it is never inferred.
 * - Restoring over the configured DATABASE_URL is refused.
 * - --yes is required for non-interactive execution.
 * - Credentials are passed through PGPASSWORD and never printed.
 */

import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { loadProjectEnv } from './lib/load-env.mjs'
import { parseDatabaseUrl, redactSecrets, resolvePgBinary } from './lib/pg-connection.mjs'

const rootDir = resolve(import.meta.dirname, '..')
loadProjectEnv(rootDir)

const args = process.argv.slice(2)
function readOption(name) {
  const index = args.indexOf(name)
  return index >= 0 ? args[index + 1] : undefined
}

const backupFile = readOption('--file')
const targetUrl = readOption('--target')
const confirmed = args.includes('--yes')

if (!backupFile || !targetUrl) {
  console.error(
    'Usage: node scripts/restore-db.mjs --file <backup.dump> --target <postgres-url> [--yes]',
  )
  process.exit(1)
}

const resolvedBackup = resolve(rootDir, backupFile)
if (!existsSync(resolvedBackup)) {
  console.error(`Backup file not found: ${resolvedBackup}`)
  process.exit(1)
}

if (!confirmed) {
  console.error('Refusing to restore without --yes (explicit operator confirmation).')
  process.exit(1)
}

let target
try {
  target = parseDatabaseUrl(targetUrl)
} catch (error) {
  console.error(`Invalid --target URL: ${error.message}`)
  process.exit(1)
}

const configured = process.env.DATABASE_URL
if (configured) {
  const source = parseDatabaseUrl(configured)
  const sameDatabase =
    source.host === target.host &&
    source.port === target.port &&
    source.database.toLowerCase() === target.database.toLowerCase()
  if (sameDatabase) {
    console.error(
      'Refusing to restore over the configured DATABASE_URL. Choose a separate disposal target.',
    )
    process.exit(1)
  }
}

console.log(
  `Restoring ${resolvedBackup} into database "${target.database}" (${target.host}:${target.port})`,
)

const restoreArgs = [
  '--no-owner',
  '--no-acl',
  '--exit-on-error',
  '--host',
  target.host,
  '--port',
  target.port,
  '--username',
  target.user,
  '--dbname',
  target.database,
  resolvedBackup,
]

const child = spawnSync(resolvePgBinary('pg_restore'), restoreArgs, {
  env: target.password ? { ...process.env, PGPASSWORD: target.password } : process.env,
  encoding: 'utf8',
  windowsHide: true,
})

if (child.error) {
  console.error(
    `Unable to run pg_restore (${child.error.code ?? 'unknown error'}). Install PostgreSQL client tools or set PG_BIN.`,
  )
  process.exit(1)
}

if (child.status !== 0) {
  const sanitized = redactSecrets(child.stderr ?? '', [target.password, targetUrl])
  console.error(`pg_restore failed with exit code ${child.status}.`)
  if (sanitized.trim()) {
    console.error(sanitized.trim())
  }
  process.exit(child.status ?? 1)
}

console.log('Restore completed successfully.')
