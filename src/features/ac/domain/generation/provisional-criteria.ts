import {
  AcceptanceCriteriaGenerationResultSchema,
  type AcceptanceCriteriaGenerationResult,
} from '@/schemas/prd'

/**
 * Bounded provisional Acceptance Criteria snapshot persisted while the durable
 * worker streams a structured model response. Only schema-valid criteria whose
 * references resolve are included; the snapshot is a read-only preview and is
 * cleared when the operation reaches a terminal state.
 */
export const AC_PROGRESS_LIMITS = {
  maxCriteria: 40,
  maxSerializedBytes: 64 * 1024,
} as const

export const AcProvisionalDocumentSchema = AcceptanceCriteriaGenerationResultSchema
export type AcProvisionalDocument = AcceptanceCriteriaGenerationResult

/** Keeps the persisted preview bounded by dropping trailing criteria first. */
export function boundAcProvisional(
  result: AcceptanceCriteriaGenerationResult,
): AcProvisionalDocument | null {
  let criteria = result.criteria.slice(0, AC_PROGRESS_LIMITS.maxCriteria)
  for (;;) {
    if (criteria.length === 0) return null
    const candidate: AcProvisionalDocument = { ...result, criteria, document: null }
    const bytes = new TextEncoder().encode(JSON.stringify(candidate)).byteLength
    if (bytes <= AC_PROGRESS_LIMITS.maxSerializedBytes) return candidate
    criteria = criteria.slice(0, -1)
  }
}
