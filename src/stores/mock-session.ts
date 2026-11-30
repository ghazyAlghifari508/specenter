import { useEffect } from 'react'
import { create } from 'zustand'
import type { AccountProfile, AvatarReference } from '@/schemas/account'
import {
  DEFAULT_ONBOARDING_PREFERENCES,
  sanitizeInternalRedirect,
  type CodingTool,
  type MockSessionUser,
  type OnboardingPreferences,
  type OnboardingStatus,
  type OnboardingStep,
} from '@/schemas/auth-onboarding'
import { ACCOUNT_PROFILE_REVISION_FALLBACK } from '@/lib/account-identity'
import { AccountUpdateError, type AccountService } from '@/services/account'
import { mockAccountService } from '@/services/mock/account'
import {
  clearPersistedSession,
  MOCK_SESSION_STORAGE_KEY,
  readPersistedSession,
  writePersistedSession,
} from '@/services/mock/session-storage'

export { MOCK_SESSION_STORAGE_KEY }

export type MockSessionAuthStatus = 'initializing' | 'unauthenticated' | 'authenticated'

export interface UpdateAccountProfileInput {
  fullName: string
  avatar: AvatarReference | null
  /** Injected at the route/test boundary; defaults to the canonical mock service. */
  accountService?: AccountService
  delayMs?: number
}

export type MockAccountProfileUpdateResult =
  | { ok: true; profile: AccountProfile }
  | {
      ok: false
      reason: 'session' | 'busy' | 'invalid-name' | 'invalid-avatar' | 'stale-account' | 'storage'
    }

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
  updateAccountProfile: (
    input: UpdateAccountProfileInput,
  ) => Promise<MockAccountProfileUpdateResult>
  resetForTests: (clearStorage?: boolean) => void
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

const profileUpdatesInFlight = new Set<string>()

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
    clearPersistedSession()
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

  async updateAccountProfile(input) {
    const current = get()
    if (current.status !== 'authenticated' || !current.user) {
      return { ok: false, reason: 'session' }
    }

    const accountId = current.user.id
    if (profileUpdatesInFlight.has(accountId)) {
      return { ok: false, reason: 'busy' }
    }

    const expectedUpdatedAt = current.user.profileUpdatedAt ?? ACCOUNT_PROFILE_REVISION_FALLBACK
    const expectedRevision = current.user.profileRevision ?? 0
    profileUpdatesInFlight.add(accountId)

    try {
      const accountService = input.accountService ?? mockAccountService
      const profile = await accountService.updateProfile({
        accountId,
        fullName: input.fullName,
        avatar: input.avatar,
        expectedUpdatedAt,
        expectedRevision,
        delayMs: input.delayMs,
      })

      const latest = get()
      if (latest.status !== 'authenticated' || !latest.user || latest.user.id !== accountId) {
        return { ok: false, reason: 'stale-account' }
      }
      if ((latest.user.profileRevision ?? 0) !== expectedRevision) {
        return { ok: false, reason: 'stale-account' }
      }

      set({
        user: {
          ...latest.user,
          displayName: profile.fullName,
          avatar: profile.avatar,
          providerAccountId: profile.providerAccountId,
          providerUsername: profile.providerUsername,
          profileUpdatedAt: profile.updatedAt,
          profileRevision: profile.revision,
        },
      })
      return { ok: true, profile }
    } catch (error) {
      if (error instanceof AccountUpdateError) {
        return { ok: false, reason: error.reason }
      }
      return { ok: false, reason: 'storage' }
    } finally {
      profileUpdatesInFlight.delete(accountId)
    }
  },

  resetForTests(clearStorage = true) {
    if (clearStorage) {
      clearPersistedSession()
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
