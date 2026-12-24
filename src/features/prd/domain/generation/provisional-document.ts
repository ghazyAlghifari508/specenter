import { z } from 'zod'
import type { PrdJsonNode } from '@/schemas/prd'
import { extractTocHeadings, type ExtractedTocHeading } from '../document-identity'
import {
  buildEditorDocumentFromModelDocument,
  SpecModelSectionSchema,
  type SpecModelDocument,
  type SpecModelSection,
} from './model-document'

/**
 * Bounded provisional Spec snapshot persisted by the durable worker while the
 * provider streams a structured document. It is a read-only preview contract:
 * it never becomes canonical state and is cleared when the operation reaches a
 * terminal state.
 */
export const SPEC_PROGRESS_LIMITS = {
  maxSections: 12,
  maxSummaryLength: 600,
  maxTitleLength: 200,
  maxSerializedBytes: 64 * 1024,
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

/**
 * Extracts only structurally complete sections from a partial structured
 * model output. The first incomplete section ends the preview so a half-written
 * block is never rendered as a valid requirement.
 */
export function provisionalSpecFromPartial(partial: unknown): SpecProvisionalDocument | null {
  const parsedPartial = PartialSpecModelSchema.safeParse(partial)
  if (!parsedPartial.success) return null
  const rawTitle = parsedPartial.data.title?.trim() ?? ''
  const rawSummary = parsedPartial.data.summary?.trim() ?? ''
  const rawSections = parsedPartial.data.sections ?? []
  const sections: SpecModelSection[] = []
  for (const raw of rawSections.slice(0, SPEC_PROGRESS_LIMITS.maxSections)) {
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
