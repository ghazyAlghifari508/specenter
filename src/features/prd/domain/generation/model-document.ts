import { z } from 'zod'
import type { PrdJsonNode, PrdSectionMapping } from '@/schemas/prd'
import { SpecSectionCategoriesSchema, SpecTableRepresentationSchema } from '@/schemas/prd'
import { extractPlainText, normalizeBlockIdentities } from '../document-identity'

/**
 * Bounded, model-facing Spec document representation.
 *
 * The model never receives or authors the recursive editor JSON contract, block
 * identities, revisions, project identity or provenance. It returns a simple,
 * bounded document outline that is deterministically converted into the
 * existing Tiptap document format.
 */

export const SPEC_MODEL_LIMITS = {
  maxSections: 30,
  minSections: 2,
  maxBlocksPerSection: 40,
  maxTotalBlocks: 400,
  maxParagraphLength: 4_000,
  maxListItems: 30,
  maxListItemLength: 1_000,
  maxTableColumns: 12,
  maxTableRows: 50,
  maxTableCellLength: 500,
  maxCodeLength: 8_000,
  maxFeatureRefsPerSection: 8,
} as const

const ModelParagraphBlockSchema = z.object({
  kind: z.literal('paragraph'),
  text: z.string().trim().min(1).max(SPEC_MODEL_LIMITS.maxParagraphLength),
})

const ModelListBlockSchema = z.object({
  kind: z.literal('list'),
  ordered: z.boolean().default(false),
  items: z
    .array(z.string().trim().min(1).max(SPEC_MODEL_LIMITS.maxListItemLength))
    .min(1)
    .max(SPEC_MODEL_LIMITS.maxListItems),
})

const ModelTableBlockSchema = z.object({
  kind: z.literal('table'),
  representation: SpecTableRepresentationSchema.optional(),
  headers: z
    .array(z.string().trim().min(1).max(SPEC_MODEL_LIMITS.maxTableCellLength))
    .min(1)
    .max(SPEC_MODEL_LIMITS.maxTableColumns),
  rows: z
    .array(
      z
        .array(z.string().max(SPEC_MODEL_LIMITS.maxTableCellLength))
        .max(SPEC_MODEL_LIMITS.maxTableColumns),
    )
    .max(SPEC_MODEL_LIMITS.maxTableRows)
    .default([]),
})

const ModelCodeBlockSchema = z.object({
  kind: z.literal('code'),
  language: z.string().trim().max(40).nullable().default(null),
  code: z.string().min(1).max(SPEC_MODEL_LIMITS.maxCodeLength),
})

export const SpecModelBlockSchema = z.discriminatedUnion('kind', [
  ModelParagraphBlockSchema,
  ModelListBlockSchema,
  ModelTableBlockSchema,
  ModelCodeBlockSchema,
])
export type SpecModelBlock = z.infer<typeof SpecModelBlockSchema>

/**
 * Lenient model input for one block: a plain string is normalized to a
 * paragraph. The normalized output is always the strict bounded union above.
 */
export const SpecModelBlockInputSchema = z.union([
  z
    .string()
    .trim()
    .min(1)
    .max(SPEC_MODEL_LIMITS.maxParagraphLength)
    .transform((text): SpecModelBlock => ({ kind: 'paragraph', text })),
  SpecModelBlockSchema,
])

export const SpecModelSectionSchema = z.object({
  heading: z.string().trim().min(1).max(200),
  categories: SpecSectionCategoriesSchema.optional(),
  level: z.number().int().min(1).max(4),
  /** Canonical feature node ids the section traces to (may be empty). */
  featureRefs: z
    .array(z.string().trim().min(1).max(100))
    .max(SPEC_MODEL_LIMITS.maxFeatureRefsPerSection)
    .default([]),
  blocks: z.array(SpecModelBlockInputSchema).min(1).max(SPEC_MODEL_LIMITS.maxBlocksPerSection),
})
export type SpecModelSection = z.infer<typeof SpecModelSectionSchema>

export const SpecModelDocumentSchema = z.object({
  title: z.string().trim().min(1).max(200),
  // Narration shown beside the document, never part of it. Same bound as the
  // generation result, so a wordy summary cannot discard the document.
  summary: z.string().trim().min(1).max(2_000),
  sections: z
    .array(SpecModelSectionSchema)
    .min(SPEC_MODEL_LIMITS.minSections)
    .max(SPEC_MODEL_LIMITS.maxSections),
})
export type SpecModelDocument = z.infer<typeof SpecModelDocumentSchema>

function textNode(text: string, bold = false): PrdJsonNode {
  return bold ? { type: 'text', text, marks: [{ type: 'bold' }] } : { type: 'text', text }
}

/** Splits plain text into text nodes, converting bounded **bold** spans. */
function inlineNodes(text: string): PrdJsonNode[] {
  const nodes: PrdJsonNode[] = []
  const pattern = /\*\*([^*]+)\*\*/g
  let lastIndex = 0
  let match: RegExpExecArray | null
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(textNode(text.slice(lastIndex, match.index)))
    }
    nodes.push(textNode(match[1] ?? '', true))
    lastIndex = match.index + match[0].length
  }
  if (lastIndex < text.length) {
    nodes.push(textNode(text.slice(lastIndex)))
  }
  return nodes.length > 0 ? nodes : [textNode(' ')]
}

function paragraph(text: string): PrdJsonNode {
  return { type: 'paragraph', content: inlineNodes(text) }
}

function heading(level: number, text: string): PrdJsonNode {
  return { type: 'heading', attrs: { level }, content: [textNode(text)] }
}

function listBlock(block: Extract<SpecModelBlock, { kind: 'list' }>): PrdJsonNode {
  return {
    type: block.ordered ? 'orderedList' : 'bulletList',
    content: block.items.map((item) => ({
      type: 'listItem',
      content: [paragraph(item)],
    })),
  }
}

function tableBlock(block: Extract<SpecModelBlock, { kind: 'table' }>): PrdJsonNode {
  const cell = (type: 'tableHeader' | 'tableCell', value: string): PrdJsonNode => ({
    type,
    content: [paragraph(value.length > 0 ? value : ' ')] as PrdJsonNode[],
  })
  return {
    type: 'table',
    ...(block.representation ? { attrs: { specRepresentation: block.representation } } : {}),
    content: [
      {
        type: 'tableRow',
        content: block.headers.map((header) => cell('tableHeader', header)),
      },
      ...block.rows.map((row) => ({
        type: 'tableRow',
        content: block.headers.map((_, index) => cell('tableCell', row[index] ?? '')),
      })),
    ],
  }
}

function codeBlock(block: Extract<SpecModelBlock, { kind: 'code' }>): PrdJsonNode {
  return {
    type: 'codeBlock',
    ...(block.language ? { attrs: { language: block.language } } : {}),
    content: [{ type: 'text', text: block.code }],
  }
}

function toBlockNode(block: SpecModelBlock): PrdJsonNode {
  switch (block.kind) {
    case 'paragraph':
      return paragraph(block.text)
    case 'list':
      return listBlock(block)
    case 'table':
      return tableBlock(block)
    case 'code':
      return codeBlock(block)
  }
}

export interface BuiltModelSpecDocument {
  content: PrdJsonNode
  sectionMappings: PrdSectionMapping[]
}

/**
 * Deterministically converts the bounded model document into editor JSON.
 * Section levels are clamped into the TOC range (2-4) and repaired so a
 * subsection never jumps more than one level below its predecessor.
 */
export function buildEditorDocumentFromModelDocument(
  model: SpecModelDocument,
): BuiltModelSpecDocument {
  const nodes: PrdJsonNode[] = [heading(1, model.title)]
  let previousLevel = 1
  for (const section of model.sections) {
    const level = Math.min(Math.max(section.level, 2), 4, previousLevel + 1)
    previousLevel = level
    const sectionHeading = heading(level, section.heading)
    if (section.categories)
      sectionHeading.attrs = { level, specCategories: [...new Set(section.categories)] }
    nodes.push(sectionHeading)
    for (const block of section.blocks) {
      nodes.push(toBlockNode(block))
    }
  }
  const content = normalizeBlockIdentities({ type: 'doc', content: nodes })
  const headingEntries = (content.content ?? [])
    .filter((node) => node.type === 'heading')
    .map((node) => ({
      sectionId: String(node.attrs?.blockId ?? ''),
      headingText: extractPlainText(node).trim(),
      level: typeof node.attrs?.level === 'number' ? node.attrs.level : 2,
    }))
  // The first heading is the document title; the rest align 1:1 with sections.
  const sectionHeadings = headingEntries.slice(1)
  const sectionMappings: PrdSectionMapping[] = model.sections.map((section, index) => {
    const mapped = sectionHeadings[index]
    return {
      sectionId: mapped?.sectionId ?? `sec_generated_${index + 1}`,
      headingText: mapped?.headingText ?? section.heading,
      level: mapped?.level ?? 2,
      sourceFeatureIds: [...new Set(section.featureRefs)],
      ...(section.categories ? { categories: [...new Set(section.categories)] } : {}),
    }
  })
  return { content, sectionMappings }
}
