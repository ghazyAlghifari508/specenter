import type { WorkspaceArtifactId } from './artifact-tabs'

/**
 * The single workspace primary action for the current lifecycle state.
 *
 * - `generate-ac`: Spec is committed, acceptance criteria are not.
 * - `open-ac`: acceptance criteria are committed but tasks are not; the Spec
 *   workspace offers navigation to the existing artifact.
 * - `generate-tasks`: acceptance criteria are committed, tasks are not.
 * - `implementation`: tasks are committed; replaces every earlier action in
 *   all three workspaces.
 */
export type WorkspacePrimaryActionKind =
  | 'generate-ac'
  | 'open-ac'
  | 'generate-tasks'
  | 'implementation'

export interface WorkspacePrimaryActionInput {
  activeArtifact: WorkspaceArtifactId
  /** Committed acceptance criteria, from canonical artifact availability. */
  hasAc: boolean
  /** Committed tasks, from canonical artifact availability. */
  hasTasks: boolean
  /** In-progress generation hides workspace actions entirely. */
  generationPending?: boolean
}

/**
 * Resolves the workspace primary action from committed artifact availability
 * (never from the active route alone, in-progress generation, streaming
 * partials, previews, or unapproved proposals). A committed Tasks artifact
 * takes precedence over every earlier generation/navigation action.
 */
export function resolveWorkspacePrimaryAction({
  activeArtifact,
  hasAc,
  hasTasks,
  generationPending = false,
}: WorkspacePrimaryActionInput): WorkspacePrimaryActionKind | null {
  if (generationPending) {
    return null
  }
  if (hasTasks) {
    return 'implementation'
  }
  if (activeArtifact === 'prd') {
    return hasAc ? 'open-ac' : 'generate-ac'
  }
  if (activeArtifact === 'ac') {
    return 'generate-tasks'
  }
  return null
}

/** Primary-button label for generation/navigation actions (not `implementation`). */
export const WORKSPACE_PRIMARY_ACTION_LABELS: Record<
  Exclude<WorkspacePrimaryActionKind, 'implementation'>,
  string
> = {
  'generate-ac': 'Generate AC',
  'open-ac': 'Open AC',
  'generate-tasks': 'Generate tasks',
}
