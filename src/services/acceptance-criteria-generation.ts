import type { AcceptanceCriteriaGenerationResult, PrdDocument } from '@/schemas/prd'
import type { ProjectRecord } from '@/schemas/project'
import type { DurableGenerationHandle, ServerOperationListener } from './prd-generation'

export type AcGenerationOutcome = 'ready' | 'failed' | 'insufficient-usage' | 'offline'

export type AcGenerationErrorCode = 'failed' | 'insufficient-usage' | 'offline' | 'cancelled'

export class AcGenerationError extends Error {
  readonly code: AcGenerationErrorCode
  readonly canUpgrade: boolean

  constructor(code: AcGenerationErrorCode, message: string, canUpgrade = false) {
    super(message)
    this.name = 'AcGenerationError'
    this.code = code
    this.canUpgrade = canUpgrade
  }
}

export interface GenerateAcceptanceCriteriaRequest {
  operationId: string
  project: ProjectRecord
  document: PrdDocument
  /** Concise visible instruction for the generation request. */
  instruction?: string
  planTier?: 'free' | 'pro' | 'max' | string | null
  signal?: AbortSignal
  delayMs?: number
  simulateOutcome?: AcGenerationOutcome
  /** Progressive slices of the real generated result, when available. */
  onProgress?: (partialResult: AcceptanceCriteriaGenerationResult) => void
  onServerOperation?: ServerOperationListener
}

export type AcGenerationServiceResult =
  | { mode: 'result'; result: AcceptanceCriteriaGenerationResult }
  | DurableGenerationHandle

export interface AcceptanceCriteriaGenerationService {
  generateAcceptanceCriteria: (
    request: GenerateAcceptanceCriteriaRequest,
  ) => Promise<AcGenerationServiceResult>
}
