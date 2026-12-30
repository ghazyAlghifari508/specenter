/**
 * Starts everything an E2E run needs: an empty database, the provider
 * stand-ins, the production build of the web server and the AI worker.
 * Playwright starts this file and stops it again after the run.
 */
import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import pg from 'pg'
import { applyE2eEnvironment, E2E_DATABASE, E2E_OUTPUT_DIR, E2E_PROVIDERS_URL } from './environment'

const rootDir = resolve(import.meta.dirname, '../../..')

async function recreateDatabase(): Promise<void> {
  const url = new URL(process.env.DATABASE_URL ?? '')
  if (url.pathname !== `/${E2E_DATABASE}`) {
    throw new Error('Refusing to recreate a database that is not the E2E database.')
  }
  url.pathname = '/postgres'
  const client = new pg.Client({ connectionString: url.toString() })
  await client.connect()
  try {
    await client.query(`DROP DATABASE IF EXISTS ${E2E_DATABASE} WITH (FORCE)`)
    await client.query(`CREATE DATABASE ${E2E_DATABASE}`)
  } finally {
    await client.end()
  }
}

function run(args: string[]): void {
  const result = spawnSync(process.execPath, args, {
    cwd: rootDir,
    stdio: 'inherit',
    env: { ...process.env, NODE_ENV: 'production' },
  })
  if (result.status !== 0) throw new Error(`${args.join(' ')} failed`)
}

function start(args: string[]): ChildProcess {
  const child = spawn(process.execPath, args, {
    cwd: rootDir,
    stdio: 'inherit',
    env: { ...process.env, NODE_ENV: 'production', E2E_PROVIDERS_URL },
  })
  // A crashed process must end the run instead of leaving tests to time out.
  child.on('exit', (code) => process.exit(code ?? 1))
  return child
}

applyE2eEnvironment()
run(['node_modules/vite/bin/vite.js', 'build', '--config', 'tests/e2e/support/vite.config.ts'])
await recreateDatabase()
run(['scripts/migrate.mjs'])

const { startProviders } = await import('./providers')
await startProviders(Number(new URL(E2E_PROVIDERS_URL).port))

const preload = pathToFileURL(resolve(import.meta.dirname, 'redirect-providers.mjs')).href
const children = [
  start(['node_modules/tsx/dist/cli.mjs', 'worker/index.ts']),
  start(['--import', preload, resolve(E2E_OUTPUT_DIR, 'server/index.mjs')]),
]
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    for (const child of children) child.kill()
    process.exit(0)
  })
}
