import { z } from 'zod'

export const WIREFRAME_GENERATOR_VERSION = 1

export const WireframeDeviceSchema = z.enum(['desktop', 'tablet', 'mobile'])
export type WireframeDevice = z.infer<typeof WireframeDeviceSchema>

export const WIREFRAME_DEVICE_VIEWPORTS = {
  desktop: { width: 1440, height: 900 },
  tablet: { width: 768, height: 1024 },
  mobile: { width: 390, height: 844 },
} as const satisfies Record<WireframeDevice, { width: number; height: number }>

export const WireframeLayoutTypeSchema = z.enum([
  'overview',
  'dashboard',
  'table-list',
  'detail',
  'form',
  'reporting',
  'catalog-grid',
  'calendar-scheduling',
  'settings',
  'content-article',
  'authentication',
  'generic',
])
export type WireframeLayoutType = z.infer<typeof WireframeLayoutTypeSchema>

export const WireframeSectionPlaceholderSchema = z.object({
  rows: z.number().int().min(1).max(12).optional(),
})
export type WireframeSectionPlaceholder = z.infer<typeof WireframeSectionPlaceholderSchema>

export const WireframeSectionContentSchema = z.object({
  /** Editable wireframe-only placeholder copy; the section title stays canonical Sitemap data. */
  description: z.string().trim().max(320).default(''),
  placeholder: WireframeSectionPlaceholderSchema.default({}),
})
export type WireframeSectionContent = z.infer<typeof WireframeSectionContentSchema>

export const WireframeSectionLayoutSchema = z.object({
  sectionId: z.string().min(1),
  layoutType: WireframeLayoutTypeSchema,
  content: WireframeSectionContentSchema,
  order: z.number().int().min(0),
  manuallyEdited: z.boolean().default(false),
})
export type WireframeSectionLayout = z.infer<typeof WireframeSectionLayoutSchema>

export const WireframeNodePositionSchema = z.object({
  x: z.number(),
  y: z.number(),
})
export type WireframeNodePosition = z.infer<typeof WireframeNodePositionSchema>

export const WireframeViewportStateSchema = z.object({
  x: z.number(),
  y: z.number(),
  zoom: z.number().positive(),
  canvasWidth: z.number().positive().optional(),
  canvasHeight: z.number().positive().optional(),
})
export type WireframeViewportState = z.infer<typeof WireframeViewportStateSchema>

export const WireframePageSchema = z.object({
  pageId: z.string().min(1),
  sourceSitemapRevision: z.string().min(1),
  layout: WireframeLayoutTypeSchema,
  sectionLayouts: z.array(WireframeSectionLayoutSchema),
  manuallyEdited: z.boolean().default(false),
  device: WireframeDeviceSchema.default('desktop'),
  position: WireframeNodePositionSchema.optional(),
  updatedAt: z.string(),
})
export type WireframePage = z.infer<typeof WireframePageSchema>

export const WireframeCanvasStateSchema = z.object({
  viewport: WireframeViewportStateSchema.nullable().optional(),
  selectedPageId: z.string().nullable().optional(),
})
export type WireframeCanvasState = z.infer<typeof WireframeCanvasStateSchema>

export const WireframeConflictSchema = z.object({
  id: z.string().min(1),
  pageId: z.string().min(1).nullable(),
  kind: z.enum(['missing-page', 'missing-section', 'orphaned-section']),
  message: z.string().min(1),
  sourceSitemapRevision: z.string().min(1),
})
export type WireframeConflict = z.infer<typeof WireframeConflictSchema>

export const ProjectWireframeStateSchema = z.object({
  projectId: z.string().min(1),
  revision: z.string().min(1),
  layoutRevision: z.number().int().min(1),
  sourceSitemapRevision: z.string().min(1),
  applicability: z.enum(['applicable', 'not-applicable']),
  notApplicableReason: z.string().default(''),
  pages: z.array(WireframePageSchema),
  positions: z.record(z.string(), WireframeNodePositionSchema),
  canvasState: WireframeCanvasStateSchema.default({}),
  conflicts: z.array(WireframeConflictSchema).default([]),
  generatorVersion: z.number().int().min(1).default(WIREFRAME_GENERATOR_VERSION),
  updatedAt: z.string(),
})
export type ProjectWireframeState = z.infer<typeof ProjectWireframeStateSchema>

export function isWireframeDevice(value: string): value is WireframeDevice {
  return value === 'desktop' || value === 'tablet' || value === 'mobile'
}
