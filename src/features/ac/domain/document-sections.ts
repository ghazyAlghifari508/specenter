import type { AcBlock, AcGeneratedDocument } from '@/schemas/ac'

export interface AcDocumentSection {
  id: string
  title: string
  blocks: readonly AcBlock[]
}

/**
 * Sections of a generated document around its criteria, in reading order. The
 * draft, the saved document and both outlines use this one definition.
 */
export function acDocumentSections(document: AcGeneratedDocument | null | undefined): {
  intro: AcDocumentSection[]
  appendix: AcDocumentSection[]
} {
  const section = (
    id: string,
    title: string,
    content: readonly AcBlock[] | AcBlock | null | undefined,
  ): AcDocumentSection[] => {
    const blocks = content ? [content].flat() : []
    return blocks.length > 0 ? [{ id, title, blocks }] : []
  }
  return {
    intro: [
      ...section('ac-scope', 'Scope', document?.scope),
      ...section('ac-glossary', 'Glossary & Conventions', document?.glossary),
    ],
    appendix: [
      ...section(
        'ac-calculation-reference',
        'Calculation Reference',
        document?.calculationReference,
      ),
      ...section('ac-confirmed-decisions', 'Confirmed Decisions', document?.confirmedDecisions),
      ...section('ac-nfr', 'Non-Functional Requirements', document?.nonFunctional),
      ...section('ac-definition-of-done', 'Definition of Done', document?.definitionOfDone),
    ],
  }
}
