import {
  AccountDeletionError,
  AccountUnavailableError,
  AccountUpdateError,
  type AccountService,
} from '@/services/account'
import { fetchAccountProfile, saveAccountProfileFn } from '@/services/auth-functions'

/**
 * Account service backed by server functions.
 *
 * The server derives identity from the validated session; request fields
 * describe the intended profile change only.
 */
export const serverAccountService: AccountService = {
  async getProfile() {
    const result = await fetchAccountProfile()
    if (!result.ok) {
      throw new AccountUnavailableError(
        result.reason === 'session' ? 'missing-session' : 'unavailable',
      )
    }
    return result.profile
  },

  async updateProfile(request) {
    const result = await saveAccountProfileFn({
      data: {
        fullName: request.fullName,
        avatar: request.avatar,
        expectedRevision: request.expectedRevision,
      },
    })
    if (!result.ok) {
      if (result.reason === 'session') {
        throw new AccountUnavailableError('missing-session')
      }
      if (result.reason === 'unavailable') {
        throw new AccountUnavailableError('unavailable')
      }
      throw new AccountUpdateError(result.reason)
    }
    return result.profile
  },

  async deleteAccount() {
    // Deleting an account requires deleting its projects, subscriptions, and
    // billing history first. Those operations do not exist server-side yet, so
    // this must never report success or touch local data.
    throw new AccountDeletionError('unavailable')
  },
}
