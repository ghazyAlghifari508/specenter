import type { PrdJsonNode } from '@/schemas/prd'
import { extractPlainText } from '../domain/document-identity'

export interface DiffBlockChange {
  kind: 'added' | 'removed' | 'unchanged'
  nodeType: string
  blockId: string | null
  lines: string[]
}

export interface DiffSectionItem {
  sectionId: string
  heading: string
  status: 'added' | 'removed' | 'modified' | 'unchanged'
  changes: DiffBlockChange[]
  originalBlocks: PrdJsonNode[]
  proposedBlocks: PrdJsonNode[]
}

export interface PrdDiffResult {
  hasChanges: boolean
  modifiedSectionsCount: number
  sections: DiffSectionItem[]
  changedSections: DiffSectionItem[]
}

interface ParsedSection {
  sectionId: string
  heading: string
  headingNode: PrdJsonNode | null
  bodyNodes: PrdJsonNode[]
}

function getBlockId(node: PrdJsonNode): string | null {
  return typeof node.attrs?.blockId === 'string' ? node.attrs.blockId : null
}

function formatBlockReadableLines(node: PrdJsonNode): string[] {
  if (node.type === 'horizontalRule') {
    return ['---']
  }
  if (node.type === 'bulletList' || node.type === 'orderedList') {
    const items = node.content ?? []
    return items.map((item, idx) => {
      const marker = node.type === 'orderedList' ? `${idx + 1}. ` : '- '
      return `${marker}${extractPlainText(item).trim()}`
    })
  }
  if (node.type === 'table') {
    const rows = node.content ?? []
    return rows.map((row) => {
      const cells = (row.content ?? []).map((cell) => extractPlainText(cell).trim())
      return `| ${cells.join(' | ')} |`
    })
  }
  const text = extractPlainText(node).trim()
  return text ? [text] : []
}

function normalizeNodeForSemanticComparison(node: PrdJsonNode): unknown {
  return {
    type: node.type,
    attrs: node.attrs
      ? Object.fromEntries(Object.entries(node.attrs).filter(([k]) => k !== 'blockId'))
      : undefined,
    marks: node.marks ?? [],
    text: node.text ?? undefined,
    content: node.content ? node.content.map(normalizeNodeForSemanticComparison) : undefined,
  }
}

export function areNodesSemanticallyEqual(a: PrdJsonNode, b: PrdJsonNode): boolean {
  return (
    JSON.stringify(normalizeNodeForSemanticComparison(a)) ===
    JSON.stringify(normalizeNodeForSemanticComparison(b))
  )
}

function describeRichDifference(a: PrdJsonNode, b: PrdJsonNode): string | null {
  const textA = formatBlockReadableLines(a).join(' ')
  const textB = formatBlockReadableLines(b).join(' ')
  if (textA === textB && !areNodesSemanticallyEqual(a, b)) {
    return `${textB} [formatting/structure updated]`
  }
  return null
}

function segmentDocumentSections(doc: PrdJsonNode): ParsedSection[] {
  const content = doc.content ?? []
  const sections: ParsedSection[] = []
  let current: ParsedSection = {
    sectionId: '__preamble__',
    heading: 'Document intro',
    headingNode: null,
    bodyNodes: [],
  }

  for (let i = 0; i < content.length; i += 1) {
    const node = content[i]!
    if (node.type === 'heading') {
      if (current.headingNode || current.bodyNodes.length > 0) {
        sections.push(current)
      }
      const sectionId = getBlockId(node) ?? `heading_${i}`
      current = {
        sectionId,
        heading: extractPlainText(node).trim() || 'Untitled section',
        headingNode: node,
        bodyNodes: [],
      }
    } else {
      current.bodyNodes.push(node)
    }
  }

  if (current.headingNode || current.bodyNodes.length > 0) {
    sections.push(current)
  }

  return sections
}

function diffSectionBodies(
  baseNodes: readonly PrdJsonNode[],
  propNodes: readonly PrdJsonNode[],
): DiffBlockChange[] {
  const changes: DiffBlockChange[] = []
  const matchedPropIndices = new Set<number>()

  for (let i = 0; i < baseNodes.length; i += 1) {
    const baseNode = baseNodes[i]!
    const baseId = getBlockId(baseNode)

    // Find corresponding proposed node by stable blockId first, fallback by same index if both unkeyed
    let matchIdx = -1
    if (baseId) {
      matchIdx = propNodes.findIndex(
        (pn, idx) => !matchedPropIndices.has(idx) && getBlockId(pn) === baseId,
      )
    }
    if (matchIdx === -1 && i < propNodes.length && !matchedPropIndices.has(i)) {
      const candidate = propNodes[i]!
      if (candidate.type === baseNode.type) {
        matchIdx = i
      }
    }

    if (matchIdx === -1) {
      const lines = formatBlockReadableLines(baseNode)
      if (lines.length > 0) {
        changes.push({
          kind: 'removed',
          nodeType: baseNode.type,
          blockId: baseId,
          lines,
        })
      }
      continue
    }

    matchedPropIndices.add(matchIdx)
    const propNode = propNodes[matchIdx]!

    if (areNodesSemanticallyEqual(baseNode, propNode)) {
      const lines = formatBlockReadableLines(baseNode)
      if (lines.length > 0) {
        changes.push({
          kind: 'unchanged',
          nodeType: baseNode.type,
          blockId: baseId,
          lines,
        })
      }
    } else {
      const removedLines = formatBlockReadableLines(baseNode)
      const richHint = describeRichDifference(baseNode, propNode)
      const addedLines = richHint ? [richHint] : formatBlockReadableLines(propNode)

      if (removedLines.length > 0) {
        changes.push({
          kind: 'removed',
          nodeType: baseNode.type,
          blockId: baseId,
          lines: removedLines,
        })
      }
      if (addedLines.length > 0) {
        changes.push({
          kind: 'added',
          nodeType: propNode.type,
          blockId: getBlockId(propNode),
          lines: addedLines,
        })
      }
    }
  }

  // Remaining unmatched proposed blocks are additions
  for (let j = 0; j < propNodes.length; j += 1) {
    if (matchedPropIndices.has(j)) {
      continue
    }
    const propNode = propNodes[j]!
    const lines = formatBlockReadableLines(propNode)
    if (lines.length > 0) {
      changes.push({
        kind: 'added',
        nodeType: propNode.type,
        blockId: getBlockId(propNode),
        lines,
      })
    }
  }

  return changes
}

export function computePrdDiff(baseDoc: PrdJsonNode, proposedDoc: PrdJsonNode): PrdDiffResult {
  const baseSections = segmentDocumentSections(baseDoc)
  const propSections = segmentDocumentSections(proposedDoc)

  const usedPropIdx = new Set<number>()
  const sections: DiffSectionItem[] = []

  for (const baseSec of baseSections) {
    let propIdx = propSections.findIndex(
      (ps, idx) => !usedPropIdx.has(idx) && ps.sectionId === baseSec.sectionId,
    )
    if (propIdx === -1) {
      propIdx = propSections.findIndex(
        (ps, idx) =>
          !usedPropIdx.has(idx) && ps.heading.toLowerCase() === baseSec.heading.toLowerCase(),
      )
    }

    if (propIdx === -1) {
      const changes: DiffBlockChange[] = baseSec.bodyNodes
        .map((n) => ({
          kind: 'removed' as const,
          nodeType: n.type,
          blockId: getBlockId(n),
          lines: formatBlockReadableLines(n),
        }))
        .filter((c) => c.lines.length > 0)

      sections.push({
        sectionId: baseSec.sectionId,
        heading: baseSec.heading,
        status: 'removed',
        changes,
        originalBlocks: baseSec.headingNode
          ? [baseSec.headingNode, ...baseSec.bodyNodes]
          : baseSec.bodyNodes,
        proposedBlocks: [],
      })
      continue
    }

    usedPropIdx.add(propIdx)
    const propSec = propSections[propIdx]!

    const headingChanged =
      baseSec.headingNode && propSec.headingNode
        ? !areNodesSemanticallyEqual(baseSec.headingNode, propSec.headingNode)
        : false

    const bodyChanges = diffSectionBodies(baseSec.bodyNodes, propSec.bodyNodes)
    const changes: DiffBlockChange[] = [...bodyChanges]
    if (headingChanged && baseSec.headingNode && propSec.headingNode) {
      changes.unshift(
        {
          kind: 'removed',
          nodeType: 'heading',
          blockId: baseSec.sectionId,
          lines: [baseSec.heading],
        },
        {
          kind: 'added',
          nodeType: 'heading',
          blockId: propSec.sectionId,
          lines: [propSec.heading],
        },
      )
    }

    const hasDiff = changes.some((c) => c.kind !== 'unchanged')
    sections.push({
      sectionId: propSec.sectionId,
      heading: propSec.heading,
      status: hasDiff ? 'modified' : 'unchanged',
      changes,
      originalBlocks: baseSec.headingNode
        ? [baseSec.headingNode, ...baseSec.bodyNodes]
        : baseSec.bodyNodes,
      proposedBlocks: propSec.headingNode
        ? [propSec.headingNode, ...propSec.bodyNodes]
        : propSec.bodyNodes,
    })
  }

  // Newly added sections
  for (let j = 0; j < propSections.length; j += 1) {
    if (usedPropIdx.has(j)) {
      continue
    }
    const propSec = propSections[j]!
    const changes: DiffBlockChange[] = propSec.bodyNodes
      .map((n) => ({
        kind: 'added' as const,
        nodeType: n.type,
        blockId: getBlockId(n),
        lines: formatBlockReadableLines(n),
      }))
      .filter((c) => c.lines.length > 0)

    sections.push({
      sectionId: propSec.sectionId,
      heading: propSec.heading,
      status: 'added',
      changes,
      originalBlocks: [],
      proposedBlocks: propSec.headingNode
        ? [propSec.headingNode, ...propSec.bodyNodes]
        : propSec.bodyNodes,
    })
  }

  const changedSections = sections.filter((s) => s.status !== 'unchanged')
  return {
    hasChanges: changedSections.length > 0,
    modifiedSectionsCount: changedSections.length,
    sections,
    changedSections,
  }
}
