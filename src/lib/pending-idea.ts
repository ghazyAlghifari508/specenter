import {
  DEFAULT_PROJECT_PLATFORM,
  ProjectPlatformSchema,
  type ProjectPlatform,
} from '@/schemas/project'

export const PENDING_IDEA_STORAGE_KEY = 'specenter.pending-idea'

export interface PendingIdeaDraft {
  idea: string
  platform: ProjectPlatform
  savedAt: string
}

function getStorage(): Storage | null {
  if (typeof window === 'undefined') {
    return null
  }
  try {
    return window.sessionStorage
  } catch {
    return null
  }
}

function writePendingIdeaDraft(draft: PendingIdeaDraft): PendingIdeaDraft {
  const storage = getStorage()
  if (storage) {
    try {
      storage.setItem(PENDING_IDEA_STORAGE_KEY, JSON.stringify(draft))
    } catch {
      // Ignore storage quota or private browsing errors cleanly.
    }
  }
  return draft
}

function normalizePendingPlatform(platform: ProjectPlatform): ProjectPlatform {
  const parsedPlatform = ProjectPlatformSchema.safeParse(platform)
  return parsedPlatform.success ? parsedPlatform.data : DEFAULT_PROJECT_PLATFORM
}

/**
 * Persist a non-empty submitted landing idea and its selected platform for
 * handoff into account onboarding and `/projects/new`.
 */
export function savePendingIdeaDraft(
  rawIdea: string,
  platform: ProjectPlatform = DEFAULT_PROJECT_PLATFORM,
): PendingIdeaDraft | null {
  const idea = rawIdea.trim()
  if (!idea) {
    return null
  }

  return writePendingIdeaDraft({
    idea,
    platform: normalizePendingPlatform(platform),
    savedAt: new Date().toISOString(),
  })
}

/**
 * Persist the composer platform selection before project creation, including
 * when no idea draft exists yet. Reuses the same pending-idea record so a
 * reload of `/projects/new` restores the selection without a second store.
 * Pass `ideaText` when the caller owns the current textarea value; omit it to
 * preserve an already pending idea.
 */
export function savePendingIdeaPlatform(
  platform: ProjectPlatform,
  ideaText?: string,
): PendingIdeaDraft {
  const existing = readPendingIdeaDraft()
  const idea = ideaText === undefined ? (existing?.idea ?? '') : ideaText.trim()
  return writePendingIdeaDraft({
    idea,
    platform: normalizePendingPlatform(platform),
    savedAt: new Date().toISOString(),
  })
}

/**
 * Read a previously saved landing idea draft from session storage, if present.
 * Legacy drafts without a platform resolve to the Web default.
 */
export function readPendingIdeaDraft(): PendingIdeaDraft | null {
  const storage = getStorage()
  if (!storage) {
    return null
  }

  try {
    const raw = storage.getItem(PENDING_IDEA_STORAGE_KEY)
    if (!raw) {
      return null
    }
    const parsed: unknown = JSON.parse(raw)
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      'idea' in parsed &&
      'savedAt' in parsed &&
      typeof parsed.idea === 'string' &&
      typeof parsed.savedAt === 'string'
    ) {
      const platformResult =
        'platform' in parsed ? ProjectPlatformSchema.safeParse(parsed.platform) : null
      // A platform-only record is valid for composer reload restoration; a
      // legacy record without an idea and without a valid platform is not.
      if (parsed.idea.trim().length === 0 && platformResult?.success !== true) {
        return null
      }
      return {
        idea: parsed.idea,
        platform: platformResult?.success === true ? platformResult.data : DEFAULT_PROJECT_PLATFORM,
        savedAt: parsed.savedAt,
      }
    }
    return null
  } catch {
    return null
  }
}

/**
 * Clear the pending landing idea draft once onboarding has consumed it.
 */
export function clearPendingIdeaDraft(): void {
  const storage = getStorage()
  if (!storage) {
    return
  }

  try {
    storage.removeItem(PENDING_IDEA_STORAGE_KEY)
  } catch {
    // Ignore storage removal errors.
  }
}

/**
 * Destination that surfaces a carried-over landing idea after authentication or
 * onboarding. An explicit internal redirect always wins.
 */
export function resolvePendingIdeaDestination(explicitRedirect: string | null): string | null {
  if (explicitRedirect) {
    return explicitRedirect
  }
  const pending = readPendingIdeaDraft()
  return pending && pending.idea.trim().length > 0 ? '/projects/new' : null
}
