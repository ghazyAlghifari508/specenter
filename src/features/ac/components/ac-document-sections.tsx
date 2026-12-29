import type { AcDocumentSection } from '@/features/ac/domain/document-sections'
import { AcDocumentBlocks } from './ac-rich-content'

/** Generated document sections, identical in the draft and the saved document. */
export function AcDocumentSections({ sections }: { sections: readonly AcDocumentSection[] }) {
  return sections.map((section) => (
    <section key={section.id} id={section.id} className="scroll-mt-5">
      <h2>{section.title}</h2>
      <AcDocumentBlocks blocks={section.blocks} className="mt-2" />
    </section>
  ))
}
