import '@tanstack/react-start/server-only'
import type { AcceptanceCriterion } from '@/schemas/ac'
import type { PrdJsonNode } from '@/schemas/prd'
import type { PrdDocumentRow } from '@/server/projects/workspace-records'

/** Bounded text of the committed artifacts, shared by the downstream generators. */

export const MAX_PROMPT_SPEC_CHARS = 9_000

/**
 * Reasoning shares the output budget and the attempt deadline with the answer.
 * Without this instruction the configured route drafts whole documents while
 * reasoning and can end a response before any answer text exists.
 */
export const BRIEF_REASONING_INSTRUCTION =
  'Decide quickly and write the final JSON directly: keep any private reasoning to a few short sentences and never draft the document before the final answer.'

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

export interface SpecSectionText {
  text: string
  /** Scope nodes the section describes; empty for sections about the whole project. */
  nodeIds: string[]
}

/**
 * Spec text split at its headings. A section without its own Scope mapping
 * belongs to the same nodes as the section it is nested in.
 */
export function specSections(
  document: Pick<PrdDocumentRow, 'content' | 'sectionMappings'>,
): SpecSectionText[] {
  const mapped = new Map(
    document.sectionMappings.map((mapping) => [mapping.sectionId, mapping.sourceFeatureIds]),
  )
  const sections: Array<{ lines: string[]; nodeIds: string[] }> = [{ lines: [], nodeIds: [] }]
  const open: Array<{ level: number; nodeIds: string[] }> = []
  for (const block of document.content.content ?? []) {
    if (block.type === 'heading') {
      const level = typeof block.attrs?.level === 'number' ? block.attrs.level : 2
      while (open.length > 0 && open.at(-1)!.level >= level) open.pop()
      const own = mapped.get(String(block.attrs?.blockId ?? '')) ?? []
      const nodeIds = own.length > 0 ? own : (open.at(-1)?.nodeIds ?? [])
      open.push({ level, nodeIds })
      sections.push({ lines: [], nodeIds })
    }
    const line = plainText(block).trim()
    if (line) sections.at(-1)!.lines.push(line)
  }
  return sections
    .filter((section) => section.lines.length > 0)
    .map(({ lines, nodeIds }) => ({ text: lines.join('\n'), nodeIds }))
}

/** How much material of each kind did not fit into a prompt. Counts only, never content. */
export type PromptOmissions = Record<string, number>

/** Takes at most `limit` items or characters and records how many were left out. */
export function takeForPrompt(
  omitted: PromptOmissions,
  kind: string,
  value: string,
  limit: number,
): string
export function takeForPrompt<T>(
  omitted: PromptOmissions,
  kind: string,
  value: readonly T[],
  limit: number,
): T[]
export function takeForPrompt(
  omitted: PromptOmissions,
  kind: string,
  value: string | readonly unknown[],
  limit: number,
): string | unknown[] {
  if (value.length > limit) omitted[kind] = (omitted[kind] ?? 0) + value.length - limit
  return value.slice(0, limit)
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
