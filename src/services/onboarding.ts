import type { OnboardingPreferences } from '@/schemas/auth-onboarding'
import { commitOnboardingFn } from '@/services/auth-functions'

export interface SaveOnboardingRequest {
  skipped: boolean
  preferences?: OnboardingPreferences
}

export type SaveOnboardingResult =
  | {
      ok: true
      onboardingStatus: 'completed' | 'skipped'
      committedPreferences: OnboardingPreferences | null
    }
  | { ok: false; message: string }

export interface OnboardingService {
  savePreferences: (request: SaveOnboardingRequest) => Promise<SaveOnboardingResult>
}

const SAVE_FAILURE_MESSAGE = "Couldn't save your preferences. Please try again."
const SESSION_FAILURE_MESSAGE = 'Your session expired. Sign in again to continue.'

/**
 * Persists onboarding through the authenticated server boundary.
 *
 * Success means the server committed the preferences for the session's own
 * account. Nothing is reported as complete before that response.
 */
export const serverOnboardingService: OnboardingService = {
  async savePreferences(request) {
    try {
      const result = await commitOnboardingFn({
        data: {
          skipped: request.skipped,
          ...(request.preferences ? { preferences: request.preferences } : {}),
        },
      })
      if (!result.ok) {
        return {
          ok: false,
          message: result.reason === 'session' ? SESSION_FAILURE_MESSAGE : SAVE_FAILURE_MESSAGE,
        }
      }
      return {
        ok: true,
        onboardingStatus: result.onboardingStatus,
        committedPreferences: result.committedPreferences,
      }
    } catch {
      return { ok: false, message: SAVE_FAILURE_MESSAGE }
    }
  },
}
