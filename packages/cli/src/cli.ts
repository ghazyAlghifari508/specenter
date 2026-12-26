#!/usr/bin/env node
import { runCommand } from './commands.js'
import { createCredentialStore, defaultApiUrl } from './config.js'

/**
 * Specenter CLI entry point.
 *
 * Reads the API base URL from SPECENTER_API_URL (or the stored credentials),
 * dispatches to the command surface, and exits with the stable exit code.
 */
async function main(): Promise<void> {
  const store = createCredentialStore()
  const credentials = await store.load()
  const apiUrl = defaultApiUrl()
  const exitCode = await runCommand(process.argv.slice(2), {
    store,
    cwd: process.cwd(),
    apiUrl: credentials?.apiUrl ?? apiUrl,
    stdout: (line) => process.stdout.write(`${line}\n`),
    stderr: (line) => process.stderr.write(`${line}\n`),
  })
  process.exitCode = exitCode
}

await main()
