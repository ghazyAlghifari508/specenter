import { z } from 'zod'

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
  /** Wireframe page names/sections this screen follows, when applicable. */
  wireframePageRefs: z.array(z.string().trim().min(1).max(200)).max(20).default([]),
  device: z.enum(['desktop', 'tablet', 'mobile']).default('desktop'),
  /** Important interactions represented by the screen. */
  interactions: z.array(z.string().trim().min(1).max(200)).max(20).default([]),
})
export type DesignScreenManifestItem = z.infer<typeof DesignScreenManifestItemSchema>

export const DesignScreenManifestSchema = z.object({
  screens: z.array(DesignScreenManifestItemSchema).min(1).max(DESIGN_MANIFEST_MAX_SCREENS),
  /** Cross-screen visual notes the screen prompts must respect. */
  sharedVisualDirection: z.string().trim().max(1_500).optional(),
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
  const normalizedScreens = screens.map((screen) => {
    if (typeof screen !== 'object' || screen === null || Array.isArray(screen)) return screen
    const item: Record<string, unknown> = { ...screen }
    for (const key of [
      'featureIds',
      'acceptanceCriterionIds',
      'wireframePageRefs',
      'interactions',
    ]) {
      const value = item[key]
      if (typeof value === 'string') {
        item[key] = value
          .split(/[,;\n]+/)
          .map((part) => part.trim())
          .filter(Boolean)
      }
    }
    if (typeof item.device === 'string') {
      const device = item.device.trim().toLowerCase()
      item.device = device === 'tablet' || device === 'mobile' ? device : 'desktop'
    }
    return item
  })
  return { ...candidate, screens: normalizedScreens }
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
