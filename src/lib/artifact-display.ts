/**
 * User-facing names for the planning artifacts.
 *
 * The canonical artifact id `prd` is unchanged everywhere it is persisted,
 * routed or used as a request contract; only the displayed terminology lives
 * here. The Spec artifact is the former PRD workspace: compact surfaces use
 * `Spec`, the full document name is `Product Specification`.
 */
export const ARTIFACT_DISPLAY_LABELS = {
  prd: { label: 'Spec', fullLabel: 'Product Specification' },
  ac: { label: 'Acceptance Criteria', shortLabel: 'AC', fullLabel: 'Acceptance Criteria' },
  design: { label: 'Design', shortLabel: 'Design', fullLabel: 'Design' },
  tasks: { label: 'Tasks', shortLabel: 'Tasks', fullLabel: 'Tasks' },
} as const

export type ArtifactDisplayKind = keyof typeof ARTIFACT_DISPLAY_LABELS
