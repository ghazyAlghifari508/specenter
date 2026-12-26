#!/usr/bin/env node
/**
 * Operator-only administrator provisioning CLI.
 *
 * Runs outside the public browser API against the configured PostgreSQL
 * database. It resolves an existing application account by its Better Auth
 * email and explicitly grants or revokes administrator privileges, recording
 * durable operator-attributed audit evidence.
 *
 * Usage (loads .env.local / .env like the other database scripts):
 *   pnpm admin list
 *   pnpm admin grant --email operator@example.com --reason "Initial operator access"
 *   pnpm admin revoke --email operator@example.com --reason "Access no longer required"
 *   pnpm admin bootstrap
 *
 * Security:
 * - No default administrator account or password is created.
 * - Granting requires an already-registered account; self-promotion through the
 *   public application is impossible.
 * - Revocation refuses to remove the final usable administrator.
 * - `bootstrap` grants only exact verified emails configured in ADMIN_EMAILS and
 *   is idempotent. Removing an address never revokes access; that stays an
 *   explicit audited `revoke`.
 * - No credentials, tokens or secrets are read or printed by this command.
 */
import { resolve } from 'node:path'
import { loadProjectEnv } from './lib/load-env.mjs'

const rootDir = resolve(import.meta.dirname, '..')
loadProjectEnv(rootDir)

// Server modules are imported lazily below on purpose: a static import would be
// hoisted and evaluate the database/auth modules before `loadProjectEnv` above,
// so they would read configuration from the wrong (unloaded) environment.

const argv = process.argv.slice(2)
const command = argv[0]

function flag(name) {
  const index = argv.indexOf(`--${name}`)
  if (index === -1) return null
  const value = argv[index + 1]
  return typeof value === 'string' && !value.startsWith('--') ? value : null
}

function usage() {
  console.error(
    'Usage: pnpm admin <list|grant|revoke|bootstrap> [--email <email>] [--reason <reason>]',
  )
  process.exitCode = 1
}

if (command === 'bootstrap') {
  const { bootstrapConfiguredAdministrators } = await import('../src/server/admin/bootstrap.ts')
  const results = await bootstrapConfiguredAdministrators()
  if (results.length === 0) {
    console.log('ADMIN_EMAILS is empty or malformed; no administrator was bootstrapped.')
    process.exitCode = 1
  } else {
    for (const entry of results) {
      console.log(`${entry.email}  ${entry.result.status}`)
    }
    if (results.some((entry) => entry.result.status === 'not-found')) {
      process.exitCode = 1
    }
  }
} else if (command === 'list') {
  const { listAdministrators } = await import('../src/server/admin/provisioning.ts')
  const administrators = await listAdministrators()
  if (administrators.length === 0) {
    console.log('No administrator accounts.')
  } else {
    for (const entry of administrators) {
      console.log(
        `${entry.accountId}  ${entry.email}  ${entry.fullName || '(no name)'}  ${
          entry.restricted ? 'RESTRICTED' : 'usable'
        }  since ${entry.createdAt.toISOString()}`,
      )
    }
  }
} else if (command === 'grant' || command === 'revoke') {
  const email = flag('email')
  const reason = flag('reason')
  if (!email || !reason) {
    usage()
  } else {
    const { grantAdministrator, revokeAdministrator } =
      await import('../src/server/admin/provisioning.ts')
    const result =
      command === 'grant'
        ? await grantAdministrator({ email, reason })
        : await revokeAdministrator({ email, reason })
    console.log(
      `Result: ${result.status}${result.accountId ? ` (account ${result.accountId})` : ''}`,
    )
    if (
      result.status === 'invalid-input' ||
      result.status === 'not-found' ||
      result.status === 'last-administrator'
    ) {
      process.exitCode = 1
    }
  }
} else {
  usage()
}
