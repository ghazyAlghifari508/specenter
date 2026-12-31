import { extractPlainText } from '@/features/prd/domain/document-identity'
import type { PrdJsonNode } from '@/schemas/prd'

function lines(node: PrdJsonNode): string[] {
  if (node.type === 'table') {
    return (node.content ?? [])
      .filter((row) => !row.content?.every((cell) => cell.type === 'tableHeader'))
      .map((row) =>
        (row.content ?? [])
          .map((cell) => extractPlainText(cell).trim())
          .filter(Boolean)
          .join(' — '),
      )
  }
  if (node.type === 'bulletList' || node.type === 'orderedList') {
    return (node.content ?? []).map((item) => `• ${extractPlainText(item).trim()}`)
  }
  return [extractPlainText(node).trim()]
}

/** The text of a Spec section, one requirement, list item or paragraph per line. */
export function sectionPreviewText(nodes: readonly PrdJsonNode[]): string {
  return nodes.flatMap(lines).filter(Boolean).join('\n')
}
