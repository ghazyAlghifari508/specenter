import { z } from 'zod'

const SitemapSlugSchema = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .regex(
    /^\/$|^\/[a-z0-9][a-z0-9-]*(?:\/(?:[a-z0-9][a-z0-9-]*|:[a-z][a-z0-9-]*))*$/,
    'Use a lowercase path such as /tickets or /tickets/:id',
  )

export const SitemapSectionSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  linkedFeatureIds: z.array(z.string().min(1)),
  order: z.number().int().min(0),
})
export type SitemapSection = z.infer<typeof SitemapSectionSchema>

export const SitemapPageSchema = z.object({
  id: z.string().min(1),
  parentPageId: z.string().nullable(),
  name: z.string().min(1),
  slug: SitemapSlugSchema,
  title: z.string(),
  description: z.string(),
  sections: z.array(SitemapSectionSchema),
  linkedFeatureIds: z.array(z.string().min(1)),
  order: z.number().int().min(0),
})
export type SitemapPage = z.infer<typeof SitemapPageSchema>

export const SitemapNodePositionSchema = z.object({
  x: z.number(),
  y: z.number(),
})
export type SitemapNodePosition = z.infer<typeof SitemapNodePositionSchema>

export const SitemapViewportStateSchema = z.object({
  x: z.number(),
  y: z.number(),
  zoom: z.number(),
  /** Canvas size when the camera was saved, used for device compatibility. */
  canvasWidth: z.number().positive().optional(),
  canvasHeight: z.number().positive().optional(),
})
export type SitemapViewportState = z.infer<typeof SitemapViewportStateSchema>

/**
 * Separate UI-structure artifact (R3). Pages and sections intentionally do NOT
 * reuse `FeatureHierarchyNode`: the Map owns capabilities, the Sitemap owns
 * what pages/screens exist. Links to Scope features are explicit references.
 */
export const SitemapApplicabilitySchema = z.enum(['applicable', 'not-applicable'])
export type SitemapApplicability = z.infer<typeof SitemapApplicabilitySchema>

export const ProjectSitemapStateSchema = z.object({
  projectId: z.string().min(1),
  revision: z.string().min(1),
  /** Scope hierarchy revision this sitemap was derived from. */
  sourceHierarchyRevision: z.string().min(1),
  applicability: SitemapApplicabilitySchema.default('applicable'),
  notApplicableReason: z.string().default(''),
  pages: z.array(SitemapPageSchema),
  positions: z.record(z.string(), SitemapNodePositionSchema),
  /** Layout-only flags/camera state; never part of a content revision. */
  hasInitialLayout: z.boolean().default(false),
  viewport: SitemapViewportStateSchema.nullable().optional(),
  /** Tracks deterministic generator contract version for safe legacy migration. */
  generatorVersion: z.number().int().min(1).optional(),
  updatedAt: z.string(),
})
export type ProjectSitemapState = z.infer<typeof ProjectSitemapStateSchema>

export function normalizeSitemapSlug(raw: string): string {
  const segments = raw
    .trim()
    .toLowerCase()
    .split('/')
    .map((segment) => segment.trim())
    .filter((segment) => segment.length > 0)
    .map((segment) =>
      segment.startsWith(':')
        ? `:${segment
            .slice(1)
            .replace(/[^a-z0-9-]+/g, '-')
            .replace(/^-+|-+$/g, '')}`
        : segment.replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, ''),
    )
    .filter((segment) => segment.length > 0 && segment !== ':')
  return segments.length === 0 ? '/' : `/${segments.join('/')}`
}

/**
 * Stable, deterministic page identity derived from the page name. Renaming a
 * page never changes its id: identity is minted once at creation time.
 */
export function createSitemapId(
  prefix: 'page' | 'section',
  seed: string,
  existingIds: readonly string[],
): string {
  const base =
    seed
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 28) || 'item'
  const taken = new Set(existingIds)
  let candidate = `${prefix}_${base}`
  let counter = 2
  while (taken.has(candidate)) {
    candidate = `${prefix}_${base}-${counter}`
    counter += 1
  }
  return candidate
}
