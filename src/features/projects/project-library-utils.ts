import type { ProjectLifecycle, ProjectRecord, ProjectSortOption } from '@/schemas/project'

export const SORT_OPTION_LABELS: Record<ProjectSortOption, string> = {
  'last-modified': 'Last modified',
  'recently-created': 'Recently created',
  'name-asc': 'Name A–Z',
  'name-desc': 'Name Z–A',
}

export const SORT_OPTIONS: ReadonlyArray<{ value: ProjectSortOption; label: string }> = [
  { value: 'last-modified', label: 'Last modified' },
  { value: 'recently-created', label: 'Recently created' },
  { value: 'name-asc', label: 'Name A–Z' },
  { value: 'name-desc', label: 'Name Z–A' },
]

/**
 * Derive compact uppercase initials from a synthetic user display name.
 */
export function getUserInitials(displayName: string): string {
  const parts = displayName.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) {
    return 'U'
  }
  if (parts.length === 1) {
    return (parts[0] ?? 'U').slice(0, 2).toUpperCase()
  }
  const first = parts[0]?.charAt(0) ?? ''
  const last = parts[parts.length - 1]?.charAt(0) ?? ''
  return `${first}${last}`.toUpperCase()
}

export function formatProjectCount(count: number): string {
  return `${count} ${count === 1 ? 'project' : 'projects'}`
}

/**
 * Collection-scoped case-insensitive search matching project names cleanly.
 * Normalizes surrounding whitespace and avoids mixing archived items into active search.
 */
export function filterProjects(
  projects: readonly ProjectRecord[],
  options: {
    lifecycle: ProjectLifecycle
    searchQuery: string
  },
): ProjectRecord[] {
  const normalizedQuery = options.searchQuery.trim().toLowerCase()
  return projects.filter((project) => {
    if (project.lifecycle !== options.lifecycle) {
      return false
    }
    if (!normalizedQuery) {
      return true
    }
    return project.name.toLowerCase().includes(normalizedQuery)
  })
}

export function sortProjects(
  projects: readonly ProjectRecord[],
  sortBy: ProjectSortOption,
): ProjectRecord[] {
  const copy = [...projects]
  copy.sort((a, b) => {
    let comparison = 0
    if (sortBy === 'last-modified') {
      comparison = Date.parse(b.updatedAt) - Date.parse(a.updatedAt)
    } else if (sortBy === 'recently-created') {
      comparison = Date.parse(b.createdAt) - Date.parse(a.createdAt)
    } else if (sortBy === 'name-asc') {
      comparison = a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
    } else if (sortBy === 'name-desc') {
      comparison = b.name.localeCompare(a.name, undefined, { sensitivity: 'base' })
    }
    if (comparison !== 0) {
      return comparison
    }
    return a.id.localeCompare(b.id)
  })
  return copy
}

export function formatProjectMetadataLabel(
  project: Pick<ProjectRecord, 'lifecycle' | 'isDraft' | 'updatedAt'>,
  nowMs = Date.now(),
): string {
  if (project.lifecycle === 'archived') {
    return 'Archived'
  }
  if (project.isDraft) {
    return 'Draft'
  }
  const updatedMs = Date.parse(project.updatedAt)
  if (!Number.isFinite(updatedMs)) {
    return 'Edited recently'
  }
  const diffSeconds = Math.max(0, Math.floor((nowMs - updatedMs) / 1000))
  if (diffSeconds < 60) {
    return 'Edited just now'
  }
  const diffMinutes = Math.floor(diffSeconds / 60)
  if (diffMinutes < 60) {
    return `Edited ${diffMinutes}m ago`
  }
  const diffHours = Math.floor(diffMinutes / 60)
  if (diffHours < 24) {
    return `Edited ${diffHours}h ago`
  }
  const diffDays = Math.floor(diffHours / 24)
  return `Edited ${diffDays}d ago`
}

export function resolveProjectOpenPath(project: Pick<ProjectRecord, 'id' | 'planningStage'>): {
  to: '/projects/$projectId'
  params: { projectId: string }
  search: { stage: ProjectRecord['planningStage'] }
} {
  return {
    to: '/projects/$projectId',
    params: { projectId: project.id },
    search: { stage: project.planningStage },
  }
}
