import type { PrdFeatureTraceability } from '@/features/feature-canvas/domain/hierarchy-schema'
import type { PrdJsonNode, PrdSectionMapping } from '@/schemas/prd'
import { SpecSectionCategoriesSchema, type SpecSectionCategory } from '@/schemas/prd'

export interface ExtractedTocHeading {
  sectionId: string
  level: number
  text: string
  index: number
  categories?: SpecSectionCategory[]
}

const BLOCK_NODE_TYPES = new Set([
  'heading',
  'paragraph',
  'bulletList',
  'orderedList',
  'listItem',
  'table',
  'horizontalRule',
  'blockquote',
  'codeBlock',
])

const PRESENTATIONAL_ONLY_MARKS = new Set(['bold', 'italic', 'underline', 'strike', 'code'])

function createUniqueBlockId(prefix: string, used: Set<string>): string {
  let counter = 1
  let candidate = `${prefix}_${counter}`
  while (used.has(candidate)) {
    counter += 1
    candidate = `${prefix}_${counter}`
  }
  used.add(candidate)
  return candidate
}

function stableSlug(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 24) || 'block'
  )
}

export function extractPlainText(node: PrdJsonNode | undefined): string {
  if (!node) {
    return ''
  }
  if (typeof node.text === 'string') {
    return node.text
  }
  if (!node.content || node.content.length === 0) {
    return ''
  }
  const joiner =
    node.type === 'doc' ||
    node.type === 'bulletList' ||
    node.type === 'orderedList' ||
    node.type === 'table' ||
    node.type === 'tableRow'
      ? '\n'
      : ''
  return node.content.map((child) => extractPlainText(child)).join(joiner)
}

export function normalizeBlockIdentities(doc: PrdJsonNode): PrdJsonNode {
  const usedIds = new Set<string>()

  function cloneAndNormalize(node: PrdJsonNode): PrdJsonNode {
    let nextAttrs = node.attrs ? { ...node.attrs } : undefined
    // Editor defaults must not change the identity of a legacy document.
    if (nextAttrs?.specCategories === null) delete nextAttrs.specCategories
    if (nextAttrs?.specRepresentation === null) delete nextAttrs.specRepresentation

    if (BLOCK_NODE_TYPES.has(node.type)) {
      const existingId =
        nextAttrs && typeof nextAttrs.blockId === 'string' && nextAttrs.blockId.trim().length > 0
          ? nextAttrs.blockId.trim()
          : null

      if (existingId && !usedIds.has(existingId)) {
        usedIds.add(existingId)
      } else {
        const hint =
          node.type === 'heading'
            ? `sec_${stableSlug(extractPlainText(node))}`
            : `blk_${node.type.slice(0, 4)}`
        const assignedId = createUniqueBlockId(hint, usedIds)
        nextAttrs = {
          ...nextAttrs,
          blockId: assignedId,
        }
      }
    }

    const nextContent = node.content?.map((child) => cloneAndNormalize(child))
    return {
      type: node.type,
      ...(nextAttrs ? { attrs: nextAttrs } : {}),
      ...(node.marks ? { marks: node.marks.map((m) => ({ ...m })) } : {}),
      ...(typeof node.text === 'string' ? { text: node.text } : {}),
      ...(nextContent ? { content: nextContent } : {}),
    }
  }

  return cloneAndNormalize(doc)
}

function fnv1aDigest(input: string, prefix: string): string {
  let hash = 2166136261
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return `${prefix}_${(hash >>> 0).toString(16)}`
}

export function computeContentRevision(doc: PrdJsonNode): string {
  return fnv1aDigest(JSON.stringify(doc), 'prdrev')
}

function stripPresentationalMarks(node: PrdJsonNode): PrdJsonNode {
  const semanticMarks = node.marks?.filter((mark) => !PRESENTATIONAL_ONLY_MARKS.has(mark.type))
  const attrsWithoutOrderJitter = node.attrs ? { ...node.attrs } : undefined
  return {
    type: node.type,
    ...(attrsWithoutOrderJitter ? { attrs: attrsWithoutOrderJitter } : {}),
    ...(semanticMarks && semanticMarks.length > 0 ? { marks: semanticMarks } : {}),
    ...(typeof node.text === 'string' ? { text: node.text } : {}),
    ...(node.content ? { content: node.content.map(stripPresentationalMarks) } : {}),
  }
}

export function computeMeaningfulRequirementRevision(doc: PrdJsonNode): string {
  return fnv1aDigest(JSON.stringify(stripPresentationalMarks(doc)), 'reqrev')
}

export function extractTocHeadings(doc: PrdJsonNode): ExtractedTocHeading[] {
  const headings: ExtractedTocHeading[] = []
  const content = doc.content ?? []

  for (let i = 0; i < content.length; i += 1) {
    const node = content[i]!
    if (node.type !== 'heading') {
      continue
    }
    const levelRaw = node.attrs?.level
    const level = typeof levelRaw === 'number' ? levelRaw : 2
    if (level > 4) {
      continue
    }
    const text = extractPlainText(node).trim()
    if (!text) {
      continue
    }
    const blockId =
      typeof node.attrs?.blockId === 'string' && node.attrs.blockId.length > 0
        ? node.attrs.blockId
        : `heading_${i}`
    const categories = SpecSectionCategoriesSchema.safeParse(node.attrs?.specCategories)
    headings.push({
      sectionId: blockId,
      level,
      text,
      index: headings.length,
      ...(categories.success ? { categories: categories.data } : {}),
    })
  }

  return headings
}

export interface TopLevelSectionHeading {
  sectionId: string
  level: number
  label: string
}

/**
 * Strips the numeric section prefix ("1. ", "4.2. ") from a heading for display.
 * The canonical heading text stays untouched.
 */
export function stripSectionNumber(text: string): string {
  const withoutNumber = text.replace(/^\s*\d+(?:\.\d+)*[.)]?\s+/, '').trim()
  return withoutNumber.length > 0 ? withoutNumber : text.trim()
}

/**
 * Derives the PRD's main sections from canonical headings: a leading level-1
 * heading is treated as the document title, and the shallowest remaining level
 * becomes the main section level. Subsections and deeper levels are excluded.
 */
export function extractTopLevelSectionHeadings(
  headings: readonly ExtractedTocHeading[],
): TopLevelSectionHeading[] {
  const withoutDocumentTitle = headings.filter((heading) => heading.level >= 2)
  const pool = withoutDocumentTitle.length > 0 ? withoutDocumentTitle : headings
  if (pool.length === 0) {
    return []
  }
  const topLevel = Math.min(...pool.map((heading) => heading.level))
  return pool
    .filter((heading) => heading.level === topLevel)
    .map((heading) => ({
      sectionId: heading.sectionId,
      level: heading.level,
      label: stripSectionNumber(heading.text),
    }))
}

/**
 * Maps the currently visible heading (which may be a subsection) to its owning
 * main section, so outline highlighting always resolves to a top-level entry.
 */
export function resolveTopLevelSectionId(
  headings: readonly ExtractedTocHeading[],
  activeSectionId: string | null,
): string | null {
  if (!activeSectionId) {
    return null
  }
  const sections = extractTopLevelSectionHeadings(headings)
  if (sections.length === 0) {
    return null
  }
  const activeIndex = headings.findIndex((heading) => heading.sectionId === activeSectionId)
  if (activeIndex < 0) {
    return null
  }
  for (let index = activeIndex; index >= 0; index -= 1) {
    const candidate = headings[index]
    if (candidate && sections.some((section) => section.sectionId === candidate.sectionId)) {
      return candidate.sectionId
    }
  }
  return null
}

export function reconcileSectionMappings(
  doc: PrdJsonNode,
  existingMappings: readonly PrdSectionMapping[],
  traceability: readonly PrdFeatureTraceability[] = [],
): PrdSectionMapping[] {
  const headings = extractTocHeadings(doc)
  const existingById = new Map(existingMappings.map((m) => [m.sectionId, m]))

  return headings.map((h) => {
    const existing = existingById.get(h.sectionId)
    if (existing) {
      return {
        sectionId: h.sectionId,
        headingText: h.text,
        level: h.level,
        sourceFeatureIds: [...existing.sourceFeatureIds],
        ...(h.categories ? { categories: h.categories } : {}),
      }
    }

    // Match initial traceability conservatively only when heading matches a known feature title
    const lowerHeading = h.text.toLowerCase()
    const matchedFeatureIds = traceability
      .filter((item) => lowerHeading.includes(item.title.toLowerCase()))
      .map((item) => item.featureId)

    return {
      sectionId: h.sectionId,
      headingText: h.text,
      level: h.level,
      sourceFeatureIds: matchedFeatureIds,
      ...(h.categories ? { categories: h.categories } : {}),
    }
  })
}

/**
 * Deterministic digest per requirement section: the heading text plus every
 * following block until the next heading. Used to identify exactly which
 * requirements changed when a Spec is edited, without storing the old document.
 */
export function computeRequirementDigests(doc: PrdJsonNode): Record<string, string> {
  const digests: Record<string, string> = {}
  const content = doc.content ?? []
  let currentId: string | null = null
  let currentPayload: PrdJsonNode[] = []
  const flush = () => {
    if (currentId) {
      digests[currentId] = fnv1aDigest(JSON.stringify(currentPayload), 'req')
    }
    currentPayload = []
  }
  for (const node of content) {
    if (node.type === 'heading') {
      flush()
      currentId =
        typeof node.attrs?.blockId === 'string' && node.attrs.blockId.length > 0
          ? node.attrs.blockId
          : null
      currentPayload = [node]
      continue
    }
    if (currentId) currentPayload.push(node)
  }
  flush()
  return digests
}

/**
 * Requirement ids whose content changed or disappeared between two digest
 * maps. Newly added requirements are not "affected" existing requirements;
 * callers may include them separately when they need to.
 */
export function diffRequirementDigests(
  previous: Readonly<Record<string, string>>,
  next: Readonly<Record<string, string>>,
): string[] {
  const changed: string[] = []
  for (const [id, digest] of Object.entries(previous)) {
    if (next[id] !== digest) changed.push(id)
  }
  return changed
}
