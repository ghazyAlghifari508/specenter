/**
 * Pure HTML tokenizer + minimal source patcher used by direct Design editing,
 * AI proposal application, and validation. It preserves every byte outside the
 * targeted element so an edit to one element never rewrites unrelated markup.
 */

export interface DesignElementTarget {
  elementId?: string | null
  path?: readonly number[]
  tag?: string | null
  signature?: string | null
}

export interface DesignPatchSuccess {
  ok: true
  html: string
  elementId?: string
}

export interface DesignPatchFailure {
  ok: false
  error: string
}

export type DesignPatchResult = DesignPatchSuccess | DesignPatchFailure

interface ParsedAttr {
  name: string
  lowerName: string
  value: string
  attrStart: number
  attrEnd: number
}

interface ParsedTextNode {
  type: 'text'
  start: number
  end: number
  value: string
}

interface ParsedElementNode {
  type: 'element'
  tag: string
  start: number
  openEnd: number
  openTagEndBeforeBracket: number
  closeStart: number | null
  end: number
  attrs: ParsedAttr[]
  children: ParsedChild[]
  parent: ParsedElementNode | null
}

type ParsedChild = ParsedTextNode | ParsedElementNode

interface ParsedDocument {
  root: ParsedElementNode
  html: string
  malformed: boolean
  elements: ParsedElementNode[]
}

const VOID_TAGS: Record<string, true> = {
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

const PROTECTED_TAGS: Record<string, true> = {
  '#document': true,
  html: true,
  head: true,
  body: true,
  script: true,
  style: true,
  meta: true,
  link: true,
  title: true,
  base: true,
}

const RAW_TEXT_TAGS: Record<string, true> = { script: true, style: true }

/**
 * Tags whose end tag is optional in HTML. Browsers close them implicitly, so
 * the structural validator must not classify ordinary model-authored markup
 * (an unclosed <p> or <li>) as malformed.
 */
const OPTIONAL_END_TAGS: Record<string, true> = {
  li: true,
  dt: true,
  dd: true,
  p: true,
  rt: true,
  rp: true,
  optgroup: true,
  option: true,
  thead: true,
  tbody: true,
  tfoot: true,
  tr: true,
  td: true,
  th: true,
}

const BLOCK_TAGS: Record<string, true> = {
  address: true,
  article: true,
  aside: true,
  blockquote: true,
  details: true,
  div: true,
  dl: true,
  fieldset: true,
  figcaption: true,
  figure: true,
  footer: true,
  form: true,
  h1: true,
  h2: true,
  h3: true,
  h4: true,
  h5: true,
  h6: true,
  header: true,
  hr: true,
  main: true,
  menu: true,
  nav: true,
  ol: true,
  p: true,
  pre: true,
  section: true,
  table: true,
  ul: true,
}

/** Whether a newly opened tag implicitly closes the currently open tag. */
function startTagCloses(openTag: string, nextTag: string): boolean {
  switch (openTag) {
    case 'li':
      return nextTag === 'li'
    case 'dt':
    case 'dd':
      return nextTag === 'dt' || nextTag === 'dd'
    case 'p':
      return BLOCK_TAGS[nextTag] === true
    case 'option':
      return nextTag === 'option' || nextTag === 'optgroup'
    case 'optgroup':
      return nextTag === 'optgroup'
    case 'thead':
      return nextTag === 'tbody' || nextTag === 'tfoot'
    case 'tbody':
      return nextTag === 'tbody' || nextTag === 'tfoot'
    case 'tr':
      return nextTag === 'tr'
    case 'td':
    case 'th':
      return nextTag === 'td' || nextTag === 'th' || nextTag === 'tr'
    default:
      return false
  }
}

function createSyntheticRoot(start: number, end: number): ParsedElementNode {
  return {
    type: 'element',
    tag: '#document',
    start,
    openEnd: start,
    openTagEndBeforeBracket: start,
    closeStart: null,
    end,
    attrs: [],
    children: [],
    parent: null,
  }
}

function parseAttributes(
  html: string,
  from: number,
  contentEnd: number,
): { attrs: ParsedAttr[]; malformed: boolean } {
  const attrs: ParsedAttr[] = []
  let pos = from
  let malformed = false
  while (pos < contentEnd) {
    while (pos < contentEnd && /\s/.test(html[pos]!)) pos += 1
    if (pos >= contentEnd) break
    if (html[pos] === '/') {
      pos += 1
      continue
    }
    const attrStart = pos
    while (pos < contentEnd && !/[\s=/>]/.test(html[pos]!)) pos += 1
    if (pos === attrStart) {
      malformed = true
      pos += 1
      continue
    }
    const name = html.slice(attrStart, pos)
    const lowerName = name.toLowerCase()
    while (pos < contentEnd && /\s/.test(html[pos]!)) pos += 1
    let value = ''
    let attrEnd = pos
    if (html[pos] === '=') {
      pos += 1
      while (pos < contentEnd && /\s/.test(html[pos]!)) pos += 1
      const quote = html[pos]
      if (quote === '"' || quote === "'") {
        pos += 1
        const valueStart = pos
        while (pos < contentEnd && html[pos] !== quote) pos += 1
        if (pos >= contentEnd) {
          malformed = true
          value = html.slice(valueStart, contentEnd)
          attrEnd = contentEnd
        } else {
          value = html.slice(valueStart, pos)
          pos += 1
          attrEnd = pos
        }
      } else {
        const valueStart = pos
        while (pos < contentEnd && !/[\s>]/.test(html[pos]!)) pos += 1
        value = html.slice(valueStart, pos)
        attrEnd = pos
      }
    }
    attrs.push({ name, lowerName, value, attrStart, attrEnd })
  }
  return { attrs, malformed }
}

function parseDocument(html: string): ParsedDocument {
  const root = createSyntheticRoot(0, html.length)
  const stack: ParsedElementNode[] = [root]
  const elements: ParsedElementNode[] = []
  let malformed = false
  let index = 0

  while (index < html.length) {
    const parent = stack[stack.length - 1]!
    if (html.startsWith('<!--', index)) {
      const close = html.indexOf('-->', index + 4)
      if (close === -1) {
        malformed = true
        index = html.length
      } else {
        index = close + 3
      }
      continue
    }
    if (html.startsWith('<!', index)) {
      const close = html.indexOf('>', index + 2)
      if (close === -1) {
        malformed = true
        index = html.length
      } else {
        index = close + 1
      }
      continue
    }
    if (html.startsWith('</', index)) {
      const close = html.indexOf('>', index + 2)
      if (close === -1) {
        malformed = true
        break
      }
      const tag = html
        .slice(index + 2, close)
        .trim()
        .split(/\s+/)[0]!
        .toLowerCase()
      let matchIndex = -1
      for (let cursor = stack.length - 1; cursor > 0; cursor -= 1) {
        if (stack[cursor]!.tag === tag) {
          matchIndex = cursor
          break
        }
      }
      if (matchIndex === -1) {
        // Browsers ignore a stray end tag; it cannot smuggle active content.
        index = close + 1
        continue
      }
      for (let cursor = stack.length - 1; cursor > matchIndex; cursor -= 1) {
        const unclosed = stack.pop()!
        unclosed.closeStart = index
        unclosed.end = close + 1
      }
      const closed = stack.pop()!
      closed.closeStart = index
      closed.end = close + 1
      index = close + 1
      continue
    }
    if (html[index] === '<' && /[A-Za-z]/.test(html[index + 1] ?? '')) {
      let cursor = index + 1
      while (cursor < html.length && /[A-Za-z0-9:-]/.test(html[cursor]!)) cursor += 1
      const tag = html.slice(index + 1, cursor).toLowerCase()
      // Browser-style implicit closing for optional end tags.
      while (stack.length > 1 && startTagCloses(stack[stack.length - 1]!.tag, tag)) {
        const implicitlyClosed = stack.pop()!
        implicitlyClosed.closeStart = index
        implicitlyClosed.end = index
      }
      let closeBracket = cursor
      let quote: string | null = null
      while (closeBracket < html.length) {
        const char = html[closeBracket]!
        if (quote) {
          if (char === quote) quote = null
        } else if (char === '"' || char === "'") {
          quote = char
        } else if (char === '>') {
          break
        }
        closeBracket += 1
      }
      if (closeBracket >= html.length) {
        malformed = true
        break
      }
      const headBeforeBracket = html.slice(cursor, closeBracket)
      const selfClosing = /\/\s*$/.test(headBeforeBracket)
      const slashOffset = selfClosing ? headBeforeBracket.lastIndexOf('/') : -1
      const openTagEndBeforeBracket = selfClosing ? cursor + slashOffset : closeBracket
      const attrsEnd = selfClosing ? cursor + slashOffset : closeBracket
      const { attrs, malformed: attrsMalformed } = parseAttributes(html, cursor, attrsEnd)
      if (attrsMalformed) malformed = true
      const node: ParsedElementNode = {
        type: 'element',
        tag,
        start: index,
        openEnd: closeBracket + 1,
        openTagEndBeforeBracket,
        closeStart: null,
        end: closeBracket + 1,
        attrs,
        children: [],
        parent,
      }
      parent.children.push(node)
      elements.push(node)
      index = closeBracket + 1
      if (selfClosing || VOID_TAGS[tag]) {
        node.end = index
        continue
      }
      if (RAW_TEXT_TAGS[tag]) {
        const closePattern = new RegExp(`</${tag}\\s*>`, 'i')
        const remainder = html.slice(index)
        const match = closePattern.exec(remainder)
        if (!match || match.index === undefined) {
          malformed = true
          node.closeStart = html.length
          node.end = html.length
          break
        }
        const rawEnd = index + match.index
        if (rawEnd > index) {
          node.children.push({
            type: 'text',
            start: index,
            end: rawEnd,
            value: html.slice(index, rawEnd),
          })
        }
        const closeStart = rawEnd
        const closeEnd = closeStart + match[0].length
        node.closeStart = closeStart
        node.end = closeEnd
        index = closeEnd
        continue
      }
      stack.push(node)
      continue
    }
    const nextTag = html.indexOf('<', index)
    const textEnd = nextTag === -1 ? html.length : nextTag
    if (textEnd > index) {
      parent.children.push({
        type: 'text',
        start: index,
        end: textEnd,
        value: html.slice(index, textEnd),
      })
    }
    index = textEnd === index ? index + 1 : textEnd
  }

  if (stack.length > 1) {
    // Browsers auto-close unclosed elements at EOF. Keep closeStart null so
    // editing cannot assume an explicit boundary, but do not reject the markup:
    // the security checks operate on the parsed element/attribute set.
    for (const unclosed of stack.slice(1)) {
      unclosed.closeStart = OPTIONAL_END_TAGS[unclosed.tag] ? html.length : null
      unclosed.end = html.length
    }
  }

  return { root, html, malformed, elements }
}

function decodeHtmlEntities(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => {
      const code = Number.parseInt(hex, 16)
      return Number.isFinite(code) ? String.fromCodePoint(code) : ''
    })
    .replace(/&#(\d+);/g, (_, dec: string) => {
      const code = Number.parseInt(dec, 10)
      return Number.isFinite(code) ? String.fromCodePoint(code) : ''
    })
    .replace(/&nbsp;/gi, ' ')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&amp;/gi, '&')
}

function escapeHtmlText(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function escapeAttribute(value: string): string {
  return escapeHtmlText(value)
}

function elementTextContent(node: ParsedElementNode): string {
  let text = ''
  for (const child of node.children) {
    if (child.type === 'text') text += decodeHtmlEntities(child.value)
    else if (child.tag !== 'script' && child.tag !== 'style') text += elementTextContent(child)
  }
  return text
}

function attrValue(node: ParsedElementNode, lowerName: string): string | null {
  return node.attrs.find((attr) => attr.lowerName === lowerName)?.value ?? null
}

export function normalizeElementText(value: string): string {
  return value.replace(/\s+/g, ' ').trim().slice(0, 200)
}

export function computeElementSignature(
  tag: string,
  textContent: string,
  accessibleLabel = '',
): string {
  return `${tag.toLowerCase()}|${normalizeElementText(textContent)}|${normalizeElementText(accessibleLabel)}`
}

function nodeAccessibleHint(node: ParsedElementNode): string {
  return attrValue(node, 'aria-label') ?? attrValue(node, 'alt') ?? attrValue(node, 'title') ?? ''
}

function elementChildren(node: ParsedElementNode): ParsedElementNode[] {
  return node.children.filter((child): child is ParsedElementNode => child.type === 'element')
}

function findByPath(root: ParsedElementNode, path: readonly number[]): ParsedElementNode | null {
  if (path.length === 0) return null
  let cursor: ParsedElementNode = root
  for (const index of path) {
    const children = elementChildren(cursor)
    const next = children[index]
    if (!next) return null
    cursor = next
  }
  return cursor
}

function findById(parsed: ParsedDocument, elementId: string): ParsedElementNode | null {
  const matches = parsed.elements.filter((node) => attrValue(node, 'data-design-id') === elementId)
  return matches.length === 1 ? matches[0]! : null
}

function locateTarget(
  parsed: ParsedDocument,
  target: DesignElementTarget,
): { node: ParsedElementNode } | DesignPatchFailure {
  if (parsed.malformed) {
    return { ok: false, error: "This screen's HTML is not structured safely enough to edit." }
  }
  if (target.elementId) {
    const node = findById(parsed, target.elementId)
    if (!node) {
      return { ok: false, error: 'The selected element no longer exists in this screen.' }
    }
    if (target.tag && node.tag !== target.tag.toLowerCase()) {
      return { ok: false, error: 'The selected element changed and cannot be edited safely.' }
    }
    if (target.signature) {
      const actual = computeElementSignature(
        node.tag,
        elementTextContent(node),
        nodeAccessibleHint(node),
      )
      if (actual !== target.signature) {
        return { ok: false, error: 'The selected element changed and cannot be edited safely.' }
      }
    }
    return { node }
  }
  if (!target.path || target.path.length === 0 || !target.tag || !target.signature) {
    return { ok: false, error: 'The selected element identity is incomplete.' }
  }
  const node = findByPath(parsed.root, target.path)
  if (!node) {
    return { ok: false, error: 'The selected element no longer exists in this screen.' }
  }
  if (node.tag !== target.tag.toLowerCase()) {
    return { ok: false, error: 'The selected element changed and cannot be edited safely.' }
  }
  const actual = computeElementSignature(
    node.tag,
    elementTextContent(node),
    nodeAccessibleHint(node),
  )
  if (actual !== target.signature) {
    return { ok: false, error: 'The selected element changed and cannot be edited safely.' }
  }
  return { node }
}

export function validateDesignHtml(html: string): { ok: true } | DesignPatchFailure {
  const trimmed = html.trim()
  if (!trimmed) return { ok: false, error: 'HTML content is empty.' }
  const parsed = parseDocument(trimmed)
  if (parsed.malformed) {
    return { ok: false, error: 'The HTML structure is incomplete or malformed.' }
  }
  const hasHtml = parsed.elements.some((node) => node.tag === 'html')
  const hasBody = parsed.elements.some((node) => node.tag === 'body')
  if (!hasHtml || !hasBody) {
    return { ok: false, error: 'The document must contain html and body elements.' }
  }
  return { ok: true }
}

function applyPatches(
  html: string,
  patches: Array<{ start: number; end: number; replacement: string }>,
): string {
  const ordered = [...patches].sort((left, right) => right.start - left.start)
  let result = html
  for (const patch of ordered) {
    result = `${result.slice(0, patch.start)}${patch.replacement}${result.slice(patch.end)}`
  }
  return result
}

function collectMeaningfulTextNodes(node: ParsedElementNode): ParsedTextNode[] {
  const result: ParsedTextNode[] = []
  for (const child of node.children) {
    if (child.type === 'text') {
      if (child.value.trim().length > 0) result.push(child)
    } else if (
      child.tag !== 'script' &&
      child.tag !== 'style' &&
      child.tag !== 'svg' &&
      child.tag !== 'title'
    ) {
      result.push(...collectMeaningfulTextNodes(child))
    }
  }
  return result
}

function canEditTextAsPlainContent(node: ParsedElementNode): boolean {
  if (PROTECTED_TAGS[node.tag] || node.closeStart === null) return false
  if (collectMeaningfulTextNodes(node).length === 0) return false
  return node.children.every(
    (child) => child.type === 'text' || (child.type === 'element' && child.tag === 'br'),
  )
}

export function isTextEditableDesignElement(html: string, target: DesignElementTarget): boolean {
  const parsed = parseDocument(html)
  const located = locateTarget(parsed, target)
  if ('ok' in located) return false
  const node = located.node
  if (PROTECTED_TAGS[node.tag]) return false
  if (canEditTextAsPlainContent(node)) return true
  return collectMeaningfulTextNodes(node).length === 1
}

export function patchDesignElementText(
  html: string,
  target: DesignElementTarget,
  newText: string,
  options?: { assignId?: string },
): DesignPatchResult {
  const parsed = parseDocument(html)
  const located = locateTarget(parsed, target)
  if ('ok' in located) return located
  const node = located.node
  if (PROTECTED_TAGS[node.tag]) {
    return { ok: false, error: 'Document root elements cannot be edited.' }
  }
  if (node.closeStart === null) {
    return { ok: false, error: 'This element cannot contain direct text.' }
  }

  const escapedText = escapeHtmlText(newText).replace(/\r?\n/g, '<br>')
  const patches: Array<{ start: number; end: number; replacement: string }> = []
  if (canEditTextAsPlainContent(node)) {
    patches.push({ start: node.openEnd, end: node.closeStart, replacement: escapedText })
  } else {
    const textNodes = collectMeaningfulTextNodes(node)
    if (textNodes.length !== 1) {
      return {
        ok: false,
        error: 'This element contains mixed content and cannot be edited as plain text safely.',
      }
    }
    const textNode = textNodes[0]!
    const leading = textNode.value.match(/^\s*/)?.[0] ?? ''
    const trailing = textNode.value.match(/\s*$/)?.[0] ?? ''
    patches.push({
      start: textNode.start,
      end: textNode.end,
      replacement: `${leading}${escapedText}${trailing}`,
    })
  }

  let elementId = attrValue(node, 'data-design-id') ?? undefined
  if (!elementId && options?.assignId) {
    elementId = options.assignId
    const insertion = ` data-design-id="${escapeAttribute(elementId)}"`
    patches.push({
      start: node.openTagEndBeforeBracket,
      end: node.openTagEndBeforeBracket,
      replacement: insertion,
    })
  }
  const patched = applyPatches(html, patches)
  const validation = validateDesignHtml(patched)
  if (!validation.ok) return validation
  return { ok: true, html: patched, elementId }
}

export function deleteDesignElement(html: string, target: DesignElementTarget): DesignPatchResult {
  const parsed = parseDocument(html)
  const located = locateTarget(parsed, target)
  if ('ok' in located) return located
  const node = located.node
  if (PROTECTED_TAGS[node.tag]) {
    return { ok: false, error: 'Document root elements cannot be deleted.' }
  }
  if (node.start < 0 || node.end > html.length || node.end <= node.start) {
    return { ok: false, error: 'The selected element cannot be removed safely.' }
  }
  const patched = `${html.slice(0, node.start)}${html.slice(node.end)}`
  const validation = validateDesignHtml(patched)
  if (!validation.ok) return validation
  return { ok: true, html: patched }
}

export interface DesignElementSnapshot {
  tag: string
  text: string
  headingCount: number
  buttonCount: number
  cardCount: number
  imageCount: number
}

export function inspectDesignHtml(html: string): DesignElementSnapshot {
  const parsed = parseDocument(html)
  let headingCount = 0
  let buttonCount = 0
  let cardCount = 0
  let imageCount = 0
  for (const node of parsed.elements) {
    if (/^h[1-6]$/.test(node.tag)) headingCount += 1
    if (node.tag === 'button' || node.tag === 'a') buttonCount += 1
    if ((attrValue(node, 'class') ?? '').split(/\s+/).includes('card')) cardCount += 1
    if (node.tag === 'img' || node.tag === 'svg') imageCount += 1
  }
  return {
    tag: parsed.elements.find((node) => node.tag === 'body')?.tag ?? 'document',
    text: normalizeElementText(elementTextContent(parsed.root)),
    headingCount,
    buttonCount,
    cardCount,
    imageCount,
  }
}

export function findFirstElementWithText(
  html: string,
  predicate: (text: string, tag: string) => boolean,
): ParsedElementNode | null {
  const parsed = parseDocument(html)
  for (const node of parsed.elements) {
    if (PROTECTED_TAGS[node.tag]) continue
    const text = elementTextContent(node)
    if (predicate(text, node.tag)) return node
  }
  return null
}

export function firstHeadingTarget(html: string): DesignElementTarget | null {
  const parsed = parseDocument(html)
  const heading = parsed.elements.find((node) => /^h[1-6]$/.test(node.tag))
  if (!heading) return null
  return targetForNode(heading)
}

export function targetForNode(node: ParsedElementNode): DesignElementTarget | null {
  const id = attrValue(node, 'data-design-id')
  const path = pathForNode(node)
  if (!id && !path) return null
  return {
    elementId: id,
    path: path ?? undefined,
    tag: node.tag,
    signature: computeElementSignature(
      node.tag,
      elementTextContent(node),
      nodeAccessibleHint(node),
    ),
  }
}

function pathForNode(node: ParsedElementNode): number[] | null {
  const path: number[] = []
  let cursor: ParsedElementNode | null = node
  let guard = 0
  while (cursor && cursor.parent && guard < 200) {
    guard += 1
    if (cursor.parent.tag === '#document') {
      const index = elementChildren(cursor.parent).indexOf(cursor)
      if (index < 0) return null
      path.unshift(index)
      return path
    }
    const index = elementChildren(cursor.parent).indexOf(cursor)
    if (index < 0) return null
    path.unshift(index)
    cursor = cursor.parent
  }
  return path.length > 0 ? path : null
}

export function findElementByText(
  html: string,
  text: string,
): { node: ParsedElementNode; target: DesignElementTarget } | null {
  const normalized = normalizeElementText(text).toLowerCase()
  const parsed = parseDocument(html)
  const matches = parsed.elements.filter(
    (node) =>
      !PROTECTED_TAGS[node.tag] &&
      normalizeElementText(elementTextContent(node)).toLowerCase().includes(normalized),
  )
  if (matches.length === 0) return null
  // Pick the deepest matching element so a heading/button is edited rather than
  // its outer container.
  const deepest = matches.reduce((best, current) => {
    const depth = (node: ParsedElementNode) => {
      let count = 0
      let cursor: ParsedElementNode | null = node
      while (cursor?.parent) {
        count += 1
        cursor = cursor.parent
      }
      return count
    }
    return depth(current) > depth(best) ? current : best
  })
  const target = targetForNode(deepest)
  return target ? { node: deepest, target } : null
}

function hashElementIdentity(value: string): string {
  let hash = 2166136261
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0).toString(36)
}

export function deriveDesignElementId(screenId: string, target: DesignElementTarget): string {
  const path = target.path?.join('.') ?? ''
  const identity = `${screenId}|${path}|${target.tag ?? ''}|${target.signature ?? ''}`
  return `de_${hashElementIdentity(identity)}`
}

export type DesignElementDescription =
  | { ok: true; tag: string; text: string; textEditable: boolean }
  | DesignPatchFailure

export function describeDesignElementTarget(
  html: string,
  target: DesignElementTarget,
): DesignElementDescription {
  const parsed = parseDocument(html)
  const located = locateTarget(parsed, target)
  if ('ok' in located) return located
  const node = located.node
  const textEditable =
    !PROTECTED_TAGS[node.tag] &&
    node.closeStart !== null &&
    (canEditTextAsPlainContent(node) || collectMeaningfulTextNodes(node).length === 1)
  return {
    ok: true,
    tag: node.tag,
    text: normalizeElementText(elementTextContent(node)),
    textEditable,
  }
}

export interface DesignHtmlStructureElement {
  tag: string
  attributes: { name: string; lowerName: string; value: string }[]
  depth: number
}

export interface DesignHtmlStructure {
  elements: DesignHtmlStructureElement[]
  /** Total decoded text length across the document. */
  textLength: number
  /** Body text length counting only letters and digits. */
  meaningfulTextLength: number
  /** Raw contents of every <style> element (for CSS validation). */
  styleBlocks: string[]
  maxDepth: number
}

/**
 * Structural inspection for authoritative HTML safety validation. Reuses the
 * tokenizer above so security checks are parser-based rather than regular
 * expressions, and returns only inert structural data.
 */
export function inspectDesignHtmlStructure(
  html: string,
): { ok: true; structure: DesignHtmlStructure } | DesignPatchFailure {
  if (!html.trim()) return { ok: false, error: 'HTML content is empty.' }
  const parsed = parseDocument(html)
  if (parsed.malformed) {
    return { ok: false, error: 'The HTML structure is incomplete or malformed.' }
  }
  const elements: DesignHtmlStructureElement[] = []
  let maxDepth = 0
  for (const node of parsed.elements) {
    let depth = 0
    let cursor: ParsedElementNode | null = node.parent
    while (cursor) {
      depth += 1
      cursor = cursor.parent
    }
    maxDepth = Math.max(maxDepth, depth)
    elements.push({
      tag: node.tag,
      attributes: node.attrs.map((attr) => ({
        name: attr.name,
        lowerName: attr.lowerName,
        value: attr.value,
      })),
      depth,
    })
  }
  let textLength = 0
  let meaningfulTextLength = 0
  const styleBlocks: string[] = []
  const walk = (node: ParsedElementNode, inBody: boolean): void => {
    for (const child of node.children) {
      if (child.type === 'text') {
        if (inBody && node.tag !== 'style' && node.tag !== 'script') {
          const trimmed = child.value.trim()
          if (trimmed.length > 0) {
            textLength += child.value.length
            for (const char of trimmed) {
              if (/[A-Za-z0-9]/.test(char)) meaningfulTextLength += 1
            }
          }
        }
        if (node.tag === 'style') styleBlocks.push(child.value)
      } else {
        if (child.tag === 'style') {
          const raw = html.slice(child.openEnd, child.closeStart ?? child.end)
          if (raw.trim()) styleBlocks.push(raw)
          continue
        }
        walk(child, inBody || child.tag === 'body')
      }
    }
  }
  walk(parsed.root, false)
  return {
    ok: true,
    structure: { elements, textLength, meaningfulTextLength, styleBlocks, maxDepth },
  }
}
