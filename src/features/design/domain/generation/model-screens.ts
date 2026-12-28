import { z } from 'zod'
import { inspectDesignHtmlStructure } from '../content-editing'

/** Hard cap for one generated Design manifest (the prompt prefers 3-7). */
export const DESIGN_MANIFEST_MAX_SCREENS = 8

/**
 * Bounded model output contracts for Design generation.
 *
 * The model supplies only logical planning content and HTML. Canonical screen
 * identity, artifact/project identity, viewports, timestamps, source
 * references and revisions are assigned by the server.
 */

export const DesignScreenManifestItemSchema = z.object({
  /** Stable logical key used by the server to derive a stable screen id. */
  key: z
    .string()
    .trim()
    .min(1)
    .max(60)
    .regex(/^[a-z][a-z0-9-]*$/, 'Use a lowercase slug key.'),
  name: z.string().trim().min(1).max(120),
  // A missing purpose is normalized to the screen name by manifest validation.
  purpose: z.string().trim().max(600).default(''),
  screenType: z.string().trim().min(1).max(60).default('page'),
  /** Canonical Feature Canvas feature ids this screen serves. */
  featureIds: z.array(z.string().min(1).max(200)).max(50).default([]),
  /** Canonical acceptance criterion ids this screen covers. */
  acceptanceCriterionIds: z.array(z.string().min(1).max(200)).max(50).default([]),
  device: z.enum(['desktop', 'tablet', 'mobile']).default('desktop'),
  /**
   * S03 layout group assigned by the canonical design contract. Screens in one
   * group share one application shell, navigation and brand block.
   */
  layoutGroup: z.string().trim().min(1).max(60).optional(),
  /** Important interactions represented by the screen. */
  interactions: z.array(z.string().trim().min(1).max(200)).max(20).default([]),
})
export type DesignScreenManifestItem = z.infer<typeof DesignScreenManifestItemSchema>

export const DesignScreenManifestSchema = z.object({
  screens: z.array(DesignScreenManifestItemSchema).min(1).max(DESIGN_MANIFEST_MAX_SCREENS),
  /** Cross-screen visual notes the screen prompts must respect. */
  sharedVisualDirection: z.string().trim().max(1_500).optional(),
  /**
   * Revision of the canonical design contract every screen was planned against.
   * Present when the manifest was produced by the shared-contract pipeline.
   */
  designContractRevision: z.string().trim().min(1).max(80).optional(),
})
export type DesignScreenManifest = z.infer<typeof DesignScreenManifestSchema>

/** One complete, self-contained screen HTML document. */
export const DesignScreenHtmlSchema = z
  .object({
    html: z.string().min(1),
  })
  .strict()
export type DesignScreenHtml = z.infer<typeof DesignScreenHtmlSchema>

/**
 * Extracts a single screen HTML document from the provider response. The
 * configured provider occasionally wraps the object in a one-item array or
 * returns the document as a bare string; both are normalized to `{ html }`.
 */
export function extractDesignScreenHtml(raw: unknown): string | null {
  if (typeof raw === 'string') {
    return raw.trim().length > 0 ? raw : null
  }
  if (Array.isArray(raw)) {
    for (const item of raw) {
      const html = extractDesignScreenHtml(item)
      if (html) return html
    }
    return null
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null
  if ('html' in raw) {
    const direct = extractDesignScreenHtml(raw.html)
    if (direct) return direct
  }
  if ('document' in raw) {
    const nested = extractDesignScreenHtml(raw.document)
    if (nested) return nested
  }
  if ('content' in raw) {
    const nested = extractDesignScreenHtml(raw.content)
    if (nested) return nested
  }
  if ('code' in raw) {
    const nested = extractDesignScreenHtml(raw.code)
    if (nested) return nested
  }
  if ('markup' in raw) {
    const nested = extractDesignScreenHtml(raw.markup)
    if (nested) return nested
  }
  if ('screen' in raw) {
    const nested = extractDesignScreenHtml(raw.screen)
    if (nested) return nested
  }
  if ('result' in raw) {
    const nested = extractDesignScreenHtml(raw.result)
    if (nested) return nested
  }
  if ('screens' in raw) {
    const nested = extractDesignScreenHtml(raw.screens)
    if (nested) return nested
  }
  for (const value of Object.values(raw)) {
    if (typeof value === 'string' && /<!doctype html|<html\b|<body\b/i.test(value)) {
      return value
    }
    if (typeof value === 'object' && value !== null) {
      const nested = extractDesignScreenHtml(value)
      if (nested) return nested
    }
  }
  return null
}

/**
 * Normalizes provider manifest shapes before schema validation. The model
 * sometimes returns a bare screen array, a comma-separated string for list
 * fields, or a capitalized device name.
 */
export function normalizeDesignScreenManifestCandidate(raw: unknown): unknown {
  const candidate = Array.isArray(raw) ? { screens: raw } : raw
  if (
    typeof candidate !== 'object' ||
    candidate === null ||
    Array.isArray(candidate) ||
    !('screens' in candidate) ||
    !Array.isArray(candidate.screens)
  ) {
    return candidate
  }
  const screens: unknown[] = candidate.screens
  const seenKeys = new Set<string>()
  const normalizedScreens = screens.map((screen, index) => {
    if (typeof screen !== 'object' || screen === null || Array.isArray(screen)) return screen
    const item: Record<string, unknown> = { ...screen }
    const rawKey = typeof item.key === 'string' ? item.key : ''
    const rawName = typeof item.name === 'string' ? item.name : ''
    const baseSlug = toScreenSlug(rawKey) || toScreenSlug(rawName) || `screen-${index + 1}`
    let key = baseSlug
    let suffix = 2
    while (seenKeys.has(key)) {
      key = `${baseSlug}-${suffix}`
      suffix += 1
    }
    seenKeys.add(key)
    item.key = key
    item.name =
      rawName.trim() ||
      rawKey
        .trim()
        .split(/[-_\s]+/)
        .filter(Boolean)
        .map((part) => `${part.slice(0, 1).toUpperCase()}${part.slice(1)}`)
        .join(' ') ||
      `Screen ${index + 1}`
    if (typeof item.purpose !== 'string') item.purpose = item.name
    if (typeof item.screenType !== 'string' || !item.screenType.trim()) item.screenType = 'page'
    for (const keyName of ['featureIds', 'acceptanceCriterionIds', 'interactions']) {
      const value = item[keyName]
      if (typeof value === 'string') {
        item[keyName] = value
          .split(/[,;\n]+/)
          .map((part) => part.trim())
          .filter(Boolean)
      } else if (!Array.isArray(value)) {
        item[keyName] = []
      }
    }
    if (typeof item.device === 'string') {
      const device = item.device.trim().toLowerCase()
      item.device = device === 'tablet' || device === 'mobile' ? device : 'desktop'
    } else {
      item.device = 'desktop'
    }
    return item
  })
  return { ...candidate, screens: normalizedScreens }
}

function toScreenSlug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/^([0-9])/, 'screen-$1')
    .slice(0, 60)
}

const VOID_HTML_TAGS: Record<string, true> = {
  area: true,
  base: true,
  br: true,
  col: true,
  embed: true,
  hr: true,
  img: true,
  input: true,
  link: true,
  meta: true,
  param: true,
  source: true,
  track: true,
  wbr: true,
}

const BOOLEAN_ATTRS: Record<string, true> = {
  checked: true,
  disabled: true,
  multiple: true,
  readonly: true,
  required: true,
  selected: true,
}

function normalizeTagToken(token: string): string {
  if (!/^<\/?[A-Za-z]/.test(token) || /^<style\b/i.test(token)) return token
  if (token.startsWith('</')) return token.replace(/\s+>$/, '>')
  const selfClosingMatch = token.match(/\/\s*>$/)
  const selfClosing = selfClosingMatch !== null
  const end = selfClosing ? token.length - (selfClosingMatch?.[0].length ?? 0) : token.length - 1
  const inner = token.slice(1, end)
  const nameMatch = inner.match(/^([A-Za-z][A-Za-z0-9:-]*)/)
  if (!nameMatch) return token
  const name = nameMatch[1]!
  const attrsPart = inner.slice(name.length)
  const attrs: string[] = []
  const attrPattern = /([A-Za-z_:][-A-Za-z0-9_:.]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g
  let match: RegExpExecArray | null
  while ((match = attrPattern.exec(attrsPart)) !== null) {
    const attrName = match[1]!
    const value = match[2] ?? match[3] ?? match[4]
    if (value === undefined) {
      if (BOOLEAN_ATTRS[attrName.toLowerCase()] === true) attrs.push(attrName)
    } else {
      attrs.push(`${attrName}="${value.replace(/"/g, '&quot;')}"`)
    }
  }
  return `<${name}${attrs.length > 0 ? ` ${attrs.join(' ')}` : ''}${selfClosing ? ' /' : ''}>`
}

function balanceGeneratedHtml(html: string): string {
  const tagPattern = /<!--[\s\S]*?-->|<style\b[^>]*>[\s\S]*?<\/style>|<\/?[A-Za-z][^>]*>/gi
  const stack: string[] = []
  let output = ''
  let lastIndex = 0
  for (const match of html.matchAll(tagPattern)) {
    const token = normalizeTagToken(match[0])
    const start = match.index
    output += html.slice(lastIndex, start)
    lastIndex = start + match[0].length
    if (token.startsWith('<!--') || token.startsWith('<!') || /^<style\b/i.test(token)) {
      output += token
      continue
    }
    const closing = token.match(/^<\/([A-Za-z][A-Za-z0-9:-]*)\s*>$/)
    if (closing) {
      const tag = closing[1]!.toLowerCase()
      const openIndex = stack.lastIndexOf(tag)
      if (openIndex === -1) continue
      while (stack.length - 1 > openIndex) {
        output += `</${stack.pop()}>`
      }
      stack.pop()
      output += `</${tag}>`
      continue
    }
    const opening = token.match(/^<([A-Za-z][A-Za-z0-9:-]*)(?:\s[^>]*)?(\/?)>$/)
    if (!opening) {
      output += token
      continue
    }
    const tag = opening[1]!.toLowerCase()
    const selfClosing = opening[2] === '/' || VOID_HTML_TAGS[tag] === true
    output += token
    if (!selfClosing) stack.push(tag)
  }
  output += html.slice(lastIndex)
  while (stack.length > 0) {
    output += `</${stack.pop()}>`
  }
  return output
}

/**
 * Repairs provider-generated HTML before canonical validation. The model
 * sometimes returns a fragment, markdown fences, unclosed tags, or submit
 * buttons; structural repair keeps canonical safety validation authoritative.
 */
export function normalizeGeneratedDesignHtml(raw: string): string {
  let html = raw.trim()
  const fenced = html.match(/^```(?:html)?\s*([\s\S]*?)\s*```$/i)
  if (fenced) html = fenced[1]!.trim()
  const htmlStart = html.search(/<!doctype html|<html\b/i)
  if (htmlStart > 0) html = html.slice(htmlStart)
  const htmlEnd = html.lastIndexOf('</html>')
  if (htmlEnd !== -1) html = html.slice(0, htmlEnd + 7)
  const lastLt = html.lastIndexOf('<')
  if (lastLt !== -1 && html.indexOf('>', lastLt) === -1) html = html.slice(0, lastLt)
  const lastComment = html.lastIndexOf('<!--')
  if (lastComment !== -1 && html.indexOf('-->', lastComment) === -1) {
    html = html.slice(0, lastComment)
  }
  html = html.replace(/<button\b([^>]*)>/gi, (_match, attrs: string) => {
    const next = /\btype\s*=/i.test(attrs)
      ? attrs.replace(/\btype\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/i, 'type="button"')
      : attrs
    return `<button${next}>`
  })
  html = html.replace(/<form\b([^>]*)>/gi, (_match, attrs: string) => {
    const next = attrs.replace(/\baction\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/i, '')
    return `<form${next}>`
  })
  // Generated previews are inert: provider HTML often turns product copy such
  // as contact email addresses or social handles into real navigation links.
  // Keep the visible label and layout, but rewrite non-fragment links to the
  // preview-only fragment target enforced by canonical validation.
  html = html.replace(/<a\b[^>]*>/gi, (tag) =>
    tag.replace(
      /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i,
      (
        attribute,
        doubleQuoted: string | undefined,
        singleQuoted: string | undefined,
        bare: string | undefined,
      ) => {
        const value = (doubleQuoted ?? singleQuoted ?? bare ?? '').trim()
        return value === '' || value.startsWith('#') ? attribute : 'href="#"'
      },
    ),
  )
  // <desc> is inert SVG metadata outside the canonical tag allowlist. Remove
  // it instead of discarding an otherwise complete screen; aria-label, title
  // and visible text preserve the screen's accessibility information.
  html = html.replace(/<desc\b[^>]*>[\s\S]*?<\/desc>/gi, '').replace(/<desc\b[^>]*\/>/gi, '')
  html = html
    .replace(/@import[^;]*;?/gi, '')
    .replace(/@font-face\s*\{[^}]*\}/gi, '')
    .replace(/url\(\s*(['"]?)(.*?)\1\s*\)/gi, (match, _quote: string, value: string) =>
      /^data:image\//i.test(value.trim()) ? match : 'none',
    )
  const hasHtml = /<html\b/i.test(html)
  const hasBody = /<body\b/i.test(html)
  if (!hasHtml && !hasBody) {
    html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Screen</title></head><body>${html}</body></html>`
  } else if (hasHtml && !hasBody) {
    const headClose = html.search(/<\/head>/i)
    if (headClose !== -1) {
      const insertAt = headClose + 7
      html = `${html.slice(0, insertAt)}<body>${html.slice(insertAt)}`
    } else {
      html = html.replace(/<html\b[^>]*>/i, (match) => `${match}<body>`)
    }
    if (!/<\/body>/i.test(html)) {
      html = /<\/html>\s*$/i.test(html)
        ? html.replace(/<\/html>\s*$/i, '</body></html>')
        : `${html}</body></html>`
    }
  }
  return balanceGeneratedHtml(html)
}

const GENERATED_SUBSTANTIAL_TEXT_LENGTH = 20
const SUBSTANTIAL_CONTENT_TAGS: Record<string, true> = {
  button: true,
  img: true,
  input: true,
  select: true,
  svg: true,
  table: true,
  textarea: true,
  video: true,
}

/** Rejects provider stubs while allowing concise but real generated screens. */
export function hasSubstantialGeneratedContent(html: string): boolean {
  const inspected = inspectDesignHtmlStructure(html)
  if (!inspected.ok) return false
  if (inspected.structure.meaningfulTextLength >= GENERATED_SUBSTANTIAL_TEXT_LENGTH) {
    return true
  }
  return inspected.structure.elements.some(
    (element) => SUBSTANTIAL_CONTENT_TAGS[element.tag] === true,
  )
}

/** Derives the authoritative stable screen identity from the logical key. */
export function assignDesignScreenId(projectId: string, key: string): string {
  const slug = key
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
  return `screen_${projectId}_${slug}`
}
