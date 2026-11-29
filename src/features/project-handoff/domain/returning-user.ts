const OPENED_STORAGE_KEY = 'specenter.implementation-handoff-opened.v1'

interface OpenedProjects {
  version: 1
  projects: Record<string, { firstOpenedAt: string; lastOpenedAt: string }>
}

function getStorage(): Storage | null {
  if (typeof window === 'undefined') {
    return null
  }
  try {
    return window.localStorage
  } catch {
    return null
  }
}

function readOpened(): OpenedProjects {
  const storage = getStorage()
  if (!storage) {
    return { version: 1, projects: {} }
  }
  try {
    const raw = storage.getItem(OPENED_STORAGE_KEY)
    if (!raw) {
      return { version: 1, projects: {} }
    }
    const parsed = JSON.parse(raw) as Partial<OpenedProjects>
    return { version: 1, projects: parsed.projects ?? {} }
  } catch {
    return { version: 1, projects: {} }
  }
}

/** A returning user is a project whose implementation handoff was opened before. */
export function hasOpenedImplementationHandoff(projectId: string): boolean {
  return Boolean(readOpened().projects[projectId])
}

export function markImplementationHandoffOpened(
  projectId: string,
  nowIso = new Date().toISOString(),
): void {
  const storage = getStorage()
  if (!storage) {
    return
  }
  const opened = readOpened()
  const existing = opened.projects[projectId]
  opened.projects[projectId] = {
    firstOpenedAt: existing?.firstOpenedAt ?? nowIso,
    lastOpenedAt: nowIso,
  }
  try {
    storage.setItem(OPENED_STORAGE_KEY, JSON.stringify(opened))
  } catch {
    // Best-effort preference storage.
  }
}

export function clearReturningUserForTests(): void {
  const storage = getStorage()
  storage?.removeItem(OPENED_STORAGE_KEY)
}
