import {
  DESIGN_MAX_HTML_BYTES_PER_SCREEN,
  DESIGN_MAX_SCREENS,
  DESIGN_MAX_TOTAL_HTML_BYTES,
} from '@/schemas/design'
import {
  inspectDesignHtmlStructure,
  validateDesignHtml,
  type DesignHtmlStructure,
  type DesignHtmlStructureElement,
} from './content-editing'

/**
 * Authoritative safety validation for canonical Design screen HTML.
 *
 * Generated, manually edited, assistant-proposed and restored HTML all pass
 * through this single parser-based boundary before persistence. The preview
 * iframe remains the runtime isolation boundary (`sandbox=""` for display,
 * `allow-scripts` without `allow-same-origin` for the trusted editing bridge);
 * this validator keeps active content and external resources out of the
 * canonical document in the first place.
 *
 * It validates structure with the existing Design tokenizer (never regular
 * expressions alone), enforces a tag/attribute allowlist, bounds every payload
 * dimension and rejects unsafe URL-bearing attributes and CSS.
 */

export type DesignHtmlValidationResult =
  | { ok: true; html: string }
  | { ok: false; error: string; issues?: string[] }

/** Element tags permitted in a canonical screen document. */
const ALLOWED_TAGS: ReadonlySet<string> = new Set([
  'html',
  'head',
  'body',
  'title',
  'meta',
  'style',
  'div',
  'section',
  'article',
  'aside',
  'header',
  'footer',
  'main',
  'nav',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'p',
  'span',
  'a',
  'ul',
  'ol',
  'li',
  'dl',
  'dt',
  'dd',
  'table',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'th',
  'td',
  'caption',
  'colgroup',
  'col',
  'form',
  'label',
  'input',
  'textarea',
  'select',
  'option',
  'optgroup',
  'button',
  'img',
  'figure',
  'figcaption',
  'blockquote',
  'hr',
  'br',
  'strong',
  'em',
  'b',
  'i',
  'u',
  'small',
  'code',
  'pre',
  'time',
  'details',
  'summary',
  'fieldset',
  'legend',
  // Inline SVG visual assets (no <script>, <foreignObject>, <use> or <image>).
  'svg',
  'g',
  'path',
  'circle',
  'rect',
  'line',
  'polyline',
  'polygon',
  'ellipse',
  'defs',
  'lineargradient',
  'radialgradient',
  'stop',
  'clippath',
  'text',
  'tspan',
])

/** Attributes rejected everywhere regardless of tag. */
const FORBIDDEN_ATTRIBUTES: ReadonlySet<string> = new Set([
  'srcdoc',
  'formaction',
  'ping',
  'target',
  'download',
  'http-equiv',
  'integrity',
  'crossorigin',
  'poster',
  'srcset',
  'manifest',
  'nonce',
])

/** Attributes accepted on any allowed element (in addition to data-* and aria-*). */
const GLOBAL_ATTRIBUTES: ReadonlySet<string> = new Set([
  'class',
  'id',
  'style',
  'title',
  'role',
  'lang',
  'dir',
  'hidden',
  'tabindex',
  'inputmode',
  'enterkeyhint',
  'autocapitalize',
  'autocorrect',
  'spellcheck',
  'translate',
  'width',
  'height',
  'align',
  'colspan',
  'rowspan',
  'scope',
  'fill',
  'stroke',
  'stroke-width',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-dasharray',
  'opacity',
  'stroke-opacity',
  'fill-opacity',
  'transform',
  'viewbox',
  'preserveaspectratio',
  'd',
  'cx',
  'cy',
  'r',
  'rx',
  'ry',
  'x',
  'y',
  'x1',
  'x2',
  'y1',
  'y2',
  'points',
  'xmlns',
])

const TAG_ATTRIBUTES: Readonly<Record<string, ReadonlySet<string>>> = {
  a: new Set(['href']),
  img: new Set(['src', 'alt', 'loading', 'decoding']),
  input: new Set([
    'type',
    'name',
    'value',
    'placeholder',
    'disabled',
    'checked',
    'readonly',
    'required',
    'min',
    'max',
    'step',
    'autocomplete',
    'minlength',
    'maxlength',
    'accept',
    'multiple',
    'pattern',
    'size',
  ]),
  button: new Set(['type', 'name', 'value', 'disabled']),
  form: new Set(['name']),
  label: new Set(['for']),
  textarea: new Set(['name', 'rows', 'cols', 'placeholder', 'disabled', 'readonly', 'maxlength']),
  select: new Set(['name', 'disabled', 'multiple', 'required']),
  option: new Set(['value', 'selected', 'disabled']),
  optgroup: new Set(['label', 'disabled']),
  meta: new Set(['charset', 'name', 'content']),
  time: new Set(['datetime']),
  details: new Set(['open']),
  style: new Set(['media']),
  svg: new Set(['xmlns']),
  stop: new Set(['offset', 'stop-color', 'stop-opacity']),
  lineargradient: new Set(['gradientunits', 'x1', 'x2', 'y1', 'y2']),
}

const SAFE_DATA_IMAGE = /^data:image\/(?:png|jpeg|gif|webp);base64,[a-z0-9+\/=\s]+$/i
const SAFE_META_NAMES = /^(?:viewport|specenter-height-(?:desktop|tablet|mobile))$/

const MAX_ELEMENTS = 2_500
const MAX_DEPTH = 40
const MAX_TEXT_LENGTH = 60_000
const MAX_CSS_LENGTH = 80_000
const MAX_ATTRIBUTES_PER_ELEMENT = 64
const MAX_ATTRIBUTE_VALUE_LENGTH = 2_000

function isAllowedAttribute(tag: string, name: string): boolean {
  if (FORBIDDEN_ATTRIBUTES.has(name)) return false
  if (name.startsWith('on')) return false
  if (name.startsWith('data-') || name.startsWith('aria-')) return true
  if (GLOBAL_ATTRIBUTES.has(name)) return true
  return TAG_ATTRIBUTES[tag]?.has(name) ?? false
}

function unsafeCssReason(css: string): string | null {
  const lower = css.toLowerCase()
  if (lower.includes('@import')) return 'CSS imports are not allowed.'
  if (lower.includes('expression(')) return 'CSS expression() is not allowed.'
  if (lower.includes('javascript:')) return 'Executable CSS URLs are not allowed.'
  if (lower.includes('vbscript:')) return 'Executable CSS URLs are not allowed.'
  if (lower.includes('behavior:')) return 'CSS behavior is not allowed.'
  if (lower.includes('-moz-binding')) return 'CSS bindings are not allowed.'
  if (lower.includes('@font-face')) return 'External font faces are not allowed.'
  if (lower.includes('image-set(') || lower.includes('cross-fade(')) {
    return 'Unsupported CSS image functions are not allowed.'
  }
  const urlPattern = /url\(\s*(['"]?)(.*?)\1\s*\)/gi
  let match: RegExpExecArray | null
  while ((match = urlPattern.exec(css)) !== null) {
    const value = (match[2] ?? '').trim()
    if (!SAFE_DATA_IMAGE.test(value)) return 'External CSS resources are not allowed.'
  }
  return null
}

function attributeIssue(
  tag: string,
  attribute: DesignHtmlStructureElement['attributes'][number],
): string | null {
  const { lowerName, value } = attribute
  if (!lowerName.trim()) return 'An attribute has an empty name.'
  if (!isAllowedAttribute(tag, lowerName)) {
    return `Attribute "${lowerName}" is not allowed on <${tag}>.`
  }
  if (value.length > MAX_ATTRIBUTE_VALUE_LENGTH) {
    return `Attribute "${lowerName}" is too long.`
  }
  if (lowerName === 'href') {
    if (value.length > 0 && !value.startsWith('#')) {
      return 'Links may only reference fragments inside the preview.'
    }
  }
  if (lowerName === 'src') {
    if (!SAFE_DATA_IMAGE.test(value)) {
      return 'Images may only use bounded inline data URLs.'
    }
  }
  if (lowerName === 'type' && tag === 'button') {
    if (value && value.toLowerCase() !== 'button') return 'Submit buttons are not allowed.'
  }
  if (lowerName === 'type' && tag === 'input') {
    const allowed = new Set([
      'text',
      'email',
      'password',
      'number',
      'tel',
      'search',
      'checkbox',
      'radio',
      'date',
      'time',
      'url',
      'range',
      'color',
    ])
    if (value && !allowed.has(value.toLowerCase())) {
      return 'This input type is not allowed in a preview.'
    }
  }
  if (lowerName === 'name' && tag === 'meta') {
    if (value && !SAFE_META_NAMES.test(value)) return 'This meta name is not allowed.'
  }
  if (lowerName === 'xmlns' && tag === 'svg') {
    if (value !== 'http://www.w3.org/2000/svg') return 'Invalid SVG namespace.'
  }
  if (lowerName === 'style') {
    const reason = unsafeCssReason(value)
    if (reason) return reason
  }
  return null
}

function structureIssues(structure: DesignHtmlStructure): string[] {
  const issues: string[] = []
  if (structure.elements.length > MAX_ELEMENTS) issues.push('The document has too many elements.')
  if (structure.maxDepth > MAX_DEPTH) issues.push('The document is nested too deeply.')
  if (structure.textLength > MAX_TEXT_LENGTH) issues.push('The document text is too long.')
  const cssLength =
    structure.styleBlocks.reduce((sum, block) => sum + block.length, 0) +
    structure.elements.reduce(
      (sum, element) =>
        sum +
        element.attributes
          .filter((attribute) => attribute.lowerName === 'style')
          .reduce((attrSum, attribute) => attrSum + attribute.value.length, 0),
      0,
    )
  if (cssLength > MAX_CSS_LENGTH) issues.push('The document CSS is too large.')
  const tags = new Set<string>()
  let bodyElement: DesignHtmlStructureElement | null = null
  for (const element of structure.elements) {
    tags.add(element.tag)
    if (element.tag === 'body') bodyElement = element
    if (!ALLOWED_TAGS.has(element.tag)) {
      issues.push(`Element <${element.tag}> is not allowed.`)
      continue
    }
    if (element.attributes.length > MAX_ATTRIBUTES_PER_ELEMENT) {
      issues.push(`Element <${element.tag}> has too many attributes.`)
    }
    for (const attribute of element.attributes) {
      const issue = attributeIssue(element.tag, attribute)
      if (issue) issues.push(issue)
      if (issues.length >= 12) return [...new Set(issues)]
    }
  }
  if (!tags.has('html') || !bodyElement) issues.push('The document must contain html and body.')
  for (const block of structure.styleBlocks) {
    const reason = unsafeCssReason(block)
    if (reason) issues.push(reason)
  }
  // Empty or visually meaningless documents are rejected instead of accepted
  // after sanitization.
  const hasInteractiveOrVisual = structure.elements.some((element) =>
    ['img', 'svg', 'input', 'button', 'select', 'textarea', 'table', 'video'].includes(element.tag),
  )
  const meaningful = structure.meaningfulTextLength >= 40 || hasInteractiveOrVisual
  if (!meaningful) issues.push('The document has no meaningful visible content.')
  return [...new Set(issues)]
}

function byteLength(value: string): number {
  return new TextEncoder().encode(value).length
}

/** Validates one canonical screen HTML document. */
export function validateDesignScreenHtml(html: string): DesignHtmlValidationResult {
  if (byteLength(html) > DESIGN_MAX_HTML_BYTES_PER_SCREEN) {
    return { ok: false, error: 'The screen HTML is too large.' }
  }
  const structural = validateDesignHtml(html)
  if (!structural.ok) return { ok: false, error: structural.error }
  const inspected = inspectDesignHtmlStructure(html)
  if (!inspected.ok) return { ok: false, error: inspected.error }
  const issues = structureIssues(inspected.structure)
  if (issues.length > 0) {
    return { ok: false, error: issues[0]!, issues: issues.slice(0, 12) }
  }
  return { ok: true, html }
}

/** Validates a complete generated/edited artifact's screens and total size. */
export function validateDesignScreenSet(
  screens: readonly { id: string; html?: string }[],
): { ok: true } | { ok: false; error: string } {
  if (screens.length === 0) return { ok: false, error: 'A design requires at least one screen.' }
  if (screens.length > DESIGN_MAX_SCREENS) {
    return { ok: false, error: 'The design has too many screens.' }
  }
  const seen = new Set<string>()
  let totalBytes = 0
  for (const screen of screens) {
    if (seen.has(screen.id)) return { ok: false, error: 'Duplicate screen identity.' }
    seen.add(screen.id)
    const html = screen.html ?? ''
    totalBytes += byteLength(html)
    const result = validateDesignScreenHtml(html)
    if (!result.ok) return { ok: false, error: `${screen.id}: ${result.error}` }
  }
  if (totalBytes > DESIGN_MAX_TOTAL_HTML_BYTES) {
    return { ok: false, error: 'The design artifact is too large.' }
  }
  return { ok: true }
}
