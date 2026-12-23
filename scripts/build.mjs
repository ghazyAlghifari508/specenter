#!/usr/bin/env node
/**
 * Production build entry point.
 *
 * A local .env.local may define NODE_ENV=development. Vite reads that value as
 * VITE_USER_NODE_ENV and can turn `vite build` into a development-mode build,
 * compiling JSX with the development runtime (jsxDEV). React's production
 * runtime does not export jsxDEV, so the built SSR server would crash on every
 * page.
 *
 * Setting NODE_ENV=production before the Vite process starts makes the build
 * deterministic regardless of local env files, while `vite dev` keeps the
 * development runtime.
 */

import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'

const rootDir = resolve(import.meta.dirname, '..')
const viteBin = resolve(rootDir, 'node_modules', 'vite', 'bin', 'vite.js')

const result = spawnSync(process.execPath, [viteBin, 'build'], {
  cwd: rootDir,
  stdio: 'inherit',
  env: { ...process.env, NODE_ENV: 'production' },
})

if (result.error) {
  console.error(`Unable to run vite build: ${result.error.message}`)
  process.exit(1)
}

process.exit(result.status ?? 1)
