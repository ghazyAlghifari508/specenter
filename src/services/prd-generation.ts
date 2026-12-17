import type {
  InitialPrdHandoff,
  ProjectFeatureCanvasState,
} from '@/features/feature-canvas/domain/hierarchy-schema'
import type { ProjectRecord } from '@/schemas/project'

export type PrdGenerationOutcome = 'ready' | 'failed' | 'insufficient-usage' | 'network-interrupted'

export type PrdGenerationErrorCode =
  | 'failed'
  | 'insufficient-usage'
  | 'network-interrupted'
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
}

export interface PrdGenerationService {
  generateInitialPrd: (request: GenerateInitialPrdRequest) => Promise<InitialPrdHandoff>
}
