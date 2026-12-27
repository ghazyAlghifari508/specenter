/**
 * S05 — external (CLI) progress synchronization guard for the Build workspace.
 *
 * While the browser holds unsaved local Build edits, a background project
 * refresh (polled to surface CLI task updates) must not overwrite the local
 * workspace. Once the pending save settles, the next refresh applies normally.
 */
export type WorkspaceSyncSaveStatus = 'saved' | 'saving' | 'dirty' | 'error'

export function shouldDeferExternalWorkspaceSync(input: {
  sameProject: boolean
  hasLocalWorkspace: boolean
  saveStatus: WorkspaceSyncSaveStatus
}): boolean {
  if (!input.sameProject || !input.hasLocalWorkspace) return false
  return input.saveStatus === 'dirty' || input.saveStatus === 'saving'
}
