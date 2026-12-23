#!/usr/bin/env node
/**
 * PostgreSQL logical backup.
 *
 * Usage:
 *   node scripts/backup-db.mjs [--out <directory>] [--label <name>]
 *
 * Loads .env.local (explicit process env wins), dumps DATABASE_URL with
 * pg_dump in custom format, and prints only the artifact path and size.
 * Credentials are passed to the child through PGPASSWORD, never argv/stdout.
 */

import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, statSync } from 'node:fs'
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

const databaseUrl = process.env.DATABASE_URL
if (!databaseUrl) {
  console.error('DATABASE_URL is not set. Configure it in .env.local or the environment.')
  process.exit(1)
}

let connection
try {
  connection = parseDatabaseUrl(databaseUrl)
} catch (error) {
  console.error(`Invalid DATABASE_URL: ${error.message}`)
  process.exit(1)
}

const label = (readOption('--label') ?? 'scheduled').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40)
const outDir = resolve(rootDir, readOption('--out') ?? 'backups')
mkdirSync(outDir, { recursive: true })

const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
const safeDatabase = connection.database.replace(/[^a-zA-Z0-9_-]/g, '_')
const targetFile = resolve(outDir, `specenter-${safeDatabase}-${label}-${timestamp}.dump`)

if (existsSync(targetFile)) {
  console.error(`Refusing to overwrite existing backup: ${targetFile}`)
  process.exit(1)
}

const dumpArgs = [
  '--format=custom',
  '--no-owner',
  '--no-acl',
  '--host',
  connection.host,
  '--port',
  connection.port,
  '--username',
  connection.user,
  '--dbname',
  connection.database,
  '--file',
  targetFile,
]

const child = spawnSync(resolvePgBinary('pg_dump'), dumpArgs, {
  env: connection.password ? { ...process.env, PGPASSWORD: connection.password } : process.env,
  encoding: 'utf8',
  windowsHide: true,
})

if (child.error) {
  console.error(
    `Unable to run pg_dump (${child.error.code ?? 'unknown error'}). Install PostgreSQL client tools or set PG_BIN.`,
  )
  process.exit(1)
}

if (child.status !== 0) {
  const sanitized = redactSecrets(child.stderr ?? '', [connection.password, databaseUrl])
  console.error(`pg_dump failed with exit code ${child.status}.`)
  if (sanitized.trim()) {
    console.error(sanitized.trim())
  }
  process.exit(child.status ?? 1)
}

const size = statSync(targetFile).size
if (size === 0) {
  console.error('pg_dump produced an empty backup artifact; treating as failure.')
  process.exit(1)
}

console.log(`Backup written: ${targetFile} (${size} bytes)`)
