import type { PrdJsonMark, PrdJsonNode, PrdSectionMapping } from '@/schemas/prd'
import { SpecSectionCategoriesSchema, SpecTableRepresentationSchema } from '@/schemas/prd'
import { extractTocHeadings } from './document-identity'

/**
 * Semantic validation of rich-text Spec documents against the actual installed
 * editor (Tiptap StarterKit + TableKit + PrdCodeBlock + Markdown + block identity).
 *
 * `PrdJsonNodeSchema` accepts any non-empty node/mark type string, which proves
 * shape but not editor compatibility or rendering safety. This boundary
 * whitelists the node types, mark types, attributes and structures the editor
 * actually supports, rejects executable/unsafe content, and bounds the payload.
 */

export const PRD_DOCUMENT_LIMITS = {
  maxDepth: 40,
  maxNodes: 20_000,
  maxMarks: 20_000,
  maxTextBytes: 2 * 1024 * 1024,
  maxTextNodeLength: 100_000,
  maxBlockIdLength: 200,
  maxTableRows: 200,
  maxTableColumns: 30,
  maxTables: 40,
  maxMappings: 200,
} as const

const BLOCK_NODE_TYPES = new Set([
  'heading',
  'paragraph',
  'bulletList',
  'orderedList',
  'table',
  'horizontalRule',
  'blockquote',
  'codeBlock',
])
const ALLOWED_NODE_TYPES = new Set([
  'doc',
  'text',
  'hardBreak',
  ...BLOCK_NODE_TYPES,
  'listItem',
  'tableRow',
  'tableHeader',
  'tableCell',
])
const TABLE_CELL_ALIGNMENTS: ReadonlySet<unknown> = new Set(['left', 'center', 'right'])
const ORDERED_LIST_TYPES: ReadonlySet<unknown> = new Set(['1', 'a', 'A', 'i', 'I'])
const ALLOWED_MARK_TYPES = new Set(['bold', 'italic', 'underline', 'strike', 'code', 'link'])

function utf8Length(value: string): number {
  return new TextEncoder().encode(value).length
}

export function isSafeDocumentLink(rawUrl: string): boolean {
  const trimmed = rawUrl.trim()
  if (!trimmed) return false
  const lower = trimmed.toLowerCase()
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('data:') ||
    lower.startsWith('vbscript:')
  ) {
    return false
  }
  try {
    const parsed = new URL(trimmed, 'https://specenter.local')
    return (
      parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'mailto:'
    )
  } catch {
    return false
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function boundedString(value: unknown, max: number): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= max
}

function validateAttrs(
  nodeType: string,
  attrs: Record<string, unknown> | undefined,
  errors: string[],
  path: string,
): void {
  if (attrs === undefined) return
  if (!isPlainObject(attrs)) {
    errors.push(`${path}: attributes must be an object.`)
    return
  }
  for (const [key, value] of Object.entries(attrs)) {
    if (key === 'blockId') {
      if (!boundedString(value, PRD_DOCUMENT_LIMITS.maxBlockIdLength)) {
        errors.push(`${path}: blockId is invalid.`)
      }
      continue
    }
    if (nodeType === 'heading' && key === 'level') {
      if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 4) {
        errors.push(`${path}: heading level must be 1-4.`)
      }
      continue
    }
    if (nodeType === 'heading' && key === 'specCategories') {
      if (value !== null && !SpecSectionCategoriesSchema.safeParse(value).success)
        errors.push(`${path}: invalid specification categories.`)
      continue
    }
    if (nodeType === 'table' && key === 'specRepresentation') {
      if (value !== null && !SpecTableRepresentationSchema.safeParse(value).success) {
        errors.push(`${path}: invalid specification table representation.`)
      }
      continue
    }
    if (nodeType === 'orderedList' && key === 'start') {
      if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 100_000) {
        errors.push(`${path}: ordered list start is invalid.`)
      }
      continue
    }
    // The editor writes every optional attribute, as null when it is unset.
    if (nodeType === 'orderedList' && key === 'type') {
      if (value !== null && !ORDERED_LIST_TYPES.has(value)) {
        errors.push(`${path}: ordered list type is invalid.`)
      }
      continue
    }
    if (nodeType === 'codeBlock' && key === 'language') {
      if (value !== null && !boundedString(value, 40)) {
        errors.push(`${path}: code block language is invalid.`)
      }
      continue
    }
    if ((nodeType === 'tableCell' || nodeType === 'tableHeader') && key === 'colspan') {
      if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 100) {
        errors.push(`${path}: table cell colspan is invalid.`)
      }
      continue
    }
    if ((nodeType === 'tableCell' || nodeType === 'tableHeader') && key === 'rowspan') {
      if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 100) {
        errors.push(`${path}: table cell rowspan is invalid.`)
      }
      continue
    }
    if ((nodeType === 'tableCell' || nodeType === 'tableHeader') && key === 'colwidth') {
      if (
        value !== null &&
        (!Array.isArray(value) ||
          value.length > PRD_DOCUMENT_LIMITS.maxTableColumns ||
          value.some((width) => typeof width !== 'number' || width < 0 || width > 10_000))
      ) {
        errors.push(`${path}: table cell colwidth is invalid.`)
      }
      continue
    }
    if ((nodeType === 'tableCell' || nodeType === 'tableHeader') && key === 'align') {
      if (value !== null && !TABLE_CELL_ALIGNMENTS.has(value)) {
        errors.push(`${path}: table cell align is invalid.`)
      }
      continue
    }
    errors.push(`${path}: unsupported attribute "${key}".`)
  }
}

function validateMark(
  mark: PrdJsonMark,
  errors: string[],
  path: string,
  counters: { marks: number },
): void {
  counters.marks += 1
  if (!ALLOWED_MARK_TYPES.has(mark.type)) {
    errors.push(`${path}: unsupported mark "${mark.type}".`)
    return
  }
  if (mark.attrs !== undefined && !isPlainObject(mark.attrs)) {
    errors.push(`${path}: mark attributes must be an object.`)
    return
  }
  const attrs = mark.attrs ?? {}
  if (mark.type === 'link') {
    const href = attrs.href
    if (typeof href !== 'string' || !isSafeDocumentLink(href)) {
      errors.push(`${path}: link has an unsafe or missing URL.`)
    }
    for (const [key, value] of Object.entries(attrs)) {
      if (key === 'href') continue
      if (key === 'target' || key === 'rel' || key === 'class' || key === 'title') {
        if (value !== null && !boundedString(value, 200)) {
          errors.push(`${path}: link attribute "${key}" is invalid.`)
        }
        continue
      }
      errors.push(`${path}: unsupported link attribute "${key}".`)
    }
    return
  }
  if (Object.keys(attrs).length > 0) {
    errors.push(`${path}: mark "${mark.type}" does not support attributes.`)
  }
}

function validateInlineChild(
  child: PrdJsonNode,
  errors: string[],
  path: string,
  counters: { nodes: number; marks: number; textBytes: number },
): void {
  counters.nodes += 1
  if (child.type === 'text') {
    if (typeof child.text !== 'string' || child.text.length === 0) {
      errors.push(`${path}: text nodes require non-empty text.`)
      return
    }
    if (child.text.length > PRD_DOCUMENT_LIMITS.maxTextNodeLength) {
      errors.push(`${path}: text node is too long.`)
    }
    counters.textBytes += utf8Length(child.text)
    if (child.content !== undefined) {
      errors.push(`${path}: text nodes cannot have content.`)
    }
    if (child.attrs !== undefined) {
      errors.push(`${path}: text nodes cannot have attributes.`)
    }
    for (const mark of child.marks ?? []) {
      validateMark(mark, errors, path, counters)
    }
    return
  }
  if (child.type === 'hardBreak') {
    if (child.content !== undefined || child.text !== undefined) {
      errors.push(`${path}: hard breaks cannot have content.`)
    }
    return
  }
  errors.push(`${path}: inline content may only contain text or hard breaks.`)
}

function validateNode(
  node: PrdJsonNode,
  errors: string[],
  path: string,
  depth: number,
  counters: { nodes: number; marks: number; textBytes: number; tables: number },
): void {
  if (depth > PRD_DOCUMENT_LIMITS.maxDepth) {
    errors.push(`${path}: document nesting exceeds the supported depth.`)
    return
  }
  counters.nodes += 1
  if (!ALLOWED_NODE_TYPES.has(node.type)) {
    errors.push(`${path}: unsupported node type "${node.type}".`)
    return
  }
  validateAttrs(node.type, node.attrs, errors, path)
  if (node.marks !== undefined && node.type !== 'text') {
    for (const mark of node.marks) {
      validateMark(mark, errors, path, counters)
    }
  }
  const content = node.content ?? []

  switch (node.type) {
    case 'doc': {
      if (content.length === 0) errors.push(`${path}: document is empty.`)
      for (const child of content) {
        if (!BLOCK_NODE_TYPES.has(child.type)) {
          errors.push(`${path}: document children must be block nodes.`)
        }
      }
      break
    }
    case 'paragraph':
    case 'heading': {
      if (node.type === 'heading' && typeof node.attrs?.level !== 'number') {
        errors.push(`${path}: heading requires a level attribute.`)
      }
      for (const child of content) {
        validateInlineChild(child, errors, path, counters)
      }
      break
    }
    case 'blockquote': {
      for (const child of content) {
        if (!BLOCK_NODE_TYPES.has(child.type)) {
          errors.push(`${path}: blockquote may only contain block content.`)
        }
      }
      break
    }
    case 'bulletList':
    case 'orderedList': {
      if (content.length === 0) errors.push(`${path}: lists require at least one item.`)
      for (const child of content) {
        if (child.type !== 'listItem') {
          errors.push(`${path}: lists may only contain list items.`)
        }
      }
      break
    }
    case 'listItem': {
      for (const child of content) {
        if (
          child.type !== 'paragraph' &&
          child.type !== 'bulletList' &&
          child.type !== 'orderedList'
        ) {
          errors.push(`${path}: list items may only contain paragraphs or nested lists.`)
        }
      }
      break
    }
    case 'table': {
      counters.tables += 1
      if (counters.tables > PRD_DOCUMENT_LIMITS.maxTables) {
        errors.push(`${path}: document has too many tables.`)
      }
      if (content.length === 0) errors.push(`${path}: tables require rows.`)
      if (content.length > PRD_DOCUMENT_LIMITS.maxTableRows) {
        errors.push(`${path}: table has too many rows.`)
      }
      for (const row of content) {
        if (row.type !== 'tableRow') {
          errors.push(`${path}: tables may only contain rows.`)
          continue
        }
        const cells = row.content ?? []
        if (cells.length > PRD_DOCUMENT_LIMITS.maxTableColumns) {
          errors.push(`${path}: table row has too many cells.`)
        }
        for (const cell of cells) {
          if (cell.type !== 'tableCell' && cell.type !== 'tableHeader') {
            errors.push(`${path}: table rows may only contain cells.`)
          }
        }
      }
      break
    }
    case 'tableRow': {
      for (const cell of content) {
        if (cell.type !== 'tableCell' && cell.type !== 'tableHeader') {
          errors.push(`${path}: table rows may only contain cells.`)
        }
      }
      break
    }
    case 'tableCell':
    case 'tableHeader': {
      if (content.length === 0) errors.push(`${path}: table cells require block content.`)
      for (const child of content) {
        if (
          child.type !== 'paragraph' &&
          child.type !== 'bulletList' &&
          child.type !== 'orderedList' &&
          child.type !== 'codeBlock'
        ) {
          errors.push(`${path}: table cells contain unsupported content.`)
        }
      }
      break
    }
    case 'codeBlock': {
      for (const child of content) {
        if (child.type !== 'text' || (child.marks?.length ?? 0) > 0) {
          errors.push(`${path}: code blocks may only contain plain text.`)
        }
      }
      break
    }
    case 'horizontalRule': {
      if (content.length > 0) errors.push(`${path}: horizontal rules cannot have content.`)
      break
    }
    case 'hardBreak': {
      if (content.length > 0) errors.push(`${path}: hard breaks cannot have content.`)
      break
    }
    case 'text': {
      // Text nodes are only valid inline; they are handled by validateInlineChild.
      if (node.content !== undefined) errors.push(`${path}: text nodes cannot have content.`)
      break
    }
  }

  for (const child of content) {
    validateNode(child, errors, path, depth + 1, counters)
  }
}

export type DocumentValidationResult =
  | { ok: true; value: PrdJsonNode }
  | { ok: false; errors: string[] }

/** Validates a Spec editor document for compatibility, safety and bounds. */
export function validatePrdDocument(content: PrdJsonNode): DocumentValidationResult {
  const errors: string[] = []
  if (content.type !== 'doc') {
    return { ok: false, errors: ['The Spec document root must be a doc node.'] }
  }
  const counters = { nodes: 0, marks: 0, textBytes: 0, tables: 0 }
  validateNode(content, errors, 'doc', 0, counters)
  if (counters.nodes > PRD_DOCUMENT_LIMITS.maxNodes) {
    errors.push('The Spec document has too many nodes.')
  }
  if (counters.marks > PRD_DOCUMENT_LIMITS.maxMarks) {
    errors.push('The Spec document has too many marks.')
  }
  if (counters.textBytes > PRD_DOCUMENT_LIMITS.maxTextBytes) {
    errors.push('The Spec document text is too large.')
  }
  const blockIds = new Set<string>()
  const duplicateBlockIds = new Set<string>()
  const visit = (node: PrdJsonNode) => {
    const blockId = node.attrs?.blockId
    if (typeof blockId === 'string') {
      if (blockIds.has(blockId)) duplicateBlockIds.add(blockId)
      blockIds.add(blockId)
    }
    for (const child of node.content ?? []) visit(child)
  }
  visit(content)
  if (duplicateBlockIds.size > 0) {
    errors.push('The Spec document has duplicate block identities.')
  }
  return errors.length > 0
    ? { ok: false, errors: errors.slice(0, 20) }
    : { ok: true, value: content }
}

/** Validates section mappings against the actual document and canonical feature ids. */
export function validateSectionMappings(
  content: PrdJsonNode,
  mappings: readonly PrdSectionMapping[],
  validFeatureIds: ReadonlySet<string>,
): DocumentValidationResult {
  const errors: string[] = []
  const headings = new Map(
    extractTocHeadings(content).map((heading) => [heading.sectionId, heading]),
  )
  const seen = new Set<string>()
  if (mappings.length > PRD_DOCUMENT_LIMITS.maxMappings) {
    errors.push('Too many section mappings.')
  }
  for (const mapping of mappings) {
    if (seen.has(mapping.sectionId)) {
      errors.push(`Duplicate section mapping for ${mapping.sectionId}.`)
      continue
    }
    seen.add(mapping.sectionId)
    const heading = headings.get(mapping.sectionId)
    if (!heading) {
      errors.push(`Section mapping ${mapping.sectionId} does not reference a document heading.`)
      continue
    }
    if (mapping.headingText !== heading.text) {
      errors.push(`Section mapping ${mapping.sectionId} has stale heading text.`)
    }
    if (mapping.level !== heading.level) {
      errors.push(`Section mapping ${mapping.sectionId} has a stale heading level.`)
    }
    if (JSON.stringify(mapping.categories) !== JSON.stringify(heading.categories))
      errors.push(`Section mapping ${mapping.sectionId} has stale semantic categories.`)
    for (const featureId of mapping.sourceFeatureIds) {
      if (!validFeatureIds.has(featureId)) {
        errors.push(`Section mapping ${mapping.sectionId} references an unknown feature.`)
      }
    }
  }
  return errors.length > 0 ? { ok: false, errors } : { ok: true, value: content }
}

/** Canonical requirement identities are the heading section ids. */
export function collectRequirementIds(content: PrdJsonNode): string[] {
  return extractTocHeadings(content).map((heading) => heading.sectionId)
}
