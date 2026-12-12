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

export const DesignScreenSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().optional(),
  featureIds: z.array(z.string()),
  acceptanceCriterionIds: z.array(z.string()),
  screenType: z.string().min(1),
  viewport: DesignViewportSchema,
  // Reserved for the future isolated-frame renderer (R38.34). The mock
  // generator omits this; it must never be injected into the app DOM.
  html: z.string().optional(),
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

export const ProjectDesignSourceReferencesSchema = z.object({
  specificationVersionId: z.string().min(1),
  acceptanceCriteriaVersionId: z.string().min(1),
  designDirectionId: z.string().optional(),
})
export type ProjectDesignSourceReferences = z.infer<typeof ProjectDesignSourceReferencesSchema>

export const ProjectDesignArtifactSchema = z.object({
  id: z.string().min(1),
  projectId: z.string().min(1),
  versionId: z.string().min(1),
  sourceReferences: ProjectDesignSourceReferencesSchema,
  designDirection: ProjectDesignDirectionSchema,
  screens: z.array(DesignScreenSchema),
  createdAt: z.string(),
  updatedAt: z.string(),
})
export type ProjectDesignArtifact = z.infer<typeof ProjectDesignArtifactSchema>

/** The generation result is the canonical artifact (mirrors AC/Tasks). */
export const ProjectDesignGenerationResultSchema = ProjectDesignArtifactSchema
export type ProjectDesignGenerationResult = ProjectDesignArtifact
