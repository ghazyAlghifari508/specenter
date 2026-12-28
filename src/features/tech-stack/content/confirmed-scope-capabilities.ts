import type { ConfirmedDiscoveryContext } from '@/schemas/discovery'

const PLACEHOLDER_VALUES: Record<string, true> = {
  'no answer selected yet': true,
  'no answer provided yet': true,
  'not sure yet': true,
  'not decided yet': true,
  'nothing else for now': true,
  'no additional requirements': true,
  'no additional details provided': true,
  'not provided': true,
  'no answer': true,
}

const CAPABILITY_QUESTION_CODES = ['BL04', 'DQ03'] as const

function splitCapabilityList(value: string): string[] {
  return value
    .split(/,\s+|\r?\n|;\s+/)
    .map((item) =>
      item
        .trim()
        .replace(/\.$/, '')
        .replace(/^(?:and|or)\s+/i, '')
        .trim(),
    )
    .filter((item) => item.length > 0 && !PLACEHOLDER_VALUES[item.toLowerCase()])
}

function normalizeCapability(item: string): string {
  const collapsed = item.replace(/\s+/g, ' ').trim().replace(/\.$/, '')
  if (collapsed.length === 0) {
    return ''
  }
  const capped = collapsed.charAt(0).toUpperCase() + collapsed.slice(1)
  const words = capped.split(' ')
  return words.length > 12 ? `${words.slice(0, 12).join(' ')}…` : capped
}

function uniqueCapabilities(items: readonly string[]): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const item of items) {
    const normalized = normalizeCapability(item)
    if (!normalized) {
      continue
    }
    const key = normalized.toLowerCase()
    if (seen.has(key)) {
      continue
    }
    seen.add(key)
    result.push(normalized)
    if (result.length >= 12) {
      break
    }
  }
  return result
}

const IDEA_CAPABILITY_ACTION =
  /\b(?:manage|track|create|add|edit|update|assign|priorit\w*|report\w*|review|approve|organi[sz]\w*|schedule|book|reserve|publish|search|filter|monitor|export|import|notif\w*|messag\w*|comment\w*|notes?|share|invite|configur\w*|admin\w*|log|capture|record|view|browse|list|plan|billing|invoice|pay|checkout|order|ticket\w*|categor\w*|sync|route|escalate)\w*/i

function tidyIdeaClause(clause: string): string {
  const cleaned = clause
    .replace(/^(?:and|or|the|a|an|to|for|users?\s+can|they\s+can|teams?\s+can)\s+/i, '')
    .replace(/[.]$/, '')
    .trim()
  if (cleaned.length === 0) {
    return ''
  }
  return cleaned
}

/**
 * Extracts explicitly confirmed capability phrases from the idea text when
 * structured capability answers are unavailable. Only clauses that name a
 * concrete action are kept; vague prose produces no capability.
 */
export function extractIdeaTextCapabilities(ideaText: string): string[] {
  const text = ideaText.trim()
  if (text.length === 0) {
    return []
  }

  const candidates: string[] = []
  const collector = text.match(
    /\b(?:where|that|which)\s+(?:users?|teams?|customers?|staff|members?)?\s*(?:can|will|should|lets?\s+users?|allows?\s+users?\s+to)\s+(.+)$/i,
  )
  const withList = text.match(/\b(?:with|including|supporting|supports|includes)\s+(.+)$/i)
  const source = collector?.[1] ?? withList?.[1] ?? null
  if (source) {
    for (const clause of source.split(/,\s*|;\s*|\s+and\s+/i)) {
      const tidy = tidyIdeaClause(clause)
      if (tidy.length > 0 && tidy.split(/\s+/).length <= 8 && IDEA_CAPABILITY_ACTION.test(tidy)) {
        candidates.push(tidy)
      }
    }
  }

  if (candidates.length === 0) {
    const sentences = text.split(/[.;]\s*/)
    for (const sentence of sentences) {
      const match = sentence.match(
        /\b(?:to|for)\s+(manage|track|create|organize|assign|plan|schedule|publish|review|report|monitor|capture|record)\s+(.+)$/i,
      )
      if (!match) {
        continue
      }
      const object = match[2]?.split(/\s+for\s+/i)[0]?.trim() ?? ''
      if (object.length > 0 && object.split(/\s+/).length <= 6) {
        candidates.push(`${match[1]} ${object}`)
      }
    }
  }

  return uniqueCapabilities(candidates)
}

/**
 * Confirmed product capabilities from structured discovery answers
 * (`BL04`, with legacy `DQ03` compatibility), falling back to explicit
 * capability clauses in the confirmed idea text.
 */
export function extractConfirmedCapabilities(confirmed: ConfirmedDiscoveryContext): string[] {
  const structured: string[] = []
  for (const code of CAPABILITY_QUESTION_CODES) {
    for (const item of confirmed.items) {
      if (item.code !== code) {
        continue
      }
      structured.push(...splitCapabilityList(item.displayValue))
    }
  }

  const normalized = uniqueCapabilities(structured)
  if (normalized.length > 0) {
    return normalized
  }
  return extractIdeaTextCapabilities(confirmed.ideaText)
}

export function slugifyCapability(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 28)
}
