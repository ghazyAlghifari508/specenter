import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { AvatarReferenceSchema, type AccountProfile, type AvatarReference } from '@/schemas/account'
import {
  OnboardingPreferencesSchema,
  type OnboardingPreferences,
  type SessionSnapshot,
} from '@/schemas/auth-onboarding'

/**
 * Client-callable session and account operations.
 *
 * This module is the client-side transport for server functions, so it lives
 * outside `src/server/`, which import protection denies to client bundles. It
 * holds no server logic: each handler imports its server-only implementation
 * dynamically, so the implementation is stripped from the client bundle with
 * the handler body. The browser can call these RPCs; identity is always
 * re-derived on the server from the validated session, never from arguments.
 *
 * Failures are returned as explicit result unions instead of thrown RPC
 * errors, so the UI can distinguish a stale write from a missing session
 * without depending on error-message serialization.
 */

export type SessionUnavailableReason = 'session' | 'unavailable'

export interface CommitOnboardingInput {
  skipped: boolean
  preferences?: OnboardingPreferences
}

export type CommitOnboardingResult =
  | {
      ok: true
      onboardingStatus: 'completed' | 'skipped'
      committedPreferences: OnboardingPreferences | null
    }
  | { ok: false; reason: 'session' | 'invalid' | 'unavailable' }

export interface SaveAccountProfileInput {
  fullName: string
  avatar: AvatarReference | null
  expectedRevision: number
}

export type SaveAccountProfileResult =
  | { ok: true; profile: AccountProfile }
  | {
      ok: false
      reason: 'session' | 'invalid-name' | 'invalid-avatar' | 'stale-account' | 'unavailable'
    }

export type AccountProfileResult =
  | { ok: true; profile: AccountProfile }
  | { ok: false; reason: SessionUnavailableReason }

/** Client-safe session snapshot, or null when no valid session exists. */
export const fetchSessionSnapshot = createServerFn({ method: 'GET' }).handler(
  async (): Promise<SessionSnapshot | null> => {
    const { loadSessionSnapshot } = await import('@/server/account-lifecycle')
    return loadSessionSnapshot()
  },
)

/** Client-safe account profile for the authenticated account. */
export const fetchAccountProfile = createServerFn({ method: 'GET' }).handler(
  async (): Promise<AccountProfileResult> => {
    const { loadAccountProfile } = await import('@/server/account-lifecycle')
    try {
      return { ok: true, profile: await loadAccountProfile() }
    } catch (error) {
      if (error instanceof Error && error.message === 'Not authenticated') {
        return { ok: false, reason: 'session' }
      }
      return { ok: false, reason: 'unavailable' }
    }
  },
)

const SaveAccountProfileInputSchema = z.object({
  fullName: z.string(),
  avatar: AvatarReferenceSchema.nullable(),
  expectedRevision: z.number().int().min(0),
})

export const saveAccountProfileFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<SaveAccountProfileResult> => {
    const parsed = SaveAccountProfileInputSchema.safeParse(data)
    if (!parsed.success) {
      return { ok: false, reason: 'invalid-avatar' }
    }
    const { saveAccountProfile } = await import('@/server/account-lifecycle')
    return saveAccountProfile(parsed.data)
  })

const CommitOnboardingInputSchema = z.object({
  skipped: z.boolean(),
  preferences: OnboardingPreferencesSchema.optional(),
})

export const commitOnboardingFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<CommitOnboardingResult> => {
    const parsed = CommitOnboardingInputSchema.safeParse(data)
    if (!parsed.success) {
      return { ok: false, reason: 'invalid' }
    }
    const { commitOnboarding } = await import('@/server/account-lifecycle')
    return commitOnboarding(parsed.data)
  })

/** Server-resolved administrative access state for the current request. */
export const fetchAdminAccessFn = createServerFn({ method: 'GET' }).handler(
  async (): Promise<'unauthenticated' | 'denied' | 'allowed'> => {
    const { loadAdminAccess } = await import('@/server/account-lifecycle')
    return loadAdminAccess()
  },
)

export interface AccountRestrictionStatusResult {
  kind: 'suspended' | 'banned'
  reason: string
  endsAt: string | null
}

/**
 * Effective restriction for the signed-in account, resolved on the server from
 * the session and persisted administrative records. The browser never supplies
 * the account identity.
 */
export const fetchAccountRestrictionFn = createServerFn({ method: 'GET' }).handler(
  async (): Promise<AccountRestrictionStatusResult | null> => {
    const [{ readAccountRestrictionForRequest }, { getRequest }] = await Promise.all([
      import('@/server/restrictions'),
      import('@tanstack/react-start/server'),
    ])
    return readAccountRestrictionForRequest(getRequest())
  },
)
