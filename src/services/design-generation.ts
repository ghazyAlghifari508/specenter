import type { AcWorkspaceState } from '@/schemas/ac'
import type { DesignFrameRetry } from '@/schemas/ai'
import type { ProjectDesignArtifact } from '@/schemas/design'
import type { DesignProvisionalDocument } from '@/features/design/domain/generation/provisional-design'
import type { PrdDocument } from '@/schemas/prd'
import type { ProjectRecord } from '@/schemas/project'
import type { DurableGenerationHandle, ServerOperationListener } from './prd-generation'

export type DesignGenerationErrorCode =
  | 'cancelled'
  | 'offline'
  | 'failed'
  | 'missing-prerequisites'
  | 'not-applicable'
  | 'existing-artifact'
  | 'stale'

export class DesignGenerationError extends Error {
  readonly code: DesignGenerationErrorCode

  constructor(code: DesignGenerationErrorCode, message: string) {
    super(message)
    this.name = 'DesignGenerationError'
    this.code = code
  }
}

export interface DesignGenerationProgress {
  /** Planned frames with their states, and the screens validated so far. */
  provisional: DesignProvisionalDocument
}

export interface GenerateDesignRequest {
  operationId: string
  project: ProjectRecord
  document: PrdDocument
  acWorkspace: AcWorkspaceState
  /** Concise visible instruction for the generation request. */
  instruction?: string
  /** Generates only these frames of an earlier draft instead of a new design. */
  retry?: DesignFrameRetry
  signal?: AbortSignal
  delayMs?: number
  onProgress?: (progress: DesignGenerationProgress) => void
  onServerOperation?: ServerOperationListener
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
