/**
 * Safe browser storage access for client-side prototype stores.
 *
 * This is a storage primitive, not an authentication authority: it never
 * decides who the user is. Restricted or unavailable storage degrades to a
 * no-op instead of throwing.
 */
export function getSafeLocalStorage(): Storage | null {
  if (typeof window === 'undefined') {
    return null
  }
  try {
    const storage = window.localStorage
    const probeKey = '__specenter_storage_probe__'
    storage.setItem(probeKey, '1')
    storage.removeItem(probeKey)
    return storage
  } catch {
    return null
  }
}
