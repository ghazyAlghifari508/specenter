#!/usr/bin/env node
/**
 * Builds the CLI package into `dist/` using the workspace TypeScript compiler.
 *
 * No external bundler, plugin or runtime dependency: the package stays
 * dependency-free and the published tarball contains plain ES modules plus
 * `package.json` and `README.md`.
 */
import { chmodSync, mkdirSync, rmSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { execFileSync } from 'node:child_process'

const root = resolve(import.meta.dirname, '..')
const repoRoot = resolve(root, '../..')
const tsc = resolve(repoRoot, 'node_modules', 'typescript', 'bin', 'tsc')
const dist = resolve(root, 'dist')

rmSync(dist, { recursive: true, force: true })
mkdirSync(dist, { recursive: true })

execFileSync(process.execPath, [tsc, '-p', resolve(root, 'tsconfig.build.json')], {
  cwd: root,
  stdio: 'inherit',
})

if (process.platform !== 'win32') {
  chmodSync(resolve(dist, 'cli.js'), 0o755)
}

const entry = resolve(dist, 'cli.js')
if (!statSync(entry).isFile() || statSync(entry).size === 0) {
  console.error('Build did not produce dist/cli.js')
  process.exit(1)
}
console.log('Built dist/cli.js')
