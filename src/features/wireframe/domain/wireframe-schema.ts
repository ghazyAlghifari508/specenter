import { z } from 'zod'

export const WIREFRAME_GENERATOR_VERSION = 2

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
  /** Editable wireframe-only placeholder copy. */
  description: z.string().trim().max(320).default(''),
  placeholder: WireframeSectionPlaceholderSchema.default({}),
})
export type WireframeSectionContent = z.infer<typeof WireframeSectionContentSchema>

export const WireframeSectionLayoutSchema = z.object({
  sectionId: z.string().min(1),
  /** Canonical wireframe-owned section title. Optional for legacy records. */
  title: z.string().min(1).optional(),
  /** Stable references to confirmed Scope nodes. */
  linkedFeatureIds: z.array(z.string().min(1)).default([]),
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
  /** Source (scope/feature-canvas) revision this page was derived from. */
  sourceRevision: z.string().min(1),
  /** Canonical page identity and metadata owned by Wireframe. */
  name: z.string().min(1).optional(),
  slug: z.string().min(1).optional(),
  title: z.string().optional(),
  description: z.string().optional(),
  parentPageId: z.string().nullable().optional(),
  order: z.number().int().min(0).optional(),
  linkedFeatureIds: z.array(z.string().min(1)).default([]),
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
  sourceRevision: z.string().min(1),
})
export type WireframeConflict = z.infer<typeof WireframeConflictSchema>

export const ProjectWireframeStateSchema = z.object({
  projectId: z.string().min(1),
  revision: z.string().min(1),
  layoutRevision: z.number().int().min(1),
  writeRevision: z.number().int().nonnegative().optional(),
  sourceRevision: z.string().min(1),
  applicability: z.enum(['applicable', 'not-applicable']),
  notApplicableReason: z.string().default(''),
  pages: z.array(WireframePageSchema),
  positions: z.record(z.string(), WireframeNodePositionSchema),
  canvasState: WireframeCanvasStateSchema.default({}),
  /** Retained for schema compatibility; legacy reconciliation conflicts are cleared. */
  conflicts: z.array(WireframeConflictSchema).default([]),
  generatorVersion: z.number().int().min(1).default(WIREFRAME_GENERATOR_VERSION),
  updatedAt: z.string(),
})
export type ProjectWireframeState = z.infer<typeof ProjectWireframeStateSchema>

export function isWireframeDevice(value: string): value is WireframeDevice {
  return value === 'desktop' || value === 'tablet' || value === 'mobile'
}
