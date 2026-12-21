import { z } from 'zod'

/**
 * Canonical Design artifact (R38.33). A Design artifact is generated only
 * from a committed Spec and committed Acceptance Criteria, and unlocks the
 * Tasks workspace for UI-bearing projects. The screen model is deliberately
 * structural only in this phase: `html` and `position` are optional so a
 * future isolated-frame rendering phase (R38.34) can attach rendered markup
 * and canvas layout without changing this contract. Generated HTML is never
 * embedded in the application DOM.
 */
export const ProjectDesignDirectionSchema = z.object({
  id: z.string().min(1),
  // Honest provenance: `selected` comes from a recorded user/project
  // selection, `deterministic-default` is resolved by the mock generator
  // when no selection exists. Never claim a default was AI-generated.
  source: z.enum(['selected', 'deterministic-default']),
  designSystemPreset: z.string().min(1),
  websiteTemplate: z.string().nullable(),
  typography: z.object({
    primary: z.string().min(1),
    fallback: z.string(),
  }),
  colorPalette: z.object({
    primary: z.string(),
    background: z.string(),
    surface: z.string(),
    onSurface: z.string(),
  }),
  tokens: z.record(z.string(), z.string()).default({}),
  guidelines: z.array(z.string()).default([]),
})
export type ProjectDesignDirection = z.infer<typeof ProjectDesignDirectionSchema>

export const DesignViewportSchema = z.object({
  width: z.number().int().positive(),
  height: z.number().int().positive(),
})
export type DesignViewport = z.infer<typeof DesignViewportSchema>
export const DesignDeviceSchema = z.enum(['desktop', 'tablet', 'mobile'])
export type DesignDevice = z.infer<typeof DesignDeviceSchema>

export const DesignCanvasStateSchema = z.object({
  viewport: z
    .object({
      zoom: z.number().positive(),
      pan: z.object({ x: z.number(), y: z.number() }),
    })
    .optional(),
  selectedScreenId: z.string().nullable().optional(),
})
export type DesignCanvasState = z.infer<typeof DesignCanvasStateSchema>

export const DesignScreenSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().optional(),
  featureIds: z.array(z.string()),
  acceptanceCriterionIds: z.array(z.string()),
  screenType: z.string().min(1),
  viewport: DesignViewportSchema,
  // Canonical document rendered inside the isolated frame (R38.34). When
  // absent, the workspace builds an equivalent local document from the
  // Design Direction at render time; it is never injected into the app DOM.
  html: z.string().optional(),
  // Preferred preview device for this frame (R38.34). Switching devices
  // resizes the live frame viewport; identity and HTML are unchanged.
  device: DesignDeviceSchema.optional(),
  position: z
    .object({
      x: z.number(),
      y: z.number(),
    })
    .optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
})
export type DesignScreen = z.infer<typeof DesignScreenSchema>

/**
 * Exact canonical provenance of the Spec/AC/Feature/Wireframe/Direction state a
 * Design artifact represents.
 *
 * `specificationVersionId` and `acceptanceCriteriaVersionId` are retained as
 * required compatibility fields (the existing UI reads them). They are
 * historical version identities when a checkpoint exists, and the current
 * document/artifact revision digest otherwise. The additional optional fields
 * capture the exact current content revisions so autosaved content can never be
 * confused with the latest historical version.
 */
export const ProjectDesignSourceReferencesSchema = z.object({
  specificationVersionId: z.string().min(1),
  acceptanceCriteriaVersionId: z.string().min(1),
  designDirectionId: z.string().optional(),
  /** Canonical Spec document identity (`prd_documents.id`). */
  specificationDocumentId: z.string().optional(),
  /** Exact Spec content revision at capture. */
  specificationDocumentRevision: z.string().optional(),
  specificationMeaningfulRevision: z.string().optional(),
  /** Spec write revision at capture (concurrency precondition, not content). */
  specificationWriteRevision: z.number().int().min(0).optional(),
  /** Canonical AC artifact identity (`ac_documents.id`). */
  acceptanceCriteriaDocumentId: z.string().optional(),
  /** AC semantic revision at capture. */
  acceptanceCriteriaRevision: z.string().optional(),
  acceptanceCriteriaWriteRevision: z.number().int().min(0).optional(),
  /** Spec revision the captured AC was generated from. */
  acceptanceCriteriaSourcePrdRevision: z.string().optional(),
  acceptanceCriteriaSourceMeaningfulPrdRevision: z.string().optional(),
  /** Feature Canvas hierarchy revision at capture. */
  featureHierarchyRevision: z.string().optional(),
  /** Wireframe content revision at capture (null when no Wireframe exists). */
  wireframeRevision: z.string().nullable().optional(),
  /** Design Direction content revision at capture. */
  designDirectionRevision: z.string().optional(),
})
export type ProjectDesignSourceReferences = z.infer<typeof ProjectDesignSourceReferencesSchema>

/**
 * Layout-only state for one frame. Position and preferred preview device are
 * presentation, never part of a canonical content revision.
 */
export const DesignFrameLayoutSchema = z.object({
  position: z.object({ x: z.number().finite(), y: z.number().finite() }).optional(),
  device: DesignDeviceSchema.optional(),
})
export type DesignFrameLayout = z.infer<typeof DesignFrameLayoutSchema>

/** Independent layout document for a Design artifact (frames + canvas). */
export const DesignLayoutStateSchema = z.object({
  frames: z.record(z.string(), DesignFrameLayoutSchema).default({}),
  canvasState: DesignCanvasStateSchema.optional(),
})
export type DesignLayoutState = z.infer<typeof DesignLayoutStateSchema>

/** Bounded numeric limits shared by transport and persistence validation. */
export const DESIGN_MAX_SCREENS = 24
export const DESIGN_MAX_HTML_BYTES_PER_SCREEN = 160_000
export const DESIGN_MAX_TOTAL_HTML_BYTES = 1_200_000
export const DESIGN_MAX_SCREEN_NAME_LENGTH = 120
export const DESIGN_MAX_SCREEN_DESCRIPTION_LENGTH = 2_000
export const DESIGN_MAX_FEATURE_REFERENCES = 200
export const DESIGN_MAX_CRITERION_REFERENCES = 200
export const DESIGN_MAX_INSTRUCTION_LENGTH = 2_000
export const DESIGN_MAX_MAPPINGS = 200
export const DESIGN_MAX_POSITION_ABSOLUTE = 2_000_000
export const DESIGN_MAX_HISTORY_PAGE = 100

export const DesignProposalStatusSchema = z.enum([
  'ready',
  'outdated',
  'applying',
  'applied',
  'discarded',
  'apply-failed',
])
export type DesignProposalStatus = z.infer<typeof DesignProposalStatusSchema>

export const DesignProposalSchema = z.object({
  id: z.string().min(1),
  projectId: z.string().min(1),
  target: z.literal('design').default('design'),
  baseVersionId: z.string().min(1),
  screenId: z.string().min(1),
  scope: z.enum(['frame', 'element']).default('frame'),
  elementId: z.string().nullable().optional(),
  elementLabel: z.string().optional(),
  instruction: z.string().min(1),
  assistantSummary: z.string().min(1),
  proposedScreens: z.array(
    z.object({
      id: z.string().min(1),
      html: z.string(),
    }),
  ),
  status: DesignProposalStatusSchema,
  createdAt: z.string(),
})
export type DesignProposal = z.infer<typeof DesignProposalSchema>

export const DesignHistoryEntrySchema = z.object({
  id: z.string().min(1),
  versionId: z.string().min(1),
  title: z.string().min(1),
  source: z.enum(['generated', 'manual', 'ai-assisted', 'restored']),
  createdAt: z.string(),
  screens: z.array(DesignScreenSchema),
  sourceReferences: ProjectDesignSourceReferencesSchema,
  designDirection: ProjectDesignDirectionSchema,
})
export type DesignHistoryEntry = z.infer<typeof DesignHistoryEntrySchema>

export const ProjectDesignArtifactSchema = z.object({
  id: z.string().min(1),
  projectId: z.string().min(1),
  versionId: z.string().min(1),
  sourceReferences: ProjectDesignSourceReferencesSchema,
  designDirection: ProjectDesignDirectionSchema,
  screens: z.array(DesignScreenSchema),
  // Layout-only canvas state (R38.34): viewport and last selection. This is
  // presentation state, never a content revision of the screens.
  canvasState: DesignCanvasStateSchema.optional(),
  history: z.array(DesignHistoryEntrySchema).optional(),
  proposals: z.array(DesignProposalSchema).optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
})
export type ProjectDesignArtifact = z.infer<typeof ProjectDesignArtifactSchema>

/** The generation result is the canonical artifact (mirrors AC/Tasks). */
export const ProjectDesignGenerationResultSchema = ProjectDesignArtifactSchema
export type ProjectDesignGenerationResult = ProjectDesignArtifact
