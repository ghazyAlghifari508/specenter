import { OnboardingPreferencesSchema, type OnboardingPreferences } from '@/schemas/auth-onboarding'

export interface SaveOnboardingRequest {
  userId: string
  preferences: OnboardingPreferences
  outcomeOverride?: 'success' | 'save-failed'
  delayMs?: number
}

export type SaveOnboardingResult =
  | {
      ok: true
      savedPreferences: OnboardingPreferences
      savedAt: string
    }
  | {
      ok: false
      message: string
    }

export interface OnboardingService {
  savePreferences: (request: SaveOnboardingRequest) => Promise<SaveOnboardingResult>
}

const DEFAULT_SAVE_DELAY_MS = 320
const SAVE_FAILURE_MESSAGE = "Couldn't save your preferences. Please try again."

function wait(ms: number): Promise<void> {
  if (ms <= 0) {
    return Promise.resolve()
  }
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

export function createMockOnboardingService(): OnboardingService {
  return {
    async savePreferences(request: SaveOnboardingRequest): Promise<SaveOnboardingResult> {
      const delay = request.delayMs ?? DEFAULT_SAVE_DELAY_MS
      await wait(delay)

      if (request.outcomeOverride === 'save-failed' || !request.userId.trim()) {
        return {
          ok: false,
          message: SAVE_FAILURE_MESSAGE,
        }
      }

      const parsed = OnboardingPreferencesSchema.safeParse(request.preferences)
      if (!parsed.success) {
        return {
          ok: false,
          message: SAVE_FAILURE_MESSAGE,
        }
      }

      return {
        ok: true,
        savedPreferences: parsed.data,
        savedAt: new Date().toISOString(),
      }
    },
  }
}

export const mockOnboardingService: OnboardingService = createMockOnboardingService()
