import type { AcWorkspaceState } from '@/schemas/ac'
import type { ProjectDesignArtifact } from '@/schemas/design'
import type { PrdDocument } from '@/schemas/prd'
import type { ProjectRecord } from '@/schemas/project'
import type { DurableGenerationHandle } from './prd-generation'

export type DesignGenerationErrorCode =
  | 'cancelled'
  | 'offline'
  | 'failed'
  | 'missing-prerequisites'
  | 'not-applicable'
  | 'existing-artifact'

export class DesignGenerationError extends Error {
  readonly code: DesignGenerationErrorCode

  constructor(code: DesignGenerationErrorCode, message: string) {
    super(message)
    this.name = 'DesignGenerationError'
    this.code = code
  }
}

export interface DesignGenerationProgress {
  stage: 'direction' | 'screens' | 'assembling'
  screens?: readonly { id: string; name: string }[]
}

export interface GenerateDesignRequest {
  operationId: string
  project: ProjectRecord
  document: PrdDocument
  acWorkspace: AcWorkspaceState
  /** Concise visible instruction for the generation request. */
  instruction?: string
  signal?: AbortSignal
  delayMs?: number
  onProgress?: (progress: DesignGenerationProgress) => void
}

/**
 * A prototype artifact (mock/test double) or a durable server handle whose
 * stored result must be accepted canonically. No artifact is fabricated on the
 * client for the production adapter.
 */
export type DesignGenerationResult = ProjectDesignArtifact | DurableGenerationHandle

export interface DesignGenerationService {
  generateDesign: (request: GenerateDesignRequest) => Promise<DesignGenerationResult>
}
