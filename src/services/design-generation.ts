import type { AcWorkspaceState } from '@/schemas/ac'
import type { ProjectDesignArtifact } from '@/schemas/design'
import type { PrdDocument } from '@/schemas/prd'
import type { ProjectRecord } from '@/schemas/project'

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

export interface GenerateDesignRequest {
  operationId: string
  project: ProjectRecord
  document: PrdDocument
  acWorkspace: AcWorkspaceState
  signal?: AbortSignal
  delayMs?: number
  /**
   * Explicit regeneration (R38.36.1 §8): when true, an existing
   * committed artifact may be replaced by a new version and the
   * previous artifact is preserved in the project's design history.
   * Without this flag an existing artifact is an error.
   */
  regenerate?: boolean
}

export interface DesignGenerationService {
  generateDesign: (request: GenerateDesignRequest) => Promise<ProjectDesignArtifact>
}
