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
  planTier?: 'free' | 'pro' | 'max' | string | null
  signal?: AbortSignal
  delayMs?: number
  simulateOutcome?: PrdGenerationOutcome
}

export interface PrdGenerationService {
  generateInitialPrd: (request: GenerateInitialPrdRequest) => Promise<InitialPrdHandoff>
}
