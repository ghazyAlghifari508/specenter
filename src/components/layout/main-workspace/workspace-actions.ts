import type { WorkspaceArtifactId } from './artifact-tabs'

/**
 * The single workspace primary action for the current lifecycle state.
 *
 * - `generate-ac`: Spec is committed, acceptance criteria are not.
 * - `open-ac`: acceptance criteria are committed but design/tasks are not;
 *   the Spec workspace offers navigation to the existing artifact.
 * - `generate-design`: AC is committed and Design does not exist yet for an
 *   applicable (UI-bearing) project. On the AC tab it also wins over committed
 *   Tasks for legacy projects whose Tasks predate Design: Tasks stay reachable
 *   without a fabricated Design, but creating one must remain possible.
 * - `open-design`: Design is committed but tasks are not; the AC workspace
 *   offers navigation to the existing artifact.
 * - `generate-tasks`: AC is committed (and Design is committed or not
 *   applicable), tasks are not.
 * - `implementation`: tasks are committed; replaces every earlier action in
 *   all workspaces except the AC tab described above.
 */
export type WorkspacePrimaryActionKind =
  | 'generate-ac'
  | 'open-ac'
  | 'generate-design'
  | 'open-design'
  | 'generate-tasks'
  | 'implementation'

export interface WorkspacePrimaryActionInput {
  activeArtifact: WorkspaceArtifactId
  /** Committed acceptance criteria, from canonical artifact availability. */
  hasAc: boolean
  /** Committed Design, from canonical artifact availability. */
  hasDesign?: boolean
  /** Confirmed non-UI stack: Design is skipped and Tasks follow AC directly. */
  designNotApplicable?: boolean
  /** Committed tasks, from canonical artifact availability. */
  hasTasks: boolean
  /** In-progress generation hides workspace actions entirely. */
  generationPending?: boolean
}

/**
 * Resolves the workspace primary action from committed artifact availability
 * (never from the active route alone, in-progress generation, streaming
 * partials, previews, or unapproved proposals). A committed Tasks artifact
 * takes precedence over every earlier generation/navigation action, except
 * Generate Design on the AC tab of an eligible legacy project (below).
 */
export function resolveWorkspacePrimaryAction({
  activeArtifact,
  hasAc,
  hasDesign = false,
  designNotApplicable = false,
  hasTasks,
  generationPending = false,
}: WorkspacePrimaryActionInput): WorkspacePrimaryActionKind | null {
  if (generationPending) {
    return null
  }
  // Legacy pre-Design projects hold committed Tasks while Design was never
  // generated (see resolveArtifactAvailability). On the AC tab they must still
  // be able to generate Design; elsewhere committed Tasks keep precedence.
  if (activeArtifact === 'ac' && hasAc && !hasDesign && !designNotApplicable) {
    return 'generate-design'
  }
  if (hasTasks) {
    return 'implementation'
  }
  if (activeArtifact === 'prd') {
    return hasAc ? 'open-ac' : 'generate-ac'
  }
  if (activeArtifact === 'ac') {
    if (hasDesign) {
      return 'open-design'
    }
    return designNotApplicable ? 'generate-tasks' : 'generate-design'
  }
  if (activeArtifact === 'design') {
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
  'generate-design': 'Generate Design',
  'open-design': 'Open Design',
  'generate-tasks': 'Generate build plan',
}
