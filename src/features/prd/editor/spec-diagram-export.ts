import type { PrdJsonNode } from '@/schemas/prd'
import { deriveSpecDiagrams } from '../domain/spec-diagrams'
import { validatePortableMermaidSource } from './mermaid-runtime'

function note(text: string): PrdJsonNode {
  return { type: 'paragraph', content: [{ type: 'text', text }] }
}

/** Export materialization only. Invalid structured sources never become
 * executable Mermaid fences. Existing raw source is retained as plain text
 * when it cannot be validated, so history and technical meaning are intact. */
export async function withSpecDiagramSources(content: PrdJsonNode): Promise<PrdJsonNode> {
  const diagrams = deriveSpecDiagrams(content)
  const validations = new Map<string, Promise<boolean>>()
  function validate(source: string) {
    const existing = validations.get(source)
    if (existing) return existing
    const pending = validatePortableMermaidSource(source)
    validations.set(source, pending)
    return pending
  }
  const blocks: PrdJsonNode[] = []
  for (const block of content.content ?? []) {
    if (
      block.type === 'codeBlock' &&
      String(block.attrs?.language ?? '').toLowerCase() === 'mermaid'
    ) {
      const source = (block.content ?? []).map((child) => child.text ?? '').join('')
      if (await validate(source)) blocks.push(block)
      else {
        blocks.push(
          note(
            'Legacy diagram source could not be validated as Mermaid. Its original text is preserved below.',
          ),
        )
        blocks.push({ ...block, attrs: { ...block.attrs, language: 'text' } })
      }
    } else blocks.push(block)
    for (const diagram of diagrams.filter((item) => item.anchorId === block.attrs?.blockId)) {
      if (diagram.source && (await validate(diagram.source))) {
        blocks.push({
          type: 'codeBlock',
          attrs: { language: 'mermaid' },
          content: [{ type: 'text', text: diagram.source }],
        })
      } else
        blocks.push(
          note(
            `${diagram.title}: ${diagram.error ?? 'Portable Mermaid source could not be validated. The original specification tables above preserve the technical information.'}`,
          ),
        )
    }
  }
  return { ...content, content: blocks }
}
