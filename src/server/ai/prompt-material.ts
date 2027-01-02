import '@tanstack/react-start/server-only'
import { specDiagramIssues } from '@/features/prd/domain/spec-diagrams'
import type { AcceptanceCriterion } from '@/schemas/ac'
import type { PrdJsonNode, SpecSectionCategory } from '@/schemas/prd'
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
  if (
    document.sectionMappings.some((mapping) => mapping.categories) ||
    specDiagramIssues(document.content).size
  ) {
    // Distribute the existing budget across adaptive sections so a lengthy
    // feature section cannot hide later architecture or data constraints.
    const sections = specSections(document)
    const share = Math.floor(MAX_PROMPT_SPEC_CHARS / Math.max(1, sections.length))
    let remaining = MAX_PROMPT_SPEC_CHARS - Math.max(0, sections.length - 1)
    const allocations = sections.map((section) => Math.min(section.text.length, share))
    remaining -= allocations.reduce((sum, size) => sum + size, 0)
    return sections
      .map((section, index) => {
        const base = allocations[index] ?? 0
        const extra = Math.min(Math.max(0, remaining), section.text.length - base)
        remaining -= extra
        return section.text.slice(0, base + extra)
      })
      .join('\n')
      .slice(0, MAX_PROMPT_SPEC_CHARS)
  }
  return (document.content.content ?? [])
    .map(plainText)
    .map((value) => value.trim())
    .filter(Boolean)
    .join('\n')
    .slice(0, MAX_PROMPT_SPEC_CHARS)
}

function unresolvedDiagramNotice(errors: readonly string[] | undefined): string[] {
  if (!errors?.length) return []
  return [
    `Structured diagram data is unresolved: ${errors.join(' ')} Resolve these relationships before treating them as implementation requirements.`,
  ]
}

export interface SpecSectionText {
  text: string
  /** Scope nodes the section describes; empty for sections about the whole project. */
  nodeIds: string[]
  categories?: SpecSectionCategory[]
}

/**
 * Spec text split at its headings. A section without its own Scope mapping
 * belongs to the same nodes as the section it is nested in.
 */
export function specSections(
  document: Pick<PrdDocumentRow, 'content' | 'sectionMappings'>,
): SpecSectionText[] {
  const mapped = new Map(document.sectionMappings.map((mapping) => [mapping.sectionId, mapping]))
  const issues = specDiagramIssues(document.content)
  const sections: Array<{
    lines: string[]
    nodeIds: string[]
    categories?: SpecSectionCategory[]
  }> = [{ lines: unresolvedDiagramNotice(issues.get('spec-unsectioned')), nodeIds: [] }]
  const open: Array<{ level: number; nodeIds: string[] }> = []
  for (const block of document.content.content ?? []) {
    if (block.type === 'heading') {
      const level = typeof block.attrs?.level === 'number' ? block.attrs.level : 2
      while (open.length > 0 && open.at(-1)!.level >= level) open.pop()
      const mapping = mapped.get(String(block.attrs?.blockId ?? ''))
      const own = mapping?.sourceFeatureIds ?? []
      const nodeIds = own.length > 0 || mapping?.categories ? own : (open.at(-1)?.nodeIds ?? [])
      open.push({ level, nodeIds })
      sections.push({
        lines: unresolvedDiagramNotice(issues.get(String(block.attrs?.blockId ?? ''))),
        nodeIds,
        ...(mapping?.categories ? { categories: mapping.categories } : {}),
      })
    }
    const line = plainText(block).trim()
    if (line) sections.at(-1)!.lines.push(line)
  }
  return sections
    .filter((section) => section.lines.length > 0)
    .map(({ lines, ...metadata }) => ({ text: lines.join('\n'), ...metadata }))
}

/** Heading and text of one section with everything nested in it. */
export function specSectionById(
  document: Pick<PrdDocumentRow, 'content'>,
  sectionId: string,
): { title: string; text: string } | null {
  const blocks = document.content.content ?? []
  const start = blocks.findIndex(
    (block) => block.type === 'heading' && block.attrs?.blockId === sectionId,
  )
  const heading = blocks[start]
  if (!heading) return null
  const levelOf = (block: PrdJsonNode) =>
    typeof block.attrs?.level === 'number' ? block.attrs.level : 2
  const next = blocks.findIndex(
    (block, index) =>
      index > start && block.type === 'heading' && levelOf(block) <= levelOf(heading),
  )
  const sectionBlocks = blocks.slice(start + 1, next === -1 ? undefined : next)
  const issues = specDiagramIssues(document.content)
  const notices = [
    ...unresolvedDiagramNotice(issues.get(sectionId)),
    ...sectionBlocks
      .filter((block) => block.type === 'heading')
      .flatMap((block) => unresolvedDiagramNotice(issues.get(String(block.attrs?.blockId ?? '')))),
  ]
  return {
    title: plainText(heading).trim(),
    text: [
      ...notices,
      ...sectionBlocks.map((block) => plainText(block).trim()).filter(Boolean),
    ].join('\n'),
  }
}

/** The words a person sees on a generated screen, without markup or styling. */
export function visibleHtmlText(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(head|style|script|svg|template)\b[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(?:nbsp|#160);/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim()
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
