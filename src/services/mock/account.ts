import {
  AvatarReferenceSchema,
  validateFullName,
  type AccountProfile,
  type AvatarReference,
} from '@/schemas/account'
import type { MockSessionUser } from '@/schemas/auth-onboarding'
import {
  ACCOUNT_PROFILE_REVISION_FALLBACK,
  resolveProviderAccountId,
  resolveProviderUsername,
  toAccountProfile,
} from '@/lib/account-identity'
import {
  AccountDeletionError,
  AccountUnavailableError,
  AccountUpdateError,
  type AccountService,
  type DeleteMockAccountRequest,
  type DeleteMockAccountResult,
  type GetAccountProfileRequest,
  type UpdateAccountProfileRequest,
} from '@/services/account'
import { deleteBillingRecordForAccount, restoreBillingRaw } from './billing-store'
import { deleteMockProjectLibraryForOwner, restoreMockProjectLibraryRaw } from './projects'
import {
  getSafeLocalStorage,
  loadPersistedSession,
  MOCK_SESSION_STORAGE_KEY,
  writePersistedSession,
} from './session-storage'

export interface MockAccountServiceOptions {
  delayMs?: number
  readOutcome?: 'success' | 'failure'
  updateOutcome?: 'success' | 'failure'
  deletionOutcome?: 'success' | 'failure'
}

const DEFAULT_DELAY_MS = 0

function wait(ms: number): Promise<void> {
  if (ms <= 0) {
    return Promise.resolve()
  }
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

function assertAvatar(avatar: AvatarReference | null): AvatarReference | null {
  if (avatar === null) {
    return null
  }
  const parsed = AvatarReferenceSchema.safeParse(avatar)
  if (!parsed.success) {
    throw new AccountUpdateError('invalid-avatar')
  }
  return parsed.data
}

export function createMockAccountService(options: MockAccountServiceOptions = {}): AccountService {
  function resolveDelay(requestDelay?: number): number {
    return requestDelay ?? options.delayMs ?? DEFAULT_DELAY_MS
  }

  return {
    async getProfile(request: GetAccountProfileRequest): Promise<AccountProfile> {
      await wait(resolveDelay(request.delayMs))
      if (options.readOutcome === 'failure') {
        throw new AccountUnavailableError('unavailable')
      }

      const loaded = loadPersistedSession()
      if (loaded.status === 'missing') {
        throw new AccountUnavailableError('missing-session')
      }
      if (loaded.status === 'invalid') {
        throw new AccountUnavailableError('invalid-session')
      }
      if (!loaded.session.user || loaded.session.user.id !== request.accountId) {
        throw new AccountUnavailableError('missing-session')
      }
      return toAccountProfile(loaded.session.user)
    },

    async updateProfile(request: UpdateAccountProfileRequest): Promise<AccountProfile> {
      await wait(resolveDelay(request.delayMs))
      if (options.updateOutcome === 'failure') {
        throw new AccountUpdateError('storage')
      }

      const validation = validateFullName(request.fullName)
      if (!validation.ok) {
        throw new AccountUpdateError('invalid-name')
      }
      const avatar = assertAvatar(request.avatar)

      const loaded = loadPersistedSession()
      if (loaded.status !== 'ok' || !loaded.session.user) {
        throw new AccountUpdateError('stale-account')
      }

      const currentUser = loaded.session.user
      if (currentUser.id !== request.accountId) {
        throw new AccountUpdateError('stale-account')
      }
      const currentRevision = currentUser.profileUpdatedAt ?? ACCOUNT_PROFILE_REVISION_FALLBACK
      const expectedRevisionMarker = request.expectedUpdatedAt ?? ACCOUNT_PROFILE_REVISION_FALLBACK
      const currentProfileRevision = currentUser.profileRevision ?? 0
      if (
        currentRevision !== expectedRevisionMarker ||
        currentProfileRevision !== request.expectedRevision
      ) {
        throw new AccountUpdateError('stale-account')
      }

      const updatedAt = new Date().toISOString()
      const nextUser: MockSessionUser = {
        ...currentUser,
        displayName: validation.value,
        avatar,
        providerAccountId: resolveProviderAccountId(currentUser),
        providerUsername: resolveProviderUsername(currentUser),
        profileUpdatedAt: updatedAt,
        profileRevision: currentProfileRevision + 1,
      }

      const persisted = writePersistedSession({
        ...loaded.session,
        user: nextUser,
      })
      if (!persisted) {
        throw new AccountUpdateError('storage')
      }

      return toAccountProfile(nextUser)
    },

    async deleteAccount(request: DeleteMockAccountRequest): Promise<DeleteMockAccountResult> {
      await wait(resolveDelay(request.delayMs))
      if (request.confirmation !== 'DELETE') {
        throw new AccountDeletionError('invalid-confirmation')
      }
      if (options.deletionOutcome === 'failure') {
        throw new AccountDeletionError('storage')
      }

      const storage = getSafeLocalStorage()
      if (!storage) {
        throw new AccountDeletionError('storage')
      }

      const loaded = loadPersistedSession()
      if (
        loaded.status !== 'ok' ||
        !loaded.session.user ||
        loaded.session.user.id !== request.accountId
      ) {
        throw new AccountDeletionError('stale-account')
      }

      let billingDeletion
      try {
        billingDeletion = deleteBillingRecordForAccount(request.accountId)
      } catch {
        throw new AccountDeletionError('storage')
      }

      let deletion
      try {
        deletion = deleteMockProjectLibraryForOwner(request.accountId)
      } catch {
        if (billingDeletion.removed) {
          try {
            restoreBillingRaw(billingDeletion.previousRaw)
          } catch {
            throw new AccountDeletionError('storage', { partial: true })
          }
        }
        throw new AccountDeletionError('storage')
      }

      try {
        storage.removeItem(MOCK_SESSION_STORAGE_KEY)
      } catch {
        let partial = false
        if (deletion.removed) {
          try {
            restoreMockProjectLibraryRaw(deletion.previousRaw)
          } catch {
            partial = true
          }
        }
        if (billingDeletion.removed) {
          try {
            restoreBillingRaw(billingDeletion.previousRaw)
          } catch {
            partial = true
          }
        }
        throw new AccountDeletionError('storage', { partial })
      }

      return {
        accountId: request.accountId,
        removedProjectCount: deletion.projectIds.length,
        deletedAt: new Date().toISOString(),
      }
    },
  }
}

export const mockAccountService: AccountService = createMockAccountService()
