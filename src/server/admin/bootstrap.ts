import '@tanstack/react-start/server-only'
import { eq } from 'drizzle-orm'
import { getDatabase } from '@/db'
import * as schema from '@/db/schema'
import { getServerEnv } from '@/server/env'
import { createServerLogger } from '@/server/logger'
import { grantAdministrator, type ProvisioningResult } from './provisioning'

const log = createServerLogger({ name: 'admin-bootstrap' })

/**
 * Environment-configurable administrator bootstrap.
 *
 * `ADMIN_EMAILS` is a server-only, comma-separated list of exact verified
 * Better Auth email addresses. It is a *grant* policy, never an authority:
 *
 * - Only an existing account whose persisted `user.email_verified` is true can
 *   be promoted. A display name, a partial/domain match, a client-supplied
 *   role, or an unverified email never grants anything.
 * - Promotion uses the canonical provisioning path (`grantAdministrator`), so
 *   it takes the same advisory lock, is idempotent, and records the same
 *   durable operator-attributed audit evidence.
 * - Removing an address from `ADMIN_EMAILS` never revokes it. Revocation is an
 *   explicit, audited operator action (`pnpm admin revoke`) that refuses to
 *   remove the final usable administrator, so a configuration typo cannot lock
 *   the deployment out.
 * - A malformed value is rejected as a whole: it grants nothing and is reported
 *   as a configuration error. A partial policy is never applied silently.
 */

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export interface AdminBootstrapConfig {
  /** Normalized (lowercased, trimmed) addresses, deduplicated, in input order. */
  emails: string[]
  /** Entries that are not valid email addresses. A non-empty list invalidates the policy. */
  rejected: string[]
}

/**
 * Parses `ADMIN_EMAILS` into exact, normalized addresses.
 *
 * Normalization is lowercase + trim so `Owner@Example.com` and
 * `owner@example.com` are the same configured administrator; matching against
 * the stored address is case-insensitive on the exact full address only.
 */
export function parseAdminEmails(raw: string | undefined | null): AdminBootstrapConfig {
  const emails: string[] = []
  const rejected: string[] = []
  const seen = new Set<string>()

  for (const entry of (raw ?? '').split(',')) {
    const normalized = entry.trim().toLowerCase()
    if (normalized.length === 0) {
      continue
    }
    if (!EMAIL_PATTERN.test(normalized)) {
      rejected.push(normalized)
      continue
    }
    if (seen.has(normalized)) {
      continue
    }
    seen.add(normalized)
    emails.push(normalized)
  }

  return { emails, rejected }
}

/**
 * Reads the configured bootstrap policy.
 *
 * Returns no addresses when the value is malformed, so a rejected policy grants
 * nothing. Production readiness reports the same variable as an error.
 */
export function readAdminBootstrapConfig(
  source: Record<string, string | undefined> = process.env,
): AdminBootstrapConfig {
  let raw: string | undefined
  try {
    raw = getServerEnv(source).ADMIN_EMAILS
  } catch {
    // Malformed configuration is a hard error for readiness; at request time it
    // must still fail closed rather than throw inside an authorization check.
    raw = source.ADMIN_EMAILS
  }

  const parsed = parseAdminEmails(raw)
  if (parsed.rejected.length > 0) {
    // Counts only: configured addresses are never logged.
    log.warn(
      { rejectedEntries: parsed.rejected.length },
      'ADMIN_EMAILS is malformed; administrator bootstrap is disabled',
    )
    return { emails: [], rejected: parsed.rejected }
  }
  return parsed
}

/** Canonical verified email for a Better Auth user id, or null. */
async function readVerifiedEmail(userId: string): Promise<string | null> {
  const [row] = await getDatabase()
    .select({ email: schema.user.email, emailVerified: schema.user.emailVerified })
    .from(schema.user)
    .where(eq(schema.user.id, userId))
    .limit(1)
  if (!row || !row.emailVerified) {
    return null
  }
  return row.email.toLowerCase()
}

/**
 * Promotes the authenticated account when its verified email is configured.
 *
 * Called from the administrative authorization boundary, so an owner listed in
 * `ADMIN_EMAILS` gains access on their next request without an operator step.
 * Returns the provisioning result, or null when the account is not configured
 * (or its email is unverified).
 */
export async function applyAdminBootstrapForUser(input: {
  userId: string
  email: string
}): Promise<ProvisioningResult | null> {
  const config = readAdminBootstrapConfig()
  const normalizedEmail = input.email.trim().toLowerCase()
  if (!config.emails.includes(normalizedEmail)) {
    return null
  }

  // The session's address must match the persisted, verified address. An
  // unverified or mismatched identity is never promoted.
  const verifiedEmail = await readVerifiedEmail(input.userId)
  if (!verifiedEmail || verifiedEmail !== normalizedEmail) {
    log.warn({ userId: input.userId }, 'Administrator bootstrap skipped: email is not verified')
    return null
  }

  const result = await grantAdministrator({
    email: verifiedEmail,
    reason: 'Administrator bootstrap from ADMIN_EMAILS',
  })
  if (result.status === 'granted') {
    log.info({ accountId: result.accountId }, 'Administrator bootstrap granted access')
  }
  return result
}

/**
 * Grants every configured address that resolves to an existing verified
 * account. Operator-driven (`pnpm admin bootstrap`); idempotent.
 */
export async function bootstrapConfiguredAdministrators(
  source: Record<string, string | undefined> = process.env,
): Promise<{ email: string; result: ProvisioningResult }[]> {
  const config = readAdminBootstrapConfig(source)
  const results: { email: string; result: ProvisioningResult }[] = []

  for (const email of config.emails) {
    const [row] = await getDatabase()
      .select({ userId: schema.user.id, emailVerified: schema.user.emailVerified })
      .from(schema.user)
      .where(eq(schema.user.email, email))
      .limit(1)
    if (!row || !row.emailVerified) {
      results.push({ email, result: { status: 'not-found', accountId: null } })
      continue
    }
    results.push({
      email,
      result: await grantAdministrator({
        email,
        reason: 'Administrator bootstrap from ADMIN_EMAILS',
      }),
    })
  }

  return results
}
