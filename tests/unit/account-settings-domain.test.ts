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
import type { MockSessionUser } from '@/schemas/auth-onboarding'
import { getAccountInitials, toAccountProfile } from '@/lib/account-identity'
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
import {
  isDeletionConfirmationValid,
  resolveDeletionFailure,
} from '@/features/account-settings/domain/account-deletion'
import {
  AccountDeletionError,
  AccountUnavailableError,
  AccountUpdateError,
} from '@/services/account'
import { createMockAccountService } from '@/services/mock/account'
import {
  deleteMockProjectLibraryForOwner,
  MOCK_PROJECTS_STORAGE_KEY,
  seedMockProjectLibrary,
} from '@/services/mock/projects'
import { loadPersistedSession, MOCK_SESSION_STORAGE_KEY } from '@/services/mock/session-storage'
import { useMockSessionStore } from '@/stores/mock-session'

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

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
const JPEG_SIGNATURE = [0xff, 0xd8, 0xff, 0xe0]
const WEBP_SIGNATURE = [0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50]

function signIn(user: MockSessionUser = GOOGLE_USER) {
  useMockSessionStore.getState().signInMock({ ...user }, { onboardingStatus: 'completed' })
}

function storedUser() {
  const loaded = loadPersistedSession()
  return loaded.status === 'ok' ? loaded.session.user : null
}

beforeEach(() => {
  useMockSessionStore.getState().resetForTests(true)
  window.localStorage.clear()
  window.sessionStorage.clear()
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
    expect(getAccountInitials('   ')).toBeNull()
  })

  it('maps Google, GitHub, and legacy sessions to distinct provider identities', () => {
    const google = toAccountProfile(GOOGLE_USER)
    expect(google.email).toBe('jordan.lee@example.com')
    expect(google.providerDisplayIdentifier).toBe('jordan.lee@example.com')
    expect(google.providerUsername).toBeNull()

    const github = toAccountProfile(GITHUB_USER)
    expect(github.providerDisplayIdentifier).toBe('alex.rivera')
    expect(github.providerUsername).toBe('alex.rivera')
    expect(github.email).not.toContain('users.noreply')

    const legacy = toAccountProfile({
      id: 'legacy-github',
      displayName: 'Legacy User',
      email: 'legacy.user@example.com',
      provider: 'github',
    })
    expect(legacy.providerUsername).toBe('legacy.user')
    expect(legacy.providerAccountId).toBe('github:legacy-github')
    expect(legacy.providerDisplayIdentifier).toBe('legacy.user')
  })

  it('detects dirty state for names and staged avatars, and resets cleanly', () => {
    const profile: AccountProfile = toAccountProfile(GOOGLE_USER)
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

  it('requires an exact case-sensitive DELETE confirmation', () => {
    expect(isDeletionConfirmationValid('DELETE')).toBe(true)
    expect(isDeletionConfirmationValid('delete')).toBe(false)
    expect(isDeletionConfirmationValid('DELET')).toBe(false)
    expect(isDeletionConfirmationValid('')).toBe(false)
    expect(resolveDeletionFailure('unchanged').message).toBe(
      "Couldn't delete your account. Your account and projects are unchanged.",
    )
    expect(resolveDeletionFailure('partial').message).toContain('may have changed')
  })
})

describe('F18 account service, persistence, and profile updates', () => {
  it('resolves the current mock account and refuses to fabricate one', async () => {
    const service = createMockAccountService()
    await expect(service.getProfile({ accountId: GOOGLE_USER.id })).rejects.toBeInstanceOf(
      AccountUnavailableError,
    )

    signIn()
    const profile = await service.getProfile({ accountId: GOOGLE_USER.id })
    expect(profile.fullName).toBe('Jordan Lee')
    expect(profile.signInProvider).toBe('google')

    window.localStorage.setItem(MOCK_SESSION_STORAGE_KEY, '{not-json')
    await expect(service.getProfile({ accountId: GOOGLE_USER.id })).rejects.toMatchObject({
      reason: 'invalid-session',
    })
  })

  it('commits a Unicode name without changing identity, provider, or project ownership', async () => {
    signIn()
    const service = createMockAccountService()
    const library = seedMockProjectLibrary({ ownerId: GOOGLE_USER.id })
    const libraryRaw = window.localStorage.getItem(MOCK_PROJECTS_STORAGE_KEY)
    const before = await service.getProfile({ accountId: GOOGLE_USER.id })

    const updated = await service.updateProfile({
      accountId: GOOGLE_USER.id,
      fullName: '  Zoë 李  ',
      avatar: null,
      expectedUpdatedAt: before.updatedAt,
      expectedRevision: before.revision,
    })

    expect(updated.fullName).toBe('Zoë 李')
    expect(updated.id).toBe(GOOGLE_USER.id)
    expect(updated.email).toBe(GOOGLE_USER.email)
    expect(updated.signInProvider).toBe('google')
    expect(updated.providerAccountId).toBe(GOOGLE_USER.providerAccountId)
    expect(updated.revision).toBe(1)
    expect(library.projects.length).toBeGreaterThan(0)
    expect(window.localStorage.getItem(MOCK_PROJECTS_STORAGE_KEY)).toBe(libraryRaw)

    const persisted = storedUser()
    expect(persisted?.displayName).toBe('Zoë 李')
    expect(persisted?.email).toBe(GOOGLE_USER.email)
    expect(persisted?.provider).toBe('google')
  })

  it('rejects invalid names, invalid avatars, stale revisions, and storage failures', async () => {
    signIn()
    const service = createMockAccountService()
    const before = await service.getProfile({ accountId: GOOGLE_USER.id })

    await expect(
      service.updateProfile({
        accountId: GOOGLE_USER.id,
        fullName: '   ',
        avatar: null,
        expectedUpdatedAt: before.updatedAt,
        expectedRevision: before.revision,
      }),
    ).rejects.toBeInstanceOf(AccountUpdateError)

    await expect(
      service.updateProfile({
        accountId: GOOGLE_USER.id,
        fullName: 'Jordan Lee',
        avatar: { ...AVATAR, dataUrl: 'blob:not-persisted' },
        expectedUpdatedAt: before.updatedAt,
        expectedRevision: before.revision,
      }),
    ).rejects.toMatchObject({ reason: 'invalid-avatar' })

    await expect(
      service.updateProfile({
        accountId: GOOGLE_USER.id,
        fullName: 'Jordan Lee',
        avatar: null,
        expectedUpdatedAt: before.updatedAt,
        expectedRevision: before.revision + 5,
      }),
    ).rejects.toMatchObject({ reason: 'stale-account' })

    const failing = createMockAccountService({ updateOutcome: 'failure' })
    await expect(
      failing.updateProfile({
        accountId: GOOGLE_USER.id,
        fullName: 'Nope',
        avatar: null,
        expectedUpdatedAt: before.updatedAt,
        expectedRevision: before.revision,
      }),
    ).rejects.toMatchObject({ reason: 'storage' })
    expect(storedUser()?.displayName).toBe('Jordan Lee')
  })

  it('keeps the GitHub username and provider email when the display name changes', async () => {
    signIn(GITHUB_USER)
    const service = createMockAccountService()
    const before = await service.getProfile({ accountId: GITHUB_USER.id })
    const updated = await service.updateProfile({
      accountId: GITHUB_USER.id,
      fullName: 'Alex Rivera Updated',
      avatar: null,
      expectedUpdatedAt: before.updatedAt,
      expectedRevision: before.revision,
    })

    expect(updated.fullName).toBe('Alex Rivera Updated')
    expect(updated.providerUsername).toBe('alex.rivera')
    expect(updated.providerDisplayIdentifier).toBe('alex.rivera')
    expect(updated.email).toBe(GITHUB_USER.email)
    expect(storedUser()?.providerUsername).toBe('alex.rivera')
  })

  it('ignores provider-managed email fields in a profile update payload', async () => {
    signIn()
    const service = createMockAccountService()
    const before = await service.getProfile({ accountId: GOOGLE_USER.id })
    const request = {
      accountId: GOOGLE_USER.id,
      fullName: 'Jordan Lee',
      avatar: null,
      expectedUpdatedAt: before.updatedAt,
      expectedRevision: before.revision,
      email: 'attacker@example.com',
    }

    const updated = await service.updateProfile(request)
    expect(updated.email).toBe(GOOGLE_USER.email)
    expect(storedUser()?.email).toBe(GOOGLE_USER.email)
  })

  it('persists and restores a bounded local avatar and an intentional removal', () => {
    signIn()
    const service = createMockAccountService()

    return service
      .updateProfile({
        accountId: GOOGLE_USER.id,
        fullName: 'Jordan Lee',
        avatar: AVATAR,
        expectedUpdatedAt: null,
        expectedRevision: 0,
      })
      .then((withAvatar) => {
        expect(withAvatar.avatar?.dataUrl.startsWith('data:image/')).toBe(true)
        expect(withAvatar.avatar?.dataUrl.startsWith('blob:')).toBe(false)

        useMockSessionStore.getState().resetForTests(false)
        useMockSessionStore.getState().hydrateFromStorage(true)
        expect(useMockSessionStore.getState().user?.avatar?.dataUrl).toBe(ONE_PIXEL_PNG)

        return service.updateProfile({
          accountId: GOOGLE_USER.id,
          fullName: 'Jordan Lee',
          avatar: null,
          expectedUpdatedAt: withAvatar.updatedAt,
          expectedRevision: withAvatar.revision,
        })
      })
      .then((removed) => {
        expect(removed.avatar).toBeNull()
        useMockSessionStore.getState().resetForTests(false)
        useMockSessionStore.getState().hydrateFromStorage(true)
        expect(useMockSessionStore.getState().user?.avatar ?? null).toBeNull()
        expect(getAccountInitials(useMockSessionStore.getState().user?.displayName ?? '')).toBe(
          'JL',
        )
      })
  })

  it('prevents duplicate saves and obsolete saves from another account', async () => {
    signIn()
    const store = useMockSessionStore.getState()

    const first = store.updateAccountProfile({
      fullName: 'Jordan Saving',
      avatar: null,
      delayMs: 20,
    })
    const duplicate = await store.updateAccountProfile({
      fullName: 'Jordan Duplicate',
      avatar: null,
      delayMs: 0,
    })
    expect(duplicate).toEqual({ ok: false, reason: 'busy' })
    await expect(first).resolves.toMatchObject({ ok: true })
    expect(useMockSessionStore.getState().user?.displayName).toBe('Jordan Saving')

    const obsolete = useMockSessionStore.getState().updateAccountProfile({
      fullName: 'Jordan Obsolete',
      avatar: null,
      delayMs: 20,
    })
    useMockSessionStore.getState().signInMock({ ...GITHUB_USER }, { onboardingStatus: 'completed' })
    await expect(obsolete).resolves.toEqual({ ok: false, reason: 'stale-account' })
    expect(useMockSessionStore.getState().user?.id).toBe(GITHUB_USER.id)
    expect(storedUser()?.displayName).toBe('Alex Rivera')
  })

  it('cannot resurrect an account deleted while a profile save was pending', async () => {
    signIn()
    const pending = useMockSessionStore.getState().updateAccountProfile({
      fullName: 'Ghost Profile',
      avatar: null,
      delayMs: 20,
    })
    const service = createMockAccountService()
    await service.deleteAccount({ accountId: GOOGLE_USER.id, confirmation: 'DELETE' })
    useMockSessionStore.getState().signOut()

    await expect(pending).resolves.toEqual({ ok: false, reason: 'stale-account' })
    expect(loadPersistedSession().status).toBe('missing')
    expect(useMockSessionStore.getState().user).toBeNull()
  })

  it('preserves the previous committed profile when browser persistence fails', async () => {
    signIn()
    const before = useMockSessionStore.getState().user
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError')
    })

    const result = await useMockSessionStore.getState().updateAccountProfile({
      fullName: 'Jordan Lost',
      avatar: null,
    })
    setItem.mockRestore()

    expect(result).toEqual({ ok: false, reason: 'storage' })
    expect(useMockSessionStore.getState().user).toEqual(before)
    expect(storedUser()?.displayName).toBe('Jordan Lee')
  })
})

describe('F18 scoped simulated account deletion', () => {
  it('deletes only the intended account, session, and owner-scoped projects', async () => {
    signIn()
    seedMockProjectLibrary({ ownerId: GOOGLE_USER.id })
    seedMockProjectLibrary({ ownerId: GITHUB_USER.id })
    window.localStorage.setItem('specenter.theme', 'dark')
    const clearSpy = vi.spyOn(Storage.prototype, 'clear')

    const service = createMockAccountService()
    const result = await service.deleteAccount({
      accountId: GOOGLE_USER.id,
      confirmation: 'DELETE',
    })

    expect(result.removedProjectCount).toBeGreaterThan(0)
    expect(loadPersistedSession().status).toBe('missing')
    const envelope = JSON.parse(window.localStorage.getItem(MOCK_PROJECTS_STORAGE_KEY) ?? '{}') as {
      owners: Record<string, unknown>
    }
    expect(envelope.owners[GOOGLE_USER.id]).toBeUndefined()
    expect(envelope.owners[GITHUB_USER.id]).toBeDefined()
    expect(window.localStorage.getItem('specenter.theme')).toBe('dark')
    expect(clearSpy).not.toHaveBeenCalled()
  })

  it('requires exact confirmation and keeps data unchanged on failure', async () => {
    signIn()
    seedMockProjectLibrary({ ownerId: GOOGLE_USER.id })
    const service = createMockAccountService()
    const beforeProjects = window.localStorage.getItem(MOCK_PROJECTS_STORAGE_KEY)

    await expect(
      service.deleteAccount({ accountId: GOOGLE_USER.id, confirmation: 'delete' }),
    ).rejects.toMatchObject({ reason: 'invalid-confirmation' })
    expect(loadPersistedSession().status).toBe('ok')
    expect(window.localStorage.getItem(MOCK_PROJECTS_STORAGE_KEY)).toBe(beforeProjects)

    const failing = createMockAccountService({ deletionOutcome: 'failure' })
    await expect(
      failing.deleteAccount({ accountId: GOOGLE_USER.id, confirmation: 'DELETE' }),
    ).rejects.toBeInstanceOf(AccountDeletionError)
    expect(loadPersistedSession().status).toBe('ok')
    expect(window.localStorage.getItem(MOCK_PROJECTS_STORAGE_KEY)).toBe(beforeProjects)
  })

  it('does not broad-clear unreadable project storage', async () => {
    signIn()
    window.localStorage.setItem(MOCK_PROJECTS_STORAGE_KEY, '{broken')
    const service = createMockAccountService()

    await expect(
      service.deleteAccount({ accountId: GOOGLE_USER.id, confirmation: 'DELETE' }),
    ).rejects.toMatchObject({ reason: 'storage' })
    expect(window.localStorage.getItem(MOCK_PROJECTS_STORAGE_KEY)).toBe('{broken')
    expect(loadPersistedSession().status).toBe('ok')
  })

  it('rolls back owner projects when session removal fails', async () => {
    signIn()
    seedMockProjectLibrary({ ownerId: GOOGLE_USER.id })
    const beforeProjects = window.localStorage.getItem(MOCK_PROJECTS_STORAGE_KEY)
    const removeItem = vi
      .spyOn(Storage.prototype, 'removeItem')
      .mockImplementation((key: string) => {
        if (key === MOCK_SESSION_STORAGE_KEY) {
          throw new Error('restricted')
        }
      })

    const service = createMockAccountService()
    await expect(
      service.deleteAccount({ accountId: GOOGLE_USER.id, confirmation: 'DELETE' }),
    ).rejects.toMatchObject({ reason: 'storage', partial: false })
    removeItem.mockRestore()

    expect(window.localStorage.getItem(MOCK_PROJECTS_STORAGE_KEY)).toBe(beforeProjects)
    expect(loadPersistedSession().status).toBe('ok')
  })

  it('prevents duplicate deletion operations deterministically', async () => {
    signIn()
    seedMockProjectLibrary({ ownerId: GOOGLE_USER.id })
    const service = createMockAccountService()

    const results = await Promise.allSettled([
      service.deleteAccount({ accountId: GOOGLE_USER.id, confirmation: 'DELETE' }),
      service.deleteAccount({ accountId: GOOGLE_USER.id, confirmation: 'DELETE' }),
    ])

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1)
    expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1)
    expect(loadPersistedSession().status).toBe('missing')
  })

  it('removes exactly one owner library through the project helper', () => {
    seedMockProjectLibrary({ ownerId: GOOGLE_USER.id })
    seedMockProjectLibrary({ ownerId: GITHUB_USER.id })
    const deletion = deleteMockProjectLibraryForOwner(GOOGLE_USER.id)
    expect(deletion.removed).toBe(true)
    expect(deletion.projectIds.length).toBeGreaterThan(0)
    const envelope = JSON.parse(deletion.nextRaw ?? '{}') as {
      owners: Record<string, unknown>
    }
    expect(envelope.owners[GITHUB_USER.id]).toBeDefined()
  })
})
