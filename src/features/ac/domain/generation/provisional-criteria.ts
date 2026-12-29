import { acDocumentSections } from '@/features/ac/domain/document-sections'
import {
  AcceptanceCriteriaGenerationResultSchema,
  type AcceptanceCriteriaGenerationResult,
} from '@/schemas/prd'

/**
 * Bounded provisional Acceptance Criteria snapshot persisted while the durable
 * worker streams a structured model response. Only schema-valid criteria whose
 * references resolve are included; the snapshot is a read-only preview. It is
 * cleared on success and retained as an unsaved draft after a failure or
 * cancellation.
 */
export const AC_PROGRESS_LIMITS = {
  maxCriteria: 300,
  maxSerializedBytes: 256 * 1024,
} as const

export const AcProvisionalDocumentSchema = AcceptanceCriteriaGenerationResultSchema
export type AcProvisionalDocument = AcceptanceCriteriaGenerationResult

/**
 * Keeps the persisted preview bounded: the document sections around the
 * criteria are dropped first, then trailing criteria.
 */
export function boundAcProvisional(
  result: AcceptanceCriteriaGenerationResult,
): AcProvisionalDocument | null {
  const { intro, appendix } = acDocumentSections(result.document)
  let document = intro.length + appendix.length > 0 ? result.document : null
  let criteria = result.criteria.slice(0, AC_PROGRESS_LIMITS.maxCriteria)
  while (criteria.length > 0 || document) {
    const candidate: AcProvisionalDocument = { ...result, criteria, document }
    const bytes = new TextEncoder().encode(JSON.stringify(candidate)).byteLength
    if (bytes <= AC_PROGRESS_LIMITS.maxSerializedBytes) return candidate
    if (document) document = null
    else criteria = criteria.slice(0, -1)
  }
  return null
}

/** Amount of content in a snapshot; used to keep previews monotonic. */
export function provisionalAcSize({ criteria, document }: AcProvisionalDocument): number {
  const { intro, appendix } = acDocumentSections(document)
  return [...intro, ...appendix].reduce(
    (size, section) => size + section.blocks.length,
    criteria.length,
  )
}
