export const ADMIN_SIDEBAR_STORAGE_KEY = 'specenter.admin-sidebar.v1'

export type AdminSidebarPreference = 'expanded' | 'collapsed'

type AdminStorage = Partial<Pick<Storage, 'getItem' | 'setItem'>>
type AdminPreferenceListener = () => void

const listeners = new Set<AdminPreferenceListener>()

function resolveStorage(storage?: AdminStorage | null): AdminStorage | null {
  if (storage !== undefined) {
    return storage
  }
  if (typeof window === 'undefined') {
    return null
  }
  try {
    return window.localStorage
  } catch {
    return null
  }
}

export function readAdminSidebarPreference(storage?: AdminStorage | null): AdminSidebarPreference {
  const resolved = resolveStorage(storage)
  if (!resolved) {
    return 'expanded'
  }
  try {
    return resolved.getItem?.(ADMIN_SIDEBAR_STORAGE_KEY) === 'collapsed' ? 'collapsed' : 'expanded'
  } catch {
    return 'expanded'
  }
}

export function writeAdminSidebarPreference(
  preference: AdminSidebarPreference,
  storage?: AdminStorage | null,
): void {
  const resolved = resolveStorage(storage)
  if (!resolved) {
    return
  }
  try {
    resolved.setItem?.(ADMIN_SIDEBAR_STORAGE_KEY, preference)
  } catch {
    // Storage restrictions must not block the shell preference toggle.
  }
}

export function subscribeAdminSidebarPreference(listener: AdminPreferenceListener): () => void {
  listeners.add(listener)
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', listener)
  }
  return () => {
    listeners.delete(listener)
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', listener)
    }
  }
}

/** Stable primitive snapshot; the server starts expanded to avoid hydration drift. */
export function getAdminSidebarPreferenceSnapshot(): AdminSidebarPreference {
  return readAdminSidebarPreference()
}

export function getAdminSidebarPreferenceServerSnapshot(): AdminSidebarPreference {
  return 'expanded'
}

export function setAdminSidebarPreference(preference: AdminSidebarPreference): void {
  writeAdminSidebarPreference(preference)
  for (const listener of listeners) {
    listener()
  }
}
