import '@tanstack/react-start/server-only'
import type { AcceptanceCriterion } from '@/schemas/ac'
import type { PrdJsonNode } from '@/schemas/prd'
import type { PrdDocumentRow } from '@/server/projects/workspace-records'

/** Bounded text of the committed artifacts, shared by the downstream generators. */

const MAX_PROMPT_SPEC_CHARS = 9_000

function plainText(node: PrdJsonNode): string {
  if (typeof node.text === 'string') return node.text
  return (node.content ?? []).map(plainText).join(node.type === 'paragraph' ? '' : '\n')
}

export function specPlainText(document: PrdDocumentRow): string {
  return (document.content.content ?? [])
    .map(plainText)
    .map((value) => value.trim())
    .filter(Boolean)
    .join('\n')
    .slice(0, MAX_PROMPT_SPEC_CHARS)
}

export function criterionRequirement(criterion: AcceptanceCriterion): string {
  const parts = [
    criterion.givenText ? `Given ${criterion.givenText}` : '',
    criterion.whenText ? `When ${criterion.whenText}` : '',
    criterion.thenText ? `Then ${criterion.thenText}` : '',
  ].filter(Boolean)
  if (parts.length > 0) return parts.join(' ')
  return criterion.statement ?? criterion.title
}
