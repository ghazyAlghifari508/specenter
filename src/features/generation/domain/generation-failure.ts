import type { GenerationFailureKind, GenerationTarget } from '../generation-manager'

export const GENERATION_TARGETS = ['prd', 'ac', 'design', 'tasks'] as const

/** Name and workspace of the artifact each target generates. */
export const GENERATION_ARTIFACTS = {
  prd: { name: 'Spec', route: '/projects/$projectId/prd' },
  ac: { name: 'acceptance criteria', route: '/projects/$projectId/ac' },
  design: { name: 'design', route: '/projects/$projectId/design' },
  tasks: { name: 'build plan', route: '/projects/$projectId/tasks' },
} as const satisfies Record<GenerationTarget, { name: string; route: string }>

const SCOPE = { name: 'Scope', route: '/projects/$projectId/features' } as const

/** Planning stage a generation reads, where a changed source is reviewed. */
export const GENERATION_SOURCES = {
  prd: SCOPE,
  ac: GENERATION_ARTIFACTS.prd,
  design: GENERATION_ARTIFACTS.ac,
  tasks: GENERATION_ARTIFACTS.ac,
} as const

export type GenerationFailureActionKind =
  | 'retry'
  | 'retry-save'
  | 'reconnect'
  | 'review-source'
  | 'open-stage'
  | 'upgrade'

export interface GenerationFailureAction {
  kind: GenerationFailureActionKind
  label: string
  /** Whether the action reuses a validated result instead of re-running AI. */
  retriesSave: boolean
}

/**
 * Maps a generation failure to the correct recovery responsibility:
 * - a provider failure retries generation;
 * - an acceptance/save failure retries the save (only when the source is current);
 * - a lost connection reconnects;
 * - a meaningful source change requires reviewing the stage it was read from;
 * - an invalid prerequisite opens that stage;
 * - missing usage is retried once more usage is available.
 */
export function resolveGenerationFailureAction(
  failureKind: GenerationFailureKind | undefined,
  target: GenerationTarget = 'prd',
): GenerationFailureAction {
  switch (failureKind) {
    case 'save-failed':
      return { kind: 'retry-save', label: 'Retry saving', retriesSave: true }
    case 'offline':
      return { kind: 'reconnect', label: 'Reconnect', retriesSave: false }
    case 'source-conflict':
      return {
        kind: 'review-source',
        label: `Review ${GENERATION_SOURCES[target].name}`,
        retriesSave: false,
      }
    case 'precondition':
      return {
        kind: 'open-stage',
        label: `Open ${GENERATION_SOURCES[target].name}`,
        retriesSave: false,
      }
    case 'insufficient-usage':
      return { kind: 'upgrade', label: 'Retry', retriesSave: false }
    case 'generation':
    case 'interrupted':
    default:
      return { kind: 'retry', label: 'Retry', retriesSave: false }
  }
}
