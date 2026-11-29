import type { LegalDocument, LegalDocumentId } from './legal-types'
import { PRIVACY_DOCUMENT } from './privacy'
import { REFUND_DOCUMENT } from './refund'
import { TERMS_DOCUMENT } from './terms'

/**
 * Canonical left-rail ordering (`Privacy policy` -> `Terms of service` -> `Refund policy`).
 */
export const LEGAL_DOCUMENTS: readonly LegalDocument[] = [
  PRIVACY_DOCUMENT,
  TERMS_DOCUMENT,
  REFUND_DOCUMENT,
] as const

export const LEGAL_DOCUMENT_BY_ID: Record<LegalDocumentId, LegalDocument> = {
  privacy: PRIVACY_DOCUMENT,
  terms: TERMS_DOCUMENT,
  refund: REFUND_DOCUMENT,
}
