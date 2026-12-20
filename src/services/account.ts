import type { AccountProfile, AvatarReference } from '@/schemas/account'

export interface GetAccountProfileRequest {
  accountId: string
  delayMs?: number
}

export interface UpdateAccountProfileRequest {
  accountId: string
  fullName: string
  avatar: AvatarReference | null
  /**
   * Committed profile revision the draft was derived from. A mismatch means a
   * newer operation already won and this one must not overwrite it.
   */
  expectedUpdatedAt: string | null
  expectedRevision: number
  delayMs?: number
}

export interface DeleteAccountRequest {
  accountId: string
  confirmation: string
}

export type AccountUnavailableReason = 'missing-session' | 'invalid-session' | 'unavailable'

export class AccountUnavailableError extends Error {
  readonly reason: AccountUnavailableReason

  constructor(reason: AccountUnavailableReason) {
    super(`Account profile unavailable: ${reason}`)
    this.name = 'AccountUnavailableError'
    this.reason = reason
  }
}

export type AccountUpdateFailureReason =
  | 'invalid-name'
  | 'invalid-avatar'
  | 'stale-account'
  | 'storage'

export class AccountUpdateError extends Error {
  readonly reason: AccountUpdateFailureReason

  constructor(reason: AccountUpdateFailureReason) {
    super(`Account profile update failed: ${reason}`)
    this.name = 'AccountUpdateError'
    this.reason = reason
  }
}

export type AccountDeletionFailureReason =
  | 'invalid-confirmation'
  | 'stale-account'
  | 'storage'
  | 'unavailable'

export class AccountDeletionError extends Error {
  readonly reason: AccountDeletionFailureReason
  /**
   * True when a rollback could not restore the previous project store, so the
   * UI must not claim that local data is unchanged.
   */
  readonly partial: boolean

  constructor(reason: AccountDeletionFailureReason, options?: { partial?: boolean }) {
    super(`Account deletion failed: ${reason}`)
    this.name = 'AccountDeletionError'
    this.reason = reason
    this.partial = options?.partial ?? false
  }
}

export interface AccountService {
  getProfile: (request: GetAccountProfileRequest) => Promise<AccountProfile>
  updateProfile: (request: UpdateAccountProfileRequest) => Promise<AccountProfile>
  /**
   * Destructive account removal. Rejects with `AccountDeletionError` and never
   * removes local data unless the server completed the full cascade.
   */
  deleteAccount: (request: DeleteAccountRequest) => Promise<void>
}
