import '@tanstack/react-start/server-only'
import { getRequest } from '@tanstack/react-start/server'
import { z } from 'zod'
import { AvatarReferenceSchema, validateFullName, type AccountProfile } from '@/schemas/account'
import {
  OnboardingPreferencesSchema,
  SessionSnapshotSchema,
  type OnboardingPreferences,
  type SessionSnapshot,
} from '@/schemas/auth-onboarding'
import {
  buildSessionSnapshot,
  readAccountProfile,
  persistOnboardingCompletion,
  updateAccountProfileRow,
} from '@/server/auth/account'
import { getSessionFromRequest } from '@/server/auth'
import { createServerLogger } from '@/server/logger'

const log = createServerLogger({ name: 'account-lifecycle' })

/** Thrown when an account operation runs without a valid session. */
export class UnauthenticatedError extends Error {
  constructor() {
    super('Not authenticated')
    this.name = 'UnauthenticatedError'
  }
}

/** Thrown when a write is based on a revision that is no longer current. */
export class StaleAccountError extends Error {
  constructor() {
    super('Account changed')
    this.name = 'StaleAccountError'
  }
}

interface AuthenticatedIdentity {
  id: string
  name: string
  email: string
  providerUsername: string | null
}

/**
 * Verified identity for the current request.
 *
 * Every authenticated operation resolves identity here — from the validated
 * session cookie — and never from a value supplied by the browser.
 */
async function requireIdentity(): Promise<AuthenticatedIdentity> {
  const session = await getSessionFromRequest(getRequest())
  if (!session) {
    throw new UnauthenticatedError()
  }
  return {
    id: session.user.id,
    name: session.user.name,
    email: session.user.email,
    providerUsername: session.user.providerUsername ?? null,
  }
}

/**
 * Client-safe session snapshot for the current request, or null when the
 * request carries no valid session.
 */
export async function loadSessionSnapshot(): Promise<SessionSnapshot | null> {
  const session = await getSessionFromRequest(getRequest())
  if (!session) {
    return null
  }

  const snapshot = await buildSessionSnapshot({
    id: session.user.id,
    name: session.user.name,
    email: session.user.email,
    providerUsername: session.user.providerUsername ?? null,
  })

  return SessionSnapshotSchema.parse(snapshot)
}

/** Client-safe account profile for the current request. */
export async function loadAccountProfile(): Promise<AccountProfile> {
  return readAccountProfile(await requireIdentity())
}

const SaveAccountProfileInputSchema = z.object({
  fullName: z.string(),
  avatar: AvatarReferenceSchema.nullable(),
  expectedRevision: z.number().int().min(0),
})

/**
 * Applies a profile write for the authenticated account.
 *
 * The writable set is exactly the two confirmed editable profile fields. The
 * account id comes from the session, so a caller cannot retarget the write, and
 * `isAdmin` is outside the writable set entirely.
 */
export async function saveAccountProfile(
  input: z.infer<typeof SaveAccountProfileInputSchema>,
): Promise<
  | { ok: true; profile: AccountProfile }
  | {
      ok: false
      reason: 'session' | 'invalid-name' | 'invalid-avatar' | 'stale-account' | 'unavailable'
    }
> {
  const validation = validateFullName(input.fullName)
  if (!validation.ok) {
    return { ok: false, reason: 'invalid-name' }
  }

  try {
    const identity = await requireIdentity()
    const snapshot = await buildSessionSnapshot(identity)
    if (snapshot.user.profileRevision !== input.expectedRevision) {
      return { ok: false, reason: 'stale-account' }
    }

    const updated = await updateAccountProfileRow({
      accountId: snapshot.user.id,
      fullName: validation.value,
      avatar: input.avatar,
      expectedRevision: input.expectedRevision,
    })
    if (!updated) {
      return { ok: false, reason: 'stale-account' }
    }

    return { ok: true, profile: await readAccountProfile(identity) }
  } catch (error) {
    if (error instanceof UnauthenticatedError) {
      return { ok: false, reason: 'session' }
    }
    log.error({ err: error }, 'Profile update failed')
    return { ok: false, reason: 'unavailable' }
  }
}

const CommitOnboardingInputSchema = z.object({
  skipped: z.boolean(),
  preferences: OnboardingPreferencesSchema.optional(),
})

/**
 * Commits onboarding for the authenticated account.
 *
 * Completion is reported only after the transaction commits; a failure leaves
 * the previously persisted state untouched and surfaces an error to the caller.
 */
export async function commitOnboarding(input: z.infer<typeof CommitOnboardingInputSchema>): Promise<
  | {
      ok: true
      onboardingStatus: 'completed' | 'skipped'
      committedPreferences: OnboardingPreferences | null
    }
  | { ok: false; reason: 'session' | 'invalid' | 'unavailable' }
> {
  if (!input.skipped && !input.preferences) {
    return { ok: false, reason: 'invalid' }
  }

  try {
    const identity = await requireIdentity()
    const snapshot = await buildSessionSnapshot(identity)

    const result = await persistOnboardingCompletion({
      accountId: snapshot.user.id,
      preferences: input.skipped ? null : (input.preferences ?? null),
      status: input.skipped ? 'skipped' : 'completed',
    })

    log.info({ accountId: snapshot.user.id, status: result.status }, 'Onboarding persisted')
    return {
      ok: true,
      onboardingStatus: result.status === 'completed' ? 'completed' : 'skipped',
      committedPreferences: result.preferences,
    }
  } catch (error) {
    if (error instanceof UnauthenticatedError) {
      return { ok: false, reason: 'session' }
    }
    log.error({ err: error }, 'Onboarding persistence failed')
    return { ok: false, reason: 'unavailable' }
  }
}

/**
 * Server-authoritative administrative access for the current request.
 *
 * The decision is a column of the application account, unreachable from the
 * client. The UI uses it only to decide what to render; it grants nothing on
 * its own, and no P03 operation is authorized by it.
 */
export async function loadAdminAccess(): Promise<'unauthenticated' | 'denied' | 'allowed'> {
  const session = await getSessionFromRequest(getRequest())
  if (!session) {
    return 'unauthenticated'
  }
  const snapshot = await buildSessionSnapshot({
    id: session.user.id,
    name: session.user.name,
    email: session.user.email,
    providerUsername: session.user.providerUsername ?? null,
  })
  return snapshot.user.isAdmin ? 'allowed' : 'denied'
}
