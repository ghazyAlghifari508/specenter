import { z } from 'zod'
import type { DesignScreen } from '@/schemas/design'

/**
 * Canonical screen-to-screen navigation for generated prototypes (R38.43).
 * Destinations are stable Design screen IDs, never feature titles, array
 * indexes, or Specenter routes.
 */
export interface PrototypeNavigationItem {
  label: string
  targetScreenId: string
}

export interface PrototypePreviewSession {
  sessionId: string
  initialScreenId: string
  activeScreenId: string
}

export const PROTOTYPE_NAVIGATION_MESSAGE_TYPE = 'specenter:prototype:navigate'

const PrototypeNavigationMessageSchema = z
  .object({
    type: z.literal(PROTOTYPE_NAVIGATION_MESSAGE_TYPE),
    sessionId: z.string().min(1),
    documentId: z.string().min(1),
    targetScreenId: z.string().min(1),
  })
  .strict()

export type PrototypeNavigationMessage = z.infer<typeof PrototypeNavigationMessageSchema>

export function normalizeScreenLabel(value: string): string {
  return value.replace(/\s+/g, ' ').trim().toLowerCase()
}

/** One navigation item per canonical screen, in artifact order. */
export function buildScreenNavigation(
  screens: readonly Pick<DesignScreen, 'id' | 'name'>[],
): PrototypeNavigationItem[] {
  const seen = new Set<string>()
  const items: PrototypeNavigationItem[] = []
  for (const screen of screens) {
    const label = screen.name.trim()
    if (!label || seen.has(screen.id)) continue
    seen.add(screen.id)
    items.push({ label, targetScreenId: screen.id })
  }
  return items
}

/**
 * Legacy documents have no destination metadata. Resolve only an
 * unambiguous, complete screen-name match; never a fuzzy or partial title.
 */
export function resolveLegacyScreenTarget(
  screens: readonly Pick<DesignScreen, 'id' | 'name' | 'featureIds'>[],
  label: string,
  featureTitles?: ReadonlyMap<string, string>,
): string | null {
  const normalized = normalizeScreenLabel(label)
  if (!normalized) return null
  const matches = new Set<string>()
  for (const screen of screens) {
    if (normalizeScreenLabel(screen.name) === normalized) matches.add(screen.id)
    for (const featureId of screen.featureIds) {
      const title = featureTitles?.get(featureId)
      if (title && normalizeScreenLabel(title) === normalized) matches.add(screen.id)
    }
  }
  return matches.size === 1 ? [...matches][0]! : null
}

export function validatePrototypeNavigationMessage(input: {
  data: unknown
  sessionId: string
  activeScreenId: string
  allowedScreenIds: ReadonlySet<string>
}): string | null {
  const parsed = PrototypeNavigationMessageSchema.safeParse(input.data)
  if (!parsed.success) return null
  if (parsed.data.sessionId !== input.sessionId) return null
  if (parsed.data.documentId !== input.activeScreenId) return null
  if (!input.allowedScreenIds.has(parsed.data.targetScreenId)) return null
  return parsed.data.targetScreenId
}

function randomHex(bytes: number): string {
  const values = new Uint8Array(bytes)
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(values)
  } else {
    for (let index = 0; index < values.length; index += 1) {
      values[index] = Math.floor(Math.random() * 256)
    }
  }
  return Array.from(values, (value) => value.toString(16).padStart(2, '0')).join('')
}

export function createPrototypeSessionId(): string {
  return `prototype-${randomHex(16)}`
}

function safeScriptJson(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c')
}

function bridgeScript(sessionId: string, documentId: string): string {
  const config = safeScriptJson({ sessionId, documentId })
  return `(function(){var c=${config};function send(target){try{parent.postMessage({type:'${PROTOTYPE_NAVIGATION_MESSAGE_TYPE}',sessionId:c.sessionId,documentId:c.documentId,targetScreenId:target},'*')}catch(e){}}function activate(event){var node=event.target;var element=node&&node.closest?node.closest('[data-prototype-target],[data-prototype-fragment]'):null;if(!element)return;var target=element.getAttribute('data-prototype-target');var fragment=element.getAttribute('data-prototype-fragment');if(!target&&!fragment)return;event.preventDefault();event.stopPropagation();if(target){send(target);return}var anchor=document.getElementById(fragment)||document.getElementsByName(fragment)[0];if(anchor&&anchor.scrollIntoView)anchor.scrollIntoView({block:'start'})}document.addEventListener('click',activate,true);document.addEventListener('auxclick',activate,true);document.addEventListener('submit',function(event){event.preventDefault();event.stopPropagation()},true)})();`
}

function createNonce(): string {
  return randomHex(16)
}

const LOCAL_FRAGMENT = /^#[^\s]+$/
const DATA_RESOURCE = /^(?:data:|blob:)/i

/**
 * Prepares a temporary, Preview-only copy of a canonical screen document.
 *
 * - Removes arbitrary scripts, event handlers, frames/objects, base/link
 *   tags, meta refreshes, and external resource URLs.
 * - Resolves unambiguous legacy navigation labels to real screen IDs.
 * - Neutralises every other anchor/form/navigation entry point.
 * - Injects a restrictive CSP and one trusted inline bridge script that
 *   only reports `data-prototype-target` clicks with a validated message.
 *
 * The canonical HTML passed in is never mutated; Code View and export keep
 * using it verbatim.
 */
export function preparePrototypePreviewHtml(input: {
  html: string
  screens: readonly Pick<DesignScreen, 'id' | 'name' | 'featureIds'>[]
  sessionId: string
  activeScreenId: string
  featureTitles?: ReadonlyMap<string, string>
}): string {
  const trimmed = input.html.trim()
  if (!trimmed) return ''
  if (typeof DOMParser === 'undefined') {
    return '<!DOCTYPE html><html><head></head><body></body></html>'
  }

  const document = new DOMParser().parseFromString(trimmed, 'text/html')
  const screenIds = new Set(input.screens.map((screen) => screen.id))

  for (const element of Array.from(
    document.querySelectorAll('script, link, base, iframe, object, embed, frame, frameset'),
  )) {
    element.remove()
  }
  for (const meta of Array.from(document.querySelectorAll('meta'))) {
    const httpEquiv = meta.getAttribute('http-equiv')?.toLowerCase()
    if (httpEquiv === 'content-security-policy' || httpEquiv === 'refresh') meta.remove()
  }

  for (const element of Array.from(document.querySelectorAll('*'))) {
    for (const attribute of Array.from(element.attributes)) {
      const name = attribute.name.toLowerCase()
      if (
        name.startsWith('on') ||
        name === 'srcdoc' ||
        name === 'formaction' ||
        name === 'target' ||
        name === 'ping'
      ) {
        element.removeAttribute(attribute.name)
      }
    }
  }

  for (const form of Array.from(document.querySelectorAll('form'))) {
    form.removeAttribute('action')
    form.removeAttribute('target')
  }

  for (const anchor of Array.from(document.querySelectorAll('a, area'))) {
    const rawTarget = anchor.getAttribute('data-prototype-target')?.trim() ?? ''
    const target = screenIds.has(rawTarget)
      ? rawTarget
      : resolveLegacyScreenTarget(input.screens, anchor.textContent ?? '', input.featureTitles)
    const href = anchor.getAttribute('href')?.trim() ?? ''
    const localFragment = LOCAL_FRAGMENT.test(href)
    if (target) {
      anchor.setAttribute('data-prototype-target', target)
      anchor.setAttribute('href', '#')
      continue
    }
    anchor.removeAttribute('data-prototype-target')
    if (localFragment) {
      anchor.setAttribute('href', '#')
      anchor.setAttribute('data-prototype-fragment', href.slice(1))
      continue
    }
    anchor.removeAttribute('href')
    anchor.setAttribute('data-prototype-disabled', 'true')
  }

  for (const element of Array.from(document.querySelectorAll('[data-prototype-target]'))) {
    if (element.tagName === 'A' || element.tagName === 'AREA') continue
    const target = element.getAttribute('data-prototype-target')?.trim() ?? ''
    if (!screenIds.has(target)) {
      element.removeAttribute('data-prototype-target')
      element.setAttribute('data-prototype-disabled', 'true')
    }
  }

  for (const element of Array.from(document.querySelectorAll('img, source, video, audio, track'))) {
    const src = element.getAttribute('src')?.trim() ?? ''
    if (src && !DATA_RESOURCE.test(src)) element.removeAttribute('src')
    element.removeAttribute('srcset')
    element.removeAttribute('poster')
  }

  const head = document.head
  const body = document.body ?? document.createElement('body')
  if (!document.body) document.documentElement.append(body)

  const nonce = createNonce()
  const csp = document.createElement('meta')
  csp.setAttribute('http-equiv', 'Content-Security-Policy')
  csp.setAttribute(
    'content',
    `default-src 'none'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; script-src 'nonce-${nonce}'; connect-src 'none'; form-action 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'`,
  )
  head.prepend(csp)

  const script = document.createElement('script')
  script.setAttribute('nonce', nonce)
  script.textContent = bridgeScript(input.sessionId, input.activeScreenId)
  body.append(script)

  return `<!DOCTYPE html>\n${document.documentElement.outerHTML}`
}
