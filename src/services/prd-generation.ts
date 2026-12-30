import type {
  InitialPrdHandoff,
  ProjectFeatureCanvasState,
} from '@/features/feature-canvas/domain/hierarchy-schema'
import type { SpecProvisionalDocument } from '@/features/prd/domain/generation/provisional-document'
import type { ProjectRecord } from '@/schemas/project'

export type PrdGenerationOutcome = 'ready' | 'failed' | 'insufficient-usage' | 'network-interrupted'

export type PrdGenerationErrorCode =
  | 'failed'
  | 'insufficient-usage'
  | 'network-interrupted'
  | 'source-changed'
  | 'cancelled'

export class PrdGenerationError extends Error {
  readonly code: PrdGenerationErrorCode
  readonly canUpgrade: boolean

  constructor(code: PrdGenerationErrorCode, message: string, canUpgrade = false) {
    super(message)
    this.name = 'PrdGenerationError'
    this.code = code
    this.canUpgrade = canUpgrade
  }
}

/**
 * Reports the durable server operation behind a generation as soon as it is
 * registered, so it can be cancelled while it is still running.
 */
export type ServerOperationListener = (operation: {
  id: string
  /** Registered or queued: no worker is executing it yet. */
  waiting: boolean
  /** Provider attempts started so far; unknown until the first status read. */
  attempt?: number
}) => void

export interface GenerateInitialPrdRequest {
  project: ProjectRecord
  canvasState: ProjectFeatureCanvasState
  /** Concise visible instruction for the generation request. */
  instruction?: string
  planTier?: 'free' | 'pro' | 'max' | string | null
  signal?: AbortSignal
  delayMs?: number
  simulateOutcome?: PrdGenerationOutcome
  /** Progressive handoff slices from the real generator output, when available. */
  onProgress?: (handoff: InitialPrdHandoff) => void
  /**
   * Bounded provisional snapshots persisted by the durable worker. They are a
   * read-only preview and never a committed artifact.
   */
  onProvisional?: (provisional: SpecProvisionalDocument) => void
  onServerOperation?: ServerOperationListener
}

/**
 * A durable generation handle: the server owns the operation, and the caller
 * must retrieve its state and accept its stored result. No document content is
 * fabricated on the client.
 */
export interface DurableGenerationHandle {
  mode: 'durable'
  operationId: string
  projectId: string
  target: 'prd' | 'ac' | 'design' | 'tasks'
}

export type PrdGenerationResult =
  | { mode: 'handoff'; handoff: InitialPrdHandoff }
  | DurableGenerationHandle

export interface PrdGenerationService {
  generateInitialPrd: (request: GenerateInitialPrdRequest) => Promise<PrdGenerationResult>
}
