import { z } from 'zod'
import type { PrdJsonNode } from '@/schemas/prd'
import { extractTocHeadings, type ExtractedTocHeading } from '../document-identity'
import {
  buildEditorDocumentFromModelDocument,
  SPEC_MODEL_LIMITS,
  SpecModelBlockInputSchema,
  SpecModelSectionSchema,
  type SpecModelBlock,
  type SpecModelDocument,
  type SpecModelSection,
} from './model-document'

/**
 * Bounded provisional Spec snapshot persisted by the durable worker while the
 * provider streams a structured document. It is a read-only preview contract:
 * it never becomes canonical state. It is cleared on success and retained as an
 * unsaved draft when the operation fails or is cancelled.
 */
export const SPEC_PROGRESS_LIMITS = {
  maxSections: SPEC_MODEL_LIMITS.maxSections,
  maxSummaryLength: 600,
  maxTitleLength: 200,
  maxSerializedBytes: 256 * 1024,
} as const

export const SpecProvisionalDocumentSchema = z.object({
  title: z.string().trim().min(1).max(SPEC_PROGRESS_LIMITS.maxTitleLength).optional(),
  summary: z.string().trim().min(1).max(SPEC_PROGRESS_LIMITS.maxSummaryLength).optional(),
  sections: z.array(SpecModelSectionSchema).max(SPEC_PROGRESS_LIMITS.maxSections),
  updatedAt: z.string().min(1),
})
export type SpecProvisionalDocument = z.infer<typeof SpecProvisionalDocumentSchema>

/**
 * Lenient shape for a provider partial. Sections stay `unknown` and are parsed
 * individually because the provider streams them one field at a time.
 */
const PartialSpecModelSchema = z.object({
  title: z.string().optional(),
  summary: z.string().optional(),
  sections: z.array(z.unknown()).optional(),
})

const PartialSectionSchema = z.object({ blocks: z.array(z.unknown()) }).loose()
const PartialTableSchema = z
  .object({ kind: z.literal('table'), rows: z.array(z.unknown()) })
  .loose()

/** The model writes JSON in order, so only the last property can be unfinished. */
function isLastKey(value: object, key: string): boolean {
  return Object.keys(value).at(-1) === key
}

/** Hides a bold marker whose closing half has not been received yet. */
function withoutOpenBoldMarker(text: string): string {
  const settled = text.replace(/(?<!\*)\*$/, '')
  if ((settled.split('**').length - 1) % 2 === 0) return settled
  const openAt = settled.lastIndexOf('**')
  return `${settled.slice(0, openAt)}${settled.slice(openAt + 2)}`
}

/** Renderable form of the block being written, or null while it has none. */
function parseStreamingBlock(raw: unknown): SpecModelBlock | null {
  let candidate = raw
  const table = PartialTableSchema.safeParse(raw)
  if (table.success) {
    candidate = { ...table.data, rows: table.data.rows.slice(0, -1) }
  }
  const parsed = SpecModelBlockInputSchema.safeParse(candidate)
  if (!parsed.success) return null
  const block = parsed.data
  switch (block.kind) {
    case 'paragraph': {
      const text = withoutOpenBoldMarker(block.text)
      return text ? { ...block, text } : null
    }
    case 'list': {
      const items = block.items
        .map((item, index) =>
          index === block.items.length - 1 ? withoutOpenBoldMarker(item) : item,
        )
        .filter(Boolean)
      return items.length > 0 ? { ...block, items } : null
    }
    case 'table':
      // Without the row array the header cells are still being written.
      return table.success ? block : null
    case 'code':
      // A partial raw Mermaid block is never a renderable completed diagram.
      return block.language?.toLowerCase() === 'mermaid' ? null : block
  }
}

/**
 * The newest section: its heading must be complete, finished blocks are kept
 * as they are, and only the last block may still be growing.
 */
function parseStreamingSection(raw: unknown): SpecModelSection | null {
  const partial = PartialSectionSchema.safeParse(raw)
  if (!partial.success || isLastKey(partial.data, 'heading')) return null
  const blocks: SpecModelBlock[] = []
  for (const [index, rawBlock] of partial.data.blocks.entries()) {
    if (index === partial.data.blocks.length - 1) {
      const streaming = parseStreamingBlock(rawBlock)
      if (streaming) blocks.push(streaming)
      break
    }
    const parsed = SpecModelBlockInputSchema.safeParse(rawBlock)
    if (!parsed.success) break
    blocks.push(parsed.data)
  }
  const section = SpecModelSectionSchema.safeParse({ ...partial.data, blocks })
  return section.success ? section.data : null
}

/**
 * Projects a partial structured model output into valid document sections.
 * Closed sections must satisfy the full section contract and the first invalid
 * one ends the preview; the newest section is projected block by block so its
 * text appears as it is received.
 */
export function provisionalSpecFromPartial(partial: unknown): SpecProvisionalDocument | null {
  const parsedPartial = PartialSpecModelSchema.safeParse(partial)
  if (!parsedPartial.success) return null
  const rawTitle = parsedPartial.data.title?.trim() ?? ''
  const rawSummary = parsedPartial.data.summary?.trim() ?? ''
  const rawSections = parsedPartial.data.sections ?? []
  const sections: SpecModelSection[] = []
  for (const [index, raw] of rawSections.slice(0, SPEC_PROGRESS_LIMITS.maxSections).entries()) {
    if (index === rawSections.length - 1) {
      const streaming = parseStreamingSection(raw)
      if (streaming) sections.push(streaming)
      break
    }
    const parsed = SpecModelSectionSchema.safeParse(raw)
    if (!parsed.success) break
    sections.push(parsed.data)
  }
  const title = rawTitle.slice(0, SPEC_PROGRESS_LIMITS.maxTitleLength)
  const summary = rawSummary.slice(0, SPEC_PROGRESS_LIMITS.maxSummaryLength)
  if (!title && !summary && sections.length === 0) return null
  return {
    ...(title ? { title } : {}),
    ...(summary ? { summary } : {}),
    sections,
    updatedAt: new Date().toISOString(),
  }
}

/** Amount of document content in a snapshot; used to keep previews monotonic. */
export function provisionalSpecSize(provisional: SpecProvisionalDocument): number {
  return JSON.stringify(provisional.sections).length
}

/** Keeps the persisted preview bounded; drops trailing sections first. */
export function boundProvisionalSpec(
  provisional: SpecProvisionalDocument,
): SpecProvisionalDocument | null {
  let sections = provisional.sections.slice(0, SPEC_PROGRESS_LIMITS.maxSections)
  for (;;) {
    const candidate: SpecProvisionalDocument = {
      ...(provisional.title ? { title: provisional.title } : {}),
      ...(provisional.summary ? { summary: provisional.summary } : {}),
      sections,
      updatedAt: provisional.updatedAt,
    }
    const bytes = new TextEncoder().encode(JSON.stringify(candidate)).byteLength
    if (bytes <= SPEC_PROGRESS_LIMITS.maxSerializedBytes) {
      return sections.length > 0 || candidate.title || candidate.summary ? candidate : null
    }
    if (sections.length === 0) return null
    sections = sections.slice(0, -1)
  }
}

export interface ProvisionalSpecDocumentView {
  title: string
  summary: string | null
  content: PrdJsonNode
  headings: ExtractedTocHeading[]
}

/**
 * Converts a provisional snapshot into the canonical editor JSON shape so the
 * preview uses the exact Tiptap document typography, stable heading block ids
 * and table of contents as the accepted document.
 */
export function buildProvisionalSpecDocument(
  provisional: SpecProvisionalDocument,
): ProvisionalSpecDocumentView | null {
  if (provisional.sections.length === 0) return null
  const model: SpecModelDocument = {
    title: provisional.title ?? 'Product specification',
    summary: provisional.summary ?? 'Specification in progress',
    sections: provisional.sections,
  }
  const built = buildEditorDocumentFromModelDocument(model)
  const headings = extractTocHeadings(built.content).filter((heading) => heading.level >= 2)
  return {
    title: model.title,
    summary: provisional.summary ?? null,
    content: built.content,
    headings,
  }
}
