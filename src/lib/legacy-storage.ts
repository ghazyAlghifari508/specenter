/**
 * Obsolete prototype authentication storage.
 *
 * The mock session blob was the previous authentication authority. It is no
 * longer read anywhere; removing the key guarantees a stale browser copy can
 * never be mistaken for a real session.
 */
export const LEGACY_MOCK_SESSION_STORAGE_KEY = 'specenter.mock-session.v1'

export function clearLegacyMockSessionStorage(): void {
  if (typeof window === 'undefined') {
    return
  }
  try {
    window.localStorage.removeItem(LEGACY_MOCK_SESSION_STORAGE_KEY)
  } catch {
    // Restricted storage: nothing to clear, and nothing reads this key.
  }
}
