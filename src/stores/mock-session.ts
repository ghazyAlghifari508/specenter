import { useEffect } from 'react'
import { create } from 'zustand'
import {
  DEFAULT_ONBOARDING_PREFERENCES,
  PersistedMockSessionSchema,
  sanitizeInternalRedirect,
  type CodingTool,
  type MockSessionUser,
  type OnboardingPreferences,
  type OnboardingStatus,
  type OnboardingStep,
  type PersistedMockSession,
} from '@/schemas/auth-onboarding'

export const MOCK_SESSION_STORAGE_KEY = 'specenter.mock-session.v1'

export type MockSessionAuthStatus = 'initializing' | 'unauthenticated' | 'authenticated'

export interface MockSessionState {
  status: MockSessionAuthStatus
  hasHydrated: boolean
  user: MockSessionUser | null
  onboardingStatus: OnboardingStatus
  currentStep: OnboardingStep
  draftPreferences: OnboardingPreferences
  committedPreferences: OnboardingPreferences | null
  hydrateFromStorage: (force?: boolean) => void
  signInMock: (
    user: MockSessionUser,
    options?: {
      onboardingStatus?: OnboardingStatus
      committedPreferences?: OnboardingPreferences | null
    },
  ) => void
  signOut: () => void
  setStep: (step: OnboardingStep) => void
  updateDraft: (updater: (current: OnboardingPreferences) => OnboardingPreferences) => void
  completeOnboarding: (preferences: OnboardingPreferences) => void
  skipOnboarding: () => void
  resetForTests: (clearStorage?: boolean) => void
}

function getSafeLocalStorage(): Storage | null {
  if (typeof window === 'undefined') {
    return null
  }
  try {
    return window.localStorage
  } catch {
    return null
  }
}

function uniqueItems<T extends string>(items: readonly T[]): T[] {
  return Array.from(new Set(items))
}

export function normalizeOnboardingPreferences(
  preferences: OnboardingPreferences,
): OnboardingPreferences {
  const dedupedTools = uniqueItems(preferences.codingTools)
  let normalizedTools: CodingTool[] = dedupedTools
  if (dedupedTools.includes('none-yet') && dedupedTools.length > 1) {
    normalizedTools =
      preferences.codingTools[preferences.codingTools.length - 1] === 'none-yet'
        ? ['none-yet']
        : dedupedTools.filter((item) => item !== 'none-yet')
  }

  return {
    role: preferences.role ?? null,
    experienceLevel: preferences.experienceLevel ?? null,
    codingTools: normalizedTools,
    planningHabit: preferences.planningHabit ?? null,
    softwareTypes: uniqueItems(preferences.softwareTypes),
    planningGoals: uniqueItems(preferences.planningGoals),
  }
}

function writePersistedSession(state: {
  user: MockSessionUser | null
  onboardingStatus: OnboardingStatus
  currentStep: OnboardingStep
  draftPreferences: OnboardingPreferences
  committedPreferences: OnboardingPreferences | null
}) {
  const storage = getSafeLocalStorage()
  if (!storage) {
    return
  }

  const payload: PersistedMockSession = {
    version: 1,
    user: state.user,
    onboardingStatus: state.onboardingStatus,
    currentStep: state.currentStep,
    draftPreferences: state.draftPreferences,
    committedPreferences: state.committedPreferences,
    updatedAt: new Date().toISOString(),
  }

  try {
    storage.setItem(MOCK_SESSION_STORAGE_KEY, JSON.stringify(payload))
  } catch {
    // Ignore storage write quota errors cleanly in prototype mode.
  }
}

function readPersistedSession(): PersistedMockSession | null {
  const storage = getSafeLocalStorage()
  if (!storage) {
    return null
  }

  try {
    const raw = storage.getItem(MOCK_SESSION_STORAGE_KEY)
    if (!raw) {
      return null
    }
    const parsedJson: unknown = JSON.parse(raw)
    const validated = PersistedMockSessionSchema.safeParse(parsedJson)
    if (!validated.success) {
      storage.removeItem(MOCK_SESSION_STORAGE_KEY)
      return null
    }
    return validated.data
  } catch {
    try {
      storage.removeItem(MOCK_SESSION_STORAGE_KEY)
    } catch {
      // Ignore cleanup errors.
    }
    return null
  }
}

export function resolvePostAuthDestination(
  onboardingStatus: OnboardingStatus,
  intendedRedirect?: string | null,
): string {
  const safeRedirect = sanitizeInternalRedirect(intendedRedirect)
  if (onboardingStatus === 'completed' || onboardingStatus === 'skipped') {
    return safeRedirect ?? '/app'
  }
  if (safeRedirect) {
    return `/onboarding?redirect=${encodeURIComponent(safeRedirect)}`
  }
  return '/onboarding'
}

export const useMockSessionStore = create<MockSessionState>((set, get) => ({
  status: 'initializing',
  hasHydrated: false,
  user: null,
  onboardingStatus: 'not-started',
  currentStep: 1,
  draftPreferences: DEFAULT_ONBOARDING_PREFERENCES,
  committedPreferences: null,

  hydrateFromStorage(force = false) {
    const current = get()
    if (current.hasHydrated && !force) {
      return
    }

    const persisted = readPersistedSession()
    if (!persisted || !persisted.user) {
      set({
        status: 'unauthenticated',
        hasHydrated: true,
        user: null,
        onboardingStatus: 'not-started',
        currentStep: 1,
        draftPreferences: DEFAULT_ONBOARDING_PREFERENCES,
        committedPreferences: null,
      })
      return
    }

    set({
      status: 'authenticated',
      hasHydrated: true,
      user: persisted.user,
      onboardingStatus: persisted.onboardingStatus,
      currentStep: persisted.currentStep,
      draftPreferences: normalizeOnboardingPreferences(persisted.draftPreferences),
      committedPreferences: persisted.committedPreferences
        ? normalizeOnboardingPreferences(persisted.committedPreferences)
        : null,
    })
  },

  signInMock(user, options) {
    const onboardingStatus = options?.onboardingStatus ?? 'not-started'
    const committedPreferences = options?.committedPreferences
      ? normalizeOnboardingPreferences(options.committedPreferences)
      : null
    const nextState = {
      status: 'authenticated' as const,
      hasHydrated: true,
      user,
      onboardingStatus,
      currentStep: 1 as OnboardingStep,
      draftPreferences: committedPreferences ?? DEFAULT_ONBOARDING_PREFERENCES,
      committedPreferences,
    }
    set(nextState)
    writePersistedSession(nextState)
  },

  signOut() {
    const storage = getSafeLocalStorage()
    if (storage) {
      try {
        storage.removeItem(MOCK_SESSION_STORAGE_KEY)
      } catch {
        // Ignore storage removal errors.
      }
    }
    set({
      status: 'unauthenticated',
      hasHydrated: true,
      user: null,
      onboardingStatus: 'not-started',
      currentStep: 1,
      draftPreferences: DEFAULT_ONBOARDING_PREFERENCES,
      committedPreferences: null,
    })
  },

  setStep(step) {
    const current = get()
    const nextOnboardingStatus: OnboardingStatus =
      current.onboardingStatus === 'not-started' ? 'in-progress' : current.onboardingStatus
    const nextState = {
      user: current.user,
      onboardingStatus: nextOnboardingStatus,
      currentStep: step,
      draftPreferences: current.draftPreferences,
      committedPreferences: current.committedPreferences,
    }
    set(nextState)
    if (current.user) {
      writePersistedSession(nextState)
    }
  },

  updateDraft(updater) {
    const current = get()
    const updated = normalizeOnboardingPreferences(updater(current.draftPreferences))
    const nextOnboardingStatus: OnboardingStatus =
      current.onboardingStatus === 'not-started' ? 'in-progress' : current.onboardingStatus
    const nextState = {
      user: current.user,
      onboardingStatus: nextOnboardingStatus,
      currentStep: current.currentStep,
      draftPreferences: updated,
      committedPreferences: current.committedPreferences,
    }
    set(nextState)
    if (current.user) {
      writePersistedSession(nextState)
    }
  },

  completeOnboarding(preferences) {
    const current = get()
    const normalized = normalizeOnboardingPreferences(preferences)
    const nextState = {
      user: current.user,
      onboardingStatus: 'completed' as const,
      currentStep: current.currentStep,
      draftPreferences: normalized,
      committedPreferences: normalized,
    }
    set(nextState)
    if (current.user) {
      writePersistedSession(nextState)
    }
  },

  skipOnboarding() {
    const current = get()
    const nextState = {
      user: current.user,
      onboardingStatus: 'skipped' as const,
      currentStep: current.currentStep,
      draftPreferences: current.draftPreferences,
      committedPreferences: current.committedPreferences,
    }
    set(nextState)
    if (current.user) {
      writePersistedSession(nextState)
    }
  },

  resetForTests(clearStorage = true) {
    if (clearStorage) {
      const storage = getSafeLocalStorage()
      if (storage) {
        try {
          storage.removeItem(MOCK_SESSION_STORAGE_KEY)
        } catch {
          // Ignore storage errors.
        }
      }
    }
    set({
      status: 'initializing',
      hasHydrated: false,
      user: null,
      onboardingStatus: 'not-started',
      currentStep: 1,
      draftPreferences: DEFAULT_ONBOARDING_PREFERENCES,
      committedPreferences: null,
    })
  },
}))

export function useMockSessionHydration() {
  useEffect(() => {
    useMockSessionStore.getState().hydrateFromStorage()
  }, [])
}
