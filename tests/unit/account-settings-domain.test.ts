// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  AvatarReferenceSchema,
  avatarsEqual,
  normalizeFullName,
  validateFullName,
  type AccountProfile,
  type AvatarReference,
} from '@/schemas/account'
import type { SessionUser } from '@/schemas/auth-onboarding'
import { getAccountInitials, toAccountIdentity } from '@/lib/account-identity'
import {
  createProfileDraft,
  isProfileDraftDirty,
  resolveProfileDraft,
} from '@/features/account-settings/domain/profile-form'
import {
  PROFILE_PHOTO_MAX_SOURCE_BYTES,
  prepareProfilePhoto,
  sniffImageMime,
  validatePhotoFile,
} from '@/features/account-settings/domain/profile-photo'
import {
  createActiveSubscriptionFixture,
  hasActivePaidSubscription,
  readAccountSubscription,
  writeMockAccountSubscription,
} from '@/features/account-settings/domain/subscription'
import { AccountUnavailableError, AccountUpdateError } from '@/services/account'
import { serverAccountService } from '@/services/account-client'
import { serverOnboardingService } from '@/services/onboarding'
import { useSessionStore } from '@/stores/session'

const serverFunctions = vi.hoisted(() => ({
  fetchAccountProfile: vi.fn(),
  saveAccountProfileFn: vi.fn(),
  commitOnboardingFn: vi.fn(),
}))

vi.mock('@/services/auth-functions', () => ({
  fetchSessionSnapshot: () => Promise.resolve(null),
  fetchAccountProfile: serverFunctions.fetchAccountProfile,
  saveAccountProfileFn: serverFunctions.saveAccountProfileFn,
  commitOnboardingFn: serverFunctions.commitOnboardingFn,
  fetchAdminAccessFn: () => Promise.resolve('unauthenticated'),
  fetchAccountRestrictionFn: () => Promise.resolve(null),
}))

const GOOGLE_USER = {
  id: 'mock-user-google-01',
  displayName: 'Jordan Lee',
  email: 'jordan.lee@example.com',
  provider: 'google' as const,
  avatar: null,
  providerAccountId: 'google-mock-user-google-01',
  providerUsername: null,
}

const GITHUB_USER = {
  id: 'mock-user-github-01',
  displayName: 'Alex Rivera',
  email: 'alex.rivera@example.com',
  provider: 'github' as const,
  avatar: null,
  providerAccountId: 'github-mock-user-github-01',
  providerUsername: 'alex.rivera',
}

const ONE_PIXEL_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

const AVATAR: AvatarReference = {
  kind: 'local-image',
  dataUrl: ONE_PIXEL_PNG,
  mimeType: 'image/png',
  width: 1,
  height: 1,
  byteSize: 68,
}

const GOOGLE_PROFILE: AccountProfile = {
  id: GOOGLE_USER.id,
  fullName: GOOGLE_USER.displayName,
  email: GOOGLE_USER.email,
  avatar: null,
  signInProvider: 'google',
  providerAccountId: GOOGLE_USER.providerAccountId,
  providerUsername: null,
  providerDisplayIdentifier: GOOGLE_USER.email,
  updatedAt: '2024-01-01T00:00:00.000Z',
  revision: 0,
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
const JPEG_SIGNATURE = [0xff, 0xd8, 0xff, 0xe0]
const WEBP_SIGNATURE = [0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50]

type SignInUser = Pick<SessionUser, 'id' | 'displayName' | 'email' | 'provider'> &
  Partial<SessionUser>

function signIn(user: SignInUser = GOOGLE_USER) {
  useSessionStore.getState().signInForTests({ ...user }, { onboardingStatus: 'completed' })
}

beforeEach(() => {
  useSessionStore.getState().resetForTests()
  window.localStorage.clear()
  window.sessionStorage.clear()
  vi.clearAllMocks()
  vi.restoreAllMocks()
})

describe('F18 canonical account profile and validation', () => {
  it('normalizes and validates international, single-word, and whitespace-only names', () => {
    expect(normalizeFullName('  Zoë Ångström  ')).toBe('Zoë Ångström')
    expect(validateFullName('  Zoë Ångström  ')).toEqual({ ok: true, value: 'Zoë Ångström' })
    expect(validateFullName('李 明')).toEqual({ ok: true, value: '李 明' })
    expect(validateFullName('Prince')).toEqual({ ok: true, value: 'Prince' })
    expect(validateFullName('   ')).toEqual({ ok: false, error: 'Enter your name.' })
    expect(validateFullName('A\u0000B').ok).toBe(false)
    expect(validateFullName('x'.repeat(81)).ok).toBe(false)
  })

  it('derives Unicode-safe initials with a single character for one-component names', () => {
    expect(getAccountInitials('Jordan Lee')).toBe('JL')
    expect(getAccountInitials('Alex')).toBe('A')
    expect(getAccountInitials('李 明')).toBe('李明')
    expect(getAccountInitials('  Zoë  ')).toBe('Z')
    // No usable name character: callers fall back to the neutral avatar icon.
    expect(getAccountInitials('   ')).toBeNull()
  })

  it('maps the signed-in session to the shared account identity reference', () => {
    expect(toAccountIdentity(null)).toBeNull()
    signIn()
    expect(toAccountIdentity(useSessionStore.getState().user)).toEqual({
      id: GOOGLE_USER.id,
      displayName: GOOGLE_USER.displayName,
      email: GOOGLE_USER.email,
      avatar: null,
    })
  })

  it('detects dirty state for names and staged avatars, and resets cleanly', () => {
    const profile = GOOGLE_PROFILE
    const initial = createProfileDraft(profile)
    expect(isProfileDraftDirty(initial, profile)).toBe(false)
    expect(isProfileDraftDirty({ ...initial, fullName: ' Jordan Lee  ' }, profile)).toBe(false)
    expect(isProfileDraftDirty({ ...initial, fullName: 'Jordan Lee Updated' }, profile)).toBe(true)
    expect(isProfileDraftDirty({ ...initial, avatar: AVATAR }, profile)).toBe(true)
    expect(
      isProfileDraftDirty(
        { fullName: 'Jordan Lee', avatar: AVATAR },
        { ...profile, avatar: AVATAR },
      ),
    ).toBe(false)
    expect(
      isProfileDraftDirty({ fullName: 'Jordan Lee', avatar: null }, { ...profile, avatar: AVATAR }),
    ).toBe(true)
    expect(resolveProfileDraft({ fullName: '  ', avatar: null })).toEqual({
      ok: false,
      error: 'Enter your name.',
    })
  })

  it('accepts supported photo signatures and rejects unsupported or mismatched content', async () => {
    expect(sniffImageMime(new Uint8Array(PNG_SIGNATURE))).toBe('image/png')
    expect(sniffImageMime(new Uint8Array(JPEG_SIGNATURE))).toBe('image/jpeg')
    expect(sniffImageMime(new Uint8Array(WEBP_SIGNATURE))).toBe('image/webp')
    expect(sniffImageMime(new TextEncoder().encode('<svg>'))).toBeNull()

    await expect(
      validatePhotoFile(
        new File([new Uint8Array(PNG_SIGNATURE)], 'avatar.png', { type: 'image/png' }),
      ),
    ).resolves.toEqual({ ok: true, mimeType: 'image/png' })

    await expect(
      validatePhotoFile(new File(['hello'], 'notes.txt', { type: 'text/plain' })),
    ).resolves.toEqual({ ok: false, reason: 'unsupported' })

    await expect(
      validatePhotoFile(new File([], 'empty.png', { type: 'image/png' })),
    ).resolves.toEqual({ ok: false, reason: 'empty' })

    await expect(
      validatePhotoFile(
        new File([new Uint8Array(JPEG_SIGNATURE)], 'renamed.png', { type: 'image/png' }),
      ),
    ).resolves.toEqual({ ok: false, reason: 'unexpected-content' })

    const oversized = {
      size: PROFILE_PHOTO_MAX_SOURCE_BYTES + 1,
      type: 'image/png',
      slice: () => new Blob(),
    } as unknown as File
    await expect(validatePhotoFile(oversized)).resolves.toEqual({
      ok: false,
      reason: 'too-large',
    })
  })

  it('rejects image data that cannot be decoded while preserving the caller avatar', async () => {
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => {
        throw new Error('decode-failed')
      }),
    )
    const result = await prepareProfilePhoto(
      new File([new Uint8Array(PNG_SIGNATURE)], 'broken.png', { type: 'image/png' }),
    )
    vi.unstubAllGlobals()

    expect(result).toEqual({ ok: false, reason: 'decode' })
  })

  it('validates the bounded avatar reference and intentional differences', () => {
    expect(AvatarReferenceSchema.safeParse(AVATAR).success).toBe(true)
    expect(
      AvatarReferenceSchema.safeParse({ ...AVATAR, dataUrl: 'blob:http://localhost/temp' }).success,
    ).toBe(false)
    expect(avatarsEqual(AVATAR, { ...AVATAR })).toBe(true)
    expect(avatarsEqual(AVATAR, null)).toBe(false)
  })

  it('reads the typed active-subscription contract deterministically', () => {
    expect(readAccountSubscription(GOOGLE_USER.id)).toBeNull()
    expect(hasActivePaidSubscription(null)).toBe(false)

    const fixture = createActiveSubscriptionFixture(GOOGLE_USER.id, 'pro')
    expect(writeMockAccountSubscription(fixture)).toBe(true)
    expect(readAccountSubscription(GOOGLE_USER.id)).toEqual(fixture)
    expect(hasActivePaidSubscription(fixture)).toBe(true)

    const free = { ...fixture, plan: 'free' as const, status: 'active' as const }
    expect(hasActivePaidSubscription(free)).toBe(false)
    const canceled = { ...fixture, status: 'canceled' as const }
    expect(hasActivePaidSubscription(canceled)).toBe(false)
  })
})

describe('F18 session identity ownership', () => {
  it('only starts from a server-resolved snapshot and clears every account-scoped field', () => {
    const store = useSessionStore.getState()

    expect(store.applySnapshot(null))
    void 0
    expect(useSessionStore.getState().status).toBe('unauthenticated')
    expect(useSessionStore.getState().user).toBeNull()

    useSessionStore.getState().applySnapshot({
      user: {
        ...GOOGLE_USER,
        profileUpdatedAt: '2024-01-01T00:00:00.000Z',
        profileRevision: 0,
        isAdmin: false,
      },
      onboardingStatus: 'completed',
      committedPreferences: null,
    })
    expect(useSessionStore.getState().status).toBe('authenticated')
    expect(useSessionStore.getState().user?.id).toBe(GOOGLE_USER.id)

    useSessionStore.getState().clearSession()
    const cleared = useSessionStore.getState()
    expect(cleared.status).toBe('unauthenticated')
    expect(cleared.user).toBeNull()
    expect(cleared.committedPreferences).toBeNull()
  })

  it('mirrors a committed profile only into the matching signed-in identity', () => {
    signIn()
    useSessionStore.getState().syncAccountProfile({
      ...GOOGLE_PROFILE,
      fullName: 'Zoë 李',
      avatar: AVATAR,
      revision: 1,
      updatedAt: '2024-02-01T00:00:00.000Z',
    })
    expect(useSessionStore.getState().user).toMatchObject({
      displayName: 'Zoë 李',
      avatar: AVATAR,
      profileRevision: 1,
    })

    // A profile for another account never overwrites the signed-in identity.
    useSessionStore.getState().syncAccountProfile({
      ...GOOGLE_PROFILE,
      id: GITHUB_USER.id,
      fullName: 'Someone Else',
    })
    expect(useSessionStore.getState().user?.id).toBe(GOOGLE_USER.id)
    expect(useSessionStore.getState().user?.displayName).toBe('Zoë 李')
  })
})

describe('F18 server-backed account service', () => {
  it('reads the authenticated profile and maps an unavailable session to a typed error', async () => {
    signIn()
    serverFunctions.fetchAccountProfile.mockResolvedValueOnce({ ok: true, profile: GOOGLE_PROFILE })
    await expect(serverAccountService.getProfile({ accountId: GOOGLE_USER.id })).resolves.toEqual(
      GOOGLE_PROFILE,
    )

    serverFunctions.fetchAccountProfile.mockResolvedValueOnce({ ok: false, reason: 'session' })
    await expect(
      serverAccountService.getProfile({ accountId: GOOGLE_USER.id }),
    ).rejects.toMatchObject({ name: 'AccountUnavailableError', reason: 'missing-session' })

    serverFunctions.fetchAccountProfile.mockResolvedValueOnce({ ok: false, reason: 'unavailable' })
    await expect(
      serverAccountService.getProfile({ accountId: GOOGLE_USER.id }),
    ).rejects.toMatchObject({ reason: 'unavailable' })
  })

  it('sends only the writable profile fields and never the account id or provider email', async () => {
    signIn()
    const updated = { ...GOOGLE_PROFILE, fullName: 'Zoë 李', revision: 1 }
    serverFunctions.saveAccountProfileFn.mockResolvedValueOnce({ ok: true, profile: updated })

    const request = {
      accountId: GOOGLE_USER.id,
      fullName: ' Zoë 李 ',
      avatar: AVATAR,
      expectedUpdatedAt: GOOGLE_PROFILE.updatedAt,
      expectedRevision: GOOGLE_PROFILE.revision,
      // A hostile extra field must not be forwarded to the server boundary.
      email: 'attacker@example.com',
    }
    await serverAccountService.updateProfile(request)

    expect(serverFunctions.saveAccountProfileFn).toHaveBeenCalledTimes(1)
    const call = serverFunctions.saveAccountProfileFn.mock.calls[0]?.[0] as {
      data: Record<string, unknown>
    }
    expect(call.data).toEqual({
      fullName: ' Zoë 李 ',
      avatar: AVATAR,
      expectedRevision: 0,
    })
  })

  it('maps rejected writes to typed update errors without reporting success', async () => {
    signIn()
    const request = {
      accountId: GOOGLE_USER.id,
      fullName: 'Jordan Lee',
      avatar: null,
      expectedUpdatedAt: GOOGLE_PROFILE.updatedAt,
      expectedRevision: GOOGLE_PROFILE.revision,
    }

    serverFunctions.saveAccountProfileFn.mockResolvedValueOnce({
      ok: false,
      reason: 'stale-account',
    })
    await expect(serverAccountService.updateProfile(request)).rejects.toBeInstanceOf(
      AccountUpdateError,
    )

    serverFunctions.saveAccountProfileFn.mockResolvedValueOnce({
      ok: false,
      reason: 'invalid-name',
    })
    await expect(serverAccountService.updateProfile(request)).rejects.toMatchObject({
      reason: 'invalid-name',
    })

    serverFunctions.saveAccountProfileFn.mockResolvedValueOnce({ ok: false, reason: 'session' })
    await expect(serverAccountService.updateProfile(request)).rejects.toMatchObject({
      name: 'AccountUnavailableError',
      reason: 'missing-session',
    })
  })

  it('never reports account deletion as complete while its cascade is unimplemented', async () => {
    signIn()
    await expect(
      serverAccountService.deleteAccount({
        accountId: GOOGLE_USER.id,
        confirmation: 'DELETE',
      }),
    ).rejects.toMatchObject({ name: 'AccountDeletionError', reason: 'unavailable' })
    // The signed-in session is untouched by a rejected destructive operation.
    expect(useSessionStore.getState().user?.id).toBe(GOOGLE_USER.id)
  })

  it('does not fabricate an account when the server has no valid session', async () => {
    serverFunctions.fetchAccountProfile.mockResolvedValueOnce({ ok: false, reason: 'session' })
    await expect(
      serverAccountService.getProfile({ accountId: GOOGLE_USER.id }),
    ).rejects.toBeInstanceOf(AccountUnavailableError)
    expect(useSessionStore.getState().user).toBeNull()
  })
})

describe('F18 server-backed onboarding persistence', () => {
  it('reports completion only after the server commits', async () => {
    serverFunctions.commitOnboardingFn.mockResolvedValueOnce({
      ok: true,
      onboardingStatus: 'completed',
      committedPreferences: null,
    })

    await expect(serverOnboardingService.savePreferences({ skipped: true })).resolves.toEqual({
      ok: true,
      onboardingStatus: 'completed',
      committedPreferences: null,
    })
    expect(serverFunctions.commitOnboardingFn).toHaveBeenCalledWith({
      data: { skipped: true },
    })
  })

  it('surfaces session and server failures without claiming completion', async () => {
    serverFunctions.commitOnboardingFn.mockResolvedValueOnce({ ok: false, reason: 'session' })
    const sessionResult = await serverOnboardingService.savePreferences({ skipped: true })
    expect(sessionResult.ok).toBe(false)
    if (!sessionResult.ok) {
      expect(sessionResult.message).toContain('session expired')
    }

    serverFunctions.commitOnboardingFn.mockResolvedValueOnce({ ok: false, reason: 'unavailable' })
    const failure = await serverOnboardingService.savePreferences({ skipped: true })
    expect(failure.ok).toBe(false)

    serverFunctions.commitOnboardingFn.mockRejectedValueOnce(new Error('network'))
    const thrown = await serverOnboardingService.savePreferences({ skipped: true })
    expect(thrown.ok).toBe(false)
  })
})
