import type { GenerationFailureKind } from '../generation-manager'

export type GenerationFailureActionKind =
  | 'retry'
  | 'retry-save'
  | 'reconnect'
  | 'review-scope'
  | 'open-stage'
  | 'confirm-wireframe-skip'
  | 'upgrade'

export interface GenerationFailureAction {
  kind: GenerationFailureActionKind
  label: string | null
  /** Whether the action reuses a validated result instead of re-running AI. */
  retriesSave: boolean
}

/**
 * Maps a generation failure to the correct recovery responsibility:
 * - a provider failure retries generation;
 * - an acceptance/save failure retries the save (only when the source is current);
 * - a lost connection reconnects;
 * - a meaningful source change requires reviewing Scope;
 * - an invalid prerequisite opens the owning planning stage.
 */
export function resolveGenerationFailureAction(
  failureKind: GenerationFailureKind | undefined,
): GenerationFailureAction {
  switch (failureKind) {
    case 'save-failed':
      return { kind: 'retry-save', label: 'Retry saving', retriesSave: true }
    case 'offline':
      return { kind: 'reconnect', label: 'Reconnect', retriesSave: false }
    case 'source-conflict':
      return { kind: 'review-scope', label: 'Review scope', retriesSave: false }
    case 'precondition':
      return { kind: 'open-stage', label: 'Open Scope', retriesSave: false }
    case 'wireframe-decision':
      return {
        kind: 'confirm-wireframe-skip',
        label: 'Continue without Wireframe',
        retriesSave: false,
      }
    case 'insufficient-usage':
      return { kind: 'upgrade', label: null, retriesSave: false }
    case 'generation':
    case 'interrupted':
    default:
      return { kind: 'retry', label: 'Retry', retriesSave: false }
  }
}
