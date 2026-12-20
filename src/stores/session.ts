import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect } from 'react'
import { create } from 'zustand'
import type { AccountProfile } from '@/schemas/account'
import {
  DEFAULT_ONBOARDING_PREFERENCES,
  normalizeOnboardingPreferences,
  type OnboardingPreferences,
  type OnboardingStatus,
  type OnboardingStep,
  type SessionSnapshot,
  type SessionUser,
} from '@/schemas/auth-onboarding'
import { clearLegacyMockSessionStorage } from '@/lib/legacy-storage'
import { authClient } from '@/lib/auth-client'
import { fetchSessionSnapshot } from '@/services/auth-functions'

export type SessionAuthStatus = 'initializing' | 'unauthenticated' | 'authenticated'

export interface SessionState {
  status: SessionAuthStatus
  user: SessionUser | null
  onboardingStatus: OnboardingStatus
  currentStep: OnboardingStep
  draftPreferences: OnboardingPreferences
  committedPreferences: OnboardingPreferences | null
  /** Applies a server-resolved snapshot. The only way to become authenticated. */
  applySnapshot: (snapshot: SessionSnapshot | null) => void
  /** Clears all account-scoped client state after the server session ends. */
  clearSession: () => void
  setStep: (step: OnboardingStep) => void
  updateDraft: (updater: (current: OnboardingPreferences) => OnboardingPreferences) => void
  /** Records onboarding committed by the server; never called before success. */
  applyCommittedOnboarding: (
    status: Extract<OnboardingStatus, 'completed' | 'skipped'>,
    preferences: OnboardingPreferences | null,
  ) => void
  syncAccountProfile: (profile: AccountProfile) => void
  /** Test seam: seeds a validated-looking snapshot. Grants nothing server-side. */
  signInForTests: (
    user: Pick<SessionUser, 'id' | 'displayName' | 'email' | 'provider'> & Partial<SessionUser>,
    options?: {
      onboardingStatus?: OnboardingStatus
      committedPreferences?: OnboardingPreferences | null
      isAdmin?: boolean
    },
  ) => void
  resetForTests: () => void
}

const EMPTY_STATE = {
  status: 'initializing' as const,
  user: null,
  onboardingStatus: 'not-started' as const,
  currentStep: 1 as OnboardingStep,
  draftPreferences: DEFAULT_ONBOARDING_PREFERENCES,
  committedPreferences: null,
}

export const useSessionStore = create<SessionState>((set, get) => ({
  ...EMPTY_STATE,

  applySnapshot(snapshot) {
    if (!snapshot) {
      set({ ...EMPTY_STATE, status: 'unauthenticated' })
      return
    }
    const committed = snapshot.committedPreferences
      ? normalizeOnboardingPreferences(snapshot.committedPreferences)
      : null
    set({
      status: 'authenticated',
      user: snapshot.user,
      onboardingStatus: snapshot.onboardingStatus,
      currentStep: 1,
      draftPreferences: committed ?? DEFAULT_ONBOARDING_PREFERENCES,
      committedPreferences: committed,
    })
  },

  clearSession() {
    set({ ...EMPTY_STATE, status: 'unauthenticated' })
  },

  setStep(step) {
    const current = get()
    set({
      onboardingStatus:
        current.onboardingStatus === 'not-started' ? 'in-progress' : current.onboardingStatus,
      currentStep: step,
    })
  },

  updateDraft(updater) {
    const current = get()
    set({
      onboardingStatus:
        current.onboardingStatus === 'not-started' ? 'in-progress' : current.onboardingStatus,
      draftPreferences: normalizeOnboardingPreferences(updater(current.draftPreferences)),
    })
  },

  applyCommittedOnboarding(status, preferences) {
    const normalized = preferences ? normalizeOnboardingPreferences(preferences) : null
    set({
      onboardingStatus: status,
      committedPreferences: normalized,
      draftPreferences: normalized ?? get().draftPreferences,
    })
  },

  /**
   * Mirrors a profile the server already committed into the session identity.
   * The write itself belongs to the account service; this only keeps the
   * displayed identity coherent with the canonical record.
   */
  syncAccountProfile(profile) {
    const current = get()
    if (current.status !== 'authenticated' || !current.user || current.user.id !== profile.id) {
      return
    }
    set({
      user: {
        ...current.user,
        displayName: profile.fullName,
        avatar: profile.avatar,
        providerAccountId: profile.providerAccountId,
        providerUsername: profile.providerUsername,
        profileUpdatedAt: profile.updatedAt,
        profileRevision: profile.revision,
      },
    })
  },

  signInForTests(user, options) {
    const snapshotUser: SessionUser = {
      avatar: null,
      providerAccountId: `${user.provider}:${user.id}`,
      providerUsername: null,
      profileUpdatedAt: '2024-01-01T00:00:00.000Z',
      profileRevision: 0,
      isAdmin: options?.isAdmin ?? false,
      ...user,
    }
    get().applySnapshot({
      user: snapshotUser,
      onboardingStatus: options?.onboardingStatus ?? 'not-started',
      committedPreferences: options?.committedPreferences ?? null,
    })
  },

  resetForTests() {
    set({ ...EMPTY_STATE })
  },
}))

/** Query key for the authoritative session snapshot. */
export const sessionQueryKey = ['session-snapshot'] as const

/**
 * Root session bootstrap.
 *
 * Seeds the query cache from the server snapshot, then mirrors it into the
 * presentation store. The store is only written on the client: during SSR the
 * store stays `initializing`, so no user-specific state can leak between
 * requests and no wrong identity is ever rendered.
 */
export function useSessionBootstrap(): void {
  const queryClient = useQueryClient()
  const { data, isPending } = useQuery({
    queryKey: sessionQueryKey,
    queryFn: () => fetchSessionSnapshot(),
    staleTime: 30_000,
    retry: false,
  })

  useEffect(() => {
    clearLegacyMockSessionStorage()
  }, [])

  useEffect(() => {
    if (isPending) {
      return
    }
    useSessionStore.getState().applySnapshot(data ?? null)
  }, [data, isPending])

  useEffect(() => {
    const onPageHide = () => {
      queryClient.setQueryData(sessionQueryKey, undefined)
    }
    window.addEventListener('pagehide', onPageHide)
    return () => window.removeEventListener('pagehide', onPageHide)
  }, [queryClient])
}

/**
 * Ends the real session, then drops every account-scoped client cache entry so
 * the next account cannot observe the previous account's data.
 */
export function useSignOut(): () => Promise<void> {
  const queryClient = useQueryClient()

  return useCallback(async () => {
    try {
      await authClient.signOut()
    } catch {
      // The local session is cleared regardless; the server cookie is
      // invalidated by Better Auth on a successful response.
    }
    queryClient.clear()
    useSessionStore.getState().clearSession()
  }, [queryClient])
}
