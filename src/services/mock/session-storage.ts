import { PersistedMockSessionSchema, type PersistedMockSession } from '@/schemas/auth-onboarding'

export const MOCK_SESSION_STORAGE_KEY = 'specenter.mock-session.v1'

export function getSafeLocalStorage(): Storage | null {
  if (typeof window === 'undefined') {
    return null
  }
  try {
    return window.localStorage
  } catch {
    return null
  }
}

export type PersistedSessionLoad =
  | { status: 'ok'; session: PersistedMockSession }
  | { status: 'missing' }
  | { status: 'invalid' }

/**
 * Read the persisted mock session without destroying evidence: callers that
 * need F09 recovery semantics can decide whether to clear invalid data.
 */
export function loadPersistedSession(): PersistedSessionLoad {
  const storage = getSafeLocalStorage()
  if (!storage) {
    return { status: 'missing' }
  }

  let raw: string | null
  try {
    raw = storage.getItem(MOCK_SESSION_STORAGE_KEY)
  } catch {
    return { status: 'missing' }
  }
  if (!raw) {
    return { status: 'missing' }
  }

  try {
    const parsedJson: unknown = JSON.parse(raw)
    const validated = PersistedMockSessionSchema.safeParse(parsedJson)
    if (!validated.success) {
      return { status: 'invalid' }
    }
    return { status: 'ok', session: validated.data }
  } catch {
    return { status: 'invalid' }
  }
}

export function clearPersistedSession(): void {
  const storage = getSafeLocalStorage()
  if (!storage) {
    return
  }
  try {
    storage.removeItem(MOCK_SESSION_STORAGE_KEY)
  } catch {
    // Ignore storage removal errors.
  }
}

export function readPersistedSession(): PersistedMockSession | null {
  const loaded = loadPersistedSession()
  if (loaded.status === 'ok') {
    return loaded.session
  }
  if (loaded.status === 'invalid') {
    clearPersistedSession()
  }
  return null
}

export function writePersistedSession(state: {
  user: PersistedMockSession['user']
  onboardingStatus: PersistedMockSession['onboardingStatus']
  currentStep: PersistedMockSession['currentStep']
  draftPreferences: PersistedMockSession['draftPreferences']
  committedPreferences: PersistedMockSession['committedPreferences']
}): boolean {
  const storage = getSafeLocalStorage()
  if (!storage) {
    return false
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
    return true
  } catch {
    // Storage quota or restricted storage: report the failure to the caller.
    return false
  }
}
