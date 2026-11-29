export type LegalDocumentId = 'privacy' | 'terms' | 'refund'

export type LegalBlock =
  | {
      type: 'paragraph'
      text: string
    }
  | {
      type: 'subheading'
      text: string
    }
  | {
      type: 'unordered-list'
      items: readonly string[]
    }
  | {
      type: 'ordered-list'
      items: readonly string[]
    }

export interface LegalSection {
  id: string
  heading: string
  tocLabel: string
  blocks: readonly LegalBlock[]
}

export interface LegalDocument {
  id: LegalDocumentId
  to: '/privacy' | '/terms' | '/refund'
  title: string
  metaTitle: string
  metaDescription: string
  updatedAtLabel: string
  contactPrompt: string
  contactTopic?: 'billing'
  sections: readonly LegalSection[]
}

export const LEGAL_CONTACT_SECTION_ID = 'contact-information'
export const LEGAL_CONTACT_SECTION_HEADING = 'Contact information'
