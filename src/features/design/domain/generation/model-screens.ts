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
  let value = raw
  if (Array.isArray(value)) {
    if (value.length !== 1) return null
    value = value[0]
  }
  if (typeof value === 'string') {
    return value.trim().length > 0 ? value : null
  }
  if (typeof value === 'object' && value !== null && 'html' in value) {
    const html = value.html
    return typeof html === 'string' && html.trim().length > 0 ? html : null
  }
  return null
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
