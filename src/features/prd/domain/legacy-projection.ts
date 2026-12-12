import type { PrdJsonNode } from '@/schemas/prd'

/**
 * Legacy projection for Spec documents generated before the R38.30 filler
 * removal. Persisted content and version snapshots are never rewritten; this
 * pure transform only removes paragraphs that exactly match the known
 * generated filler sentences, Priority/Group metadata lines, and
 * proposed/pending blocks whose every item is known filler, for display and
 * export of the current document.
 */

const FILLER_PATTERNS: readonly RegExp[] = [
  /^The interaction outcome and state transitions for .+ are not described in the confirmed feature canvas\.$/,
  /^.+ is confirmed in the .+ group, but the feature canvas does not describe its behaviour yet\.$/,
  /^The individual inputs and validation rules of .+ are not itemised in the confirmed feature canvas\.$/,
  /^No confirmed Discovery decision describes .+ yet\.$/,
  /^The confirmed feature scope does not name a specific audience yet; the target users must be confirmed before the first release is scheduled\.$/,
  /^The intended users are not described in the confirmed Discovery answers\.$/,
  /^No measurable objective was confirmed in Discovery, so no success target is assumed\.$/,
  /^No explicit objective was confirmed in Discovery\.$/,
  /^No measurable success criterion was confirmed\. Target values and measurement windows are deliberately not invented\.$/,
  /^No explicit business rule or validation requirement is confirmed\. Confirm required inputs, allowed values, and failure handling before implementation\.$/,
  /^No measurable non-functional target is confirmed\. Define privacy, security, reliability, and performance targets before release\.$/,
  /^No external integration is included in the confirmed first-release scope\.$/,
  /^No capability was explicitly excluded from the confirmed first-release scope\.$/,
  /^Every confirmed requirement is resolved against the selected planning artifacts\.$/,
  /^No functional behaviour is confirmed for the first release\.$/,
  /^No persistence capability is confirmed yet\.$/,
  /^No additional discovery framing is recorded\.$/,
  /^\*\*Input and output data:\*\* unresolved\b.*$/,
  /^Input and output data: unresolved\b.*$/,
  /^\*\*Error handling:\*\* unresolved\b.*$/,
  /^Error handling: unresolved\b.*$/,
  /^\*\*Known operation:\*\* the exact endpoint or SDK operation is not recorded in the confirmed planning artifacts\.$/,
  /^Known operation: the exact endpoint or SDK operation is not recorded in the confirmed planning artifacts\.$/,
]

const META_LINE_PATTERN = /^(?:\*\*)?(?:Priority|Group):\s*.+$/
const PROPOSED_HEADINGS: Record<string, true> = {
  'Proposed behaviour (pending confirmation)': true,
  'Pending detail': true,
}

function nodeText(node: PrdJsonNode): string {
  if (node.type === 'text') {
    return node.text ?? ''
  }
  if (node.type === 'hardBreak' || node.type === 'hard_break') {
    return '\n'
  }
  return (node.content ?? []).map(nodeText).join('')
}

function normalized(text: string): string {
  return text.replace(/\s+/g, ' ').trim()
}

function isFillerText(text: string): boolean {
  const value = normalized(text)
  return FILLER_PATTERNS.some((pattern) => pattern.test(value))
}

function stripMetaLines(node: PrdJsonNode): PrdJsonNode | null {
  const text = nodeText(node)
  const lines = text.split('\n')
  if (!lines.some((line) => META_LINE_PATTERN.test(line.trim()))) {
    return node
  }
  const kept = lines
    .filter((line) => !META_LINE_PATTERN.test(line.trim()))
    .join('\n')
    .trim()
  if (!kept) {
    return null
  }
  return { type: 'paragraph', content: [{ type: 'text', text: kept }] }
}

function isAllFillerList(node: PrdJsonNode): boolean {
  const items = node.content ?? []
  if (items.length === 0) {
    return false
  }
  return items.every((item) => isFillerText(nodeText(item).replace(/^-+\s*/, '')))
}

function projectChildren(children: PrdJsonNode[]): PrdJsonNode[] {
  const projected: PrdJsonNode[] = []
  for (let index = 0; index < children.length; index += 1) {
    const node = children[index]!
    if (node.type === 'paragraph') {
      const text = normalized(nodeText(node))
      if (PROPOSED_HEADINGS[text] === true) {
        const next = children[index + 1]
        if (next && next.type === 'bulletList' && isAllFillerList(next)) {
          index += 1
          continue
        }
      }
      if (isFillerText(text)) {
        continue
      }
      const stripped = stripMetaLines(node)
      if (stripped) {
        projected.push(stripped)
      }
      continue
    }
    if (node.content && node.type !== 'text') {
      projected.push({ ...node, content: projectChildren(node.content) })
      continue
    }
    projected.push(node)
  }
  return projected
}

export function projectLegacySpecContent(content: PrdJsonNode): PrdJsonNode {
  if (!content.content) {
    return content
  }
  return { ...content, content: projectChildren(content.content) }
}
