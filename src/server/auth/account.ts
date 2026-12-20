import '@tanstack/react-start/server-only'
import { and, asc, eq, isNull } from 'drizzle-orm'
import { getDatabase } from '@/db'
import * as schema from '@/db/schema'
import type { AccountProfile, AvatarReference, SignInProvider } from '@/schemas/account'
import {
  DEFAULT_ONBOARDING_PREFERENCES,
  type OnboardingPreferences,
  type OnboardingStatus,
  type SessionSnapshot,
  type SessionUser,
} from '@/schemas/auth-onboarding'

import { createServerLogger } from '@/server/logger'

const log = createServerLogger({ name: 'account' })

/** Row shape of the application account, as selected by this module. */
type AccountRow = typeof schema.accounts.$inferSelect

/** Better Auth user subset this boundary needs. */
export interface AuthenticatedIdentity {
  id: string
  name: string
  email: string
}

/**
 * OAuth provider association for an authenticated user.
 *
 * The application profile needs the provider id and provider account id, which
 * live on Better Auth's `account` table. A user can only reach this point with
 * a single provider while implicit linking stays disabled, so the earliest
 * association is the stable one.
 */
interface ProviderAssociation {
  providerId: SignInProvider
  accountId: string
}

function isSignInProvider(value: string): value is SignInProvider {
  return value === 'google' || value === 'github'
}

async function readProviderAssociation(userId: string): Promise<ProviderAssociation | null> {
  const db = getDatabase()
  const rows = await db
    .select({ providerId: schema.account.providerId, accountId: schema.account.accountId })
    .from(schema.account)
    .where(eq(schema.account.userId, userId))
    .orderBy(asc(schema.account.createdAt), asc(schema.account.id))

  for (const row of rows) {
    if (isSignInProvider(row.providerId)) {
      return { providerId: row.providerId, accountId: row.accountId }
    }
  }
  return null
}

/**
 * Ensures exactly one application account exists for an authenticated user.
 *
 * Idempotent and race-safe: the unique `user_id` constraint arbitrates
 * concurrent inserts, so a duplicate insert is a no-op and the winner's row is
 * read back. Existing account data is never overwritten here — returning users
 * keep their edited profile, onboarding status, and administrative flag.
 */
export async function ensureApplicationAccount(
  identity: AuthenticatedIdentity,
): Promise<AccountRow> {
  const db = getDatabase()

  const [existing] = await db
    .select()
    .from(schema.accounts)
    .where(eq(schema.accounts.userId, identity.id))
    .limit(1)
  if (existing) {
    return existing
  }

  const inserted = await db
    .insert(schema.accounts)
    .values({ userId: identity.id, fullName: identity.name.trim() })
    .onConflictDoNothing({ target: schema.accounts.userId })
    .returning()

  const created = inserted[0]
  if (created) {
    return created
  }

  const [raced] = await db
    .select()
    .from(schema.accounts)
    .where(eq(schema.accounts.userId, identity.id))
    .limit(1)
  if (!raced) {
    throw new Error('Account initialization failed: no account row after conflict')
  }
  return raced
}

function resolveProviderUsername(stored: string | null | undefined): string | null {
  return typeof stored === 'string' && stored.trim().length > 0 ? stored : null
}

function toSessionUser(
  account: AccountRow,
  identity: AuthenticatedIdentity,
  provider: ProviderAssociation,
  providerUsername: string | null,
): SessionUser {
  return {
    id: account.id,
    displayName: account.fullName.trim().length > 0 ? account.fullName : identity.name,
    email: identity.email,
    provider: provider.providerId,
    avatar: account.avatar ?? null,
    providerAccountId: provider.accountId,
    providerUsername,
    profileUpdatedAt: account.updatedAt.toISOString(),
    profileRevision: account.revision,
    isAdmin: account.isAdmin,
  }
}

/**
 * Committed onboarding preferences for an account, or null when the account
 * has not submitted onboarding.
 */
export async function readCommittedPreferences(
  accountId: string,
): Promise<OnboardingPreferences | null> {
  const db = getDatabase()
  const [row] = await db
    .select({ preferences: schema.onboardingPreferences.preferences })
    .from(schema.onboardingPreferences)
    .where(eq(schema.onboardingPreferences.accountId, accountId))
    .limit(1)
  return row ? row.preferences : null
}

/**
 * Resolves the client-safe session snapshot for an authenticated Better Auth
 * user: initializes the application account, attaches provider association,
 * and reads committed onboarding state.
 */
export async function buildSessionSnapshot(
  identity: AuthenticatedIdentity & { providerUsername?: string | null },
): Promise<SessionSnapshot> {
  const account = await ensureApplicationAccount(identity)
  const provider = await readProviderAssociation(identity.id)
  if (!provider) {
    throw new Error('Authenticated user has no supported provider association')
  }

  const providerUsername = resolveProviderUsername(identity.providerUsername)
  const committedPreferences = await readCommittedPreferences(account.id)

  return {
    user: toSessionUser(account, identity, provider, providerUsername),
    onboardingStatus: account.onboardingStatus,
    committedPreferences,
  }
}

/**
 * Client-safe profile for the authenticated account.
 *
 * Derived from the same canonical sources as the session snapshot; excludes
 * OAuth tokens, session records, and every authentication-internal field.
 */
export async function readAccountProfile(
  identity: AuthenticatedIdentity & { providerUsername?: string | null },
): Promise<AccountProfile> {
  const snapshot = await buildSessionSnapshot(identity)
  return {
    id: snapshot.user.id,
    fullName: snapshot.user.displayName,
    email: snapshot.user.email,
    avatar: snapshot.user.avatar,
    signInProvider: snapshot.user.provider,
    providerAccountId: snapshot.user.providerAccountId,
    providerUsername: snapshot.user.providerUsername,
    providerDisplayIdentifier:
      snapshot.user.provider === 'google'
        ? snapshot.user.email
        : (snapshot.user.providerUsername ?? snapshot.user.email),
    updatedAt: snapshot.user.profileUpdatedAt,
    revision: snapshot.user.profileRevision,
  }
}

/** Canonical empty onboarding draft used when an account has no committed data. */
export function emptyOnboardingPreferences(): OnboardingPreferences {
  return DEFAULT_ONBOARDING_PREFERENCES
}

/**
 * Applies a profile update to the authenticated account only.
 *
 * The account id is derived server-side from the verified session; the caller
 * cannot target another account. Administrative flags and every
 * authentication-owned field are outside the writable set.
 */
export async function updateAccountProfileRow(input: {
  accountId: string
  fullName: string
  avatar: AvatarReference | null
  expectedRevision: number
}): Promise<AccountRow | null> {
  const db = getDatabase()
  const updated = await db
    .update(schema.accounts)
    .set({
      fullName: input.fullName,
      avatar: input.avatar,
      revision: input.expectedRevision + 1,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(schema.accounts.id, input.accountId),
        eq(schema.accounts.revision, input.expectedRevision),
        isNull(schema.accounts.deletedAt),
      ),
    )
    .returning()

  const row = updated[0]
  if (!row) {
    log.warn({ accountId: input.accountId }, 'Account profile update rejected: stale revision')
    return null
  }
  return row
}

/**
 * Persists committed onboarding preferences and completion state atomically.
 *
 * Upsert on the unique `account_id` keeps duplicate submissions from creating
 * a second record. Completion is only reported after the transaction commits,
 * so a failed write leaves the previous state intact.
 */
export async function persistOnboardingCompletion(input: {
  accountId: string
  preferences: OnboardingPreferences | null
  status: Extract<OnboardingStatus, 'completed' | 'skipped'>
}): Promise<{ status: OnboardingStatus; preferences: OnboardingPreferences | null }> {
  const db = getDatabase()

  if (input.status === 'completed' && !input.preferences) {
    throw new Error('Onboarding completion requires preferences')
  }

  return db.transaction(async (tx) => {
    if (input.preferences) {
      await tx
        .insert(schema.onboardingPreferences)
        .values({ accountId: input.accountId, preferences: input.preferences })
        .onConflictDoUpdate({
          target: schema.onboardingPreferences.accountId,
          set: { preferences: input.preferences, updatedAt: new Date() },
        })
    }

    const updated = await tx
      .update(schema.accounts)
      .set({ onboardingStatus: input.status, updatedAt: new Date() })
      .where(and(eq(schema.accounts.id, input.accountId), isNull(schema.accounts.deletedAt)))
      .returning({ onboardingStatus: schema.accounts.onboardingStatus })

    const row = updated[0]
    if (!row) {
      throw new Error('Onboarding completion rejected: account not found')
    }

    if (input.preferences) {
      return { status: row.onboardingStatus, preferences: input.preferences }
    }

    const [existing] = await tx
      .select({ preferences: schema.onboardingPreferences.preferences })
      .from(schema.onboardingPreferences)
      .where(eq(schema.onboardingPreferences.accountId, input.accountId))
      .limit(1)

    return { status: row.onboardingStatus, preferences: existing ? existing.preferences : null }
  })
}
