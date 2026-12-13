import type { ExportArtifactKind, ExportFormat } from './export-snapshot'

export interface ExportPreference {
  selected: ExportArtifactKind[]
  requestedFormat: ExportFormat
}

const STORAGE_KEY = 'specenter.export-preference.v1'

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

function isArtifactKind(value: unknown): value is ExportArtifactKind {
  return value === 'prd' || value === 'ac' || value === 'design' || value === 'tasks'
}

export function readExportPreference(projectId: string): ExportPreference | null {
  const storage = getStorage()
  if (!storage) {
    return null
  }
  try {
    const raw = storage.getItem(STORAGE_KEY)
    if (!raw) {
      return null
    }
    const parsed = JSON.parse(raw) as Record<
      string,
      { selected?: unknown; requestedFormat?: unknown }
    >
    const item = parsed[projectId]
    if (!item || !Array.isArray(item.selected)) {
      return null
    }
    const selected = item.selected.filter(isArtifactKind)
    const requestedFormat: ExportFormat = item.requestedFormat === 'markdown' ? 'markdown' : 'zip'
    return { selected: [...new Set(selected)], requestedFormat }
  } catch {
    return null
  }
}

export function writeExportPreference(projectId: string, preference: ExportPreference): void {
  const storage = getStorage()
  if (!storage) {
    return
  }
  try {
    const raw = storage.getItem(STORAGE_KEY)
    const parsed = raw ? (JSON.parse(raw) as Record<string, ExportPreference>) : {}
    parsed[projectId] = preference
    storage.setItem(STORAGE_KEY, JSON.stringify(parsed))
  } catch {
    // Session preferences are optional and best effort.
  }
}
