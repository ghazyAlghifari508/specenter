import { z } from 'zod'
import {
  InitialPrdHandoffSchema,
  ProjectFeatureCanvasStateSchema,
} from '@/features/feature-canvas/domain/hierarchy-schema'
import { ProjectWireframeStateSchema } from '@/features/wireframe/domain/wireframe-schema'
import { AcWorkspaceStateSchema } from './ac'
import {
  AcceptanceCriteriaGenerationResultSchema,
  DownstreamArtifactStatusSchema,
  ProjectPrdWorkspaceStateSchema,
} from './prd'
import { TaskGenerationResultSchema, TaskWorkspaceStateSchema } from './task'
import { ProjectDesignDirectionSchema, ProjectDesignGenerationResultSchema } from './design'
import { ConfirmedDiscoveryContextSchema, DiscoveryDraftSchema } from './discovery'
import { FeatureGenerationHandoffSchema, ProjectTechStackDraftSchema } from './tech-stack'
import { ProjectAssistantStateSchema } from './project-assistant'

export const ProjectLifecycleSchema = z.enum(['active', 'archived'])
export type ProjectLifecycle = z.infer<typeof ProjectLifecycleSchema>

export const PlanningStageSchema = z.enum([
  'idea',
  'discovery',
  'tech-stack',
  'features',
  'workspace',
])
export type PlanningStage = z.infer<typeof PlanningStageSchema>

export const ProjectSortOptionSchema = z.enum([
  'last-modified',
  'recently-created',
  'name-asc',
  'name-desc',
])
export type ProjectSortOption = z.infer<typeof ProjectSortOptionSchema>

export const ProjectMainPreviewKindSchema = z.enum(['prd', 'features', 'brief'])
export type ProjectMainPreviewKind = z.infer<typeof ProjectMainPreviewKindSchema>

export const ProjectAcceptanceCriterionPreviewSchema = z.object({
  code: z.string().min(1),
  title: z.string().min(1),
  givenText: z.string().min(1),
  whenText: z.string().min(1),
  thenText: z.string().min(1),
})
export type ProjectAcceptanceCriterionPreview = z.infer<
  typeof ProjectAcceptanceCriterionPreviewSchema
>

export const ProjectTaskGraphPreviewSchema = z.object({
  rootLabel: z.string().min(1),
  leftLabel: z.string().min(1),
  rightLabel: z.string().min(1),
  outcomeLabel: z.string().min(1),
})
export type ProjectTaskGraphPreview = z.infer<typeof ProjectTaskGraphPreviewSchema>

export const ProjectMainPreviewSchema = z.object({
  kind: ProjectMainPreviewKindSchema,
  documentLabel: z.string().min(1),
  overviewHeading: z.string().optional(),
  secondaryHeading: z.string().optional(),
  featureItems: z.array(z.string()).max(4).optional(),
  guidanceText: z.string().optional(),
})
export type ProjectMainPreview = z.infer<typeof ProjectMainPreviewSchema>

export const ProjectRecordSchema = z.object({
  id: z.string().min(1),
  ownerId: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  lifecycle: ProjectLifecycleSchema,
  planningStage: PlanningStageSchema,
  isDraft: z.boolean().default(false),
  createdAt: z.string(),
  updatedAt: z.string(),
  archivedAt: z.string().nullable(),
  /**
   * Canonical project metadata revision for real server-backed projects.
   * Prototype fixtures and older persisted mock records may omit it.
   */
  revision: z.number().int().min(0).optional(),
  mainPreview: ProjectMainPreviewSchema,
  acceptancePreview: ProjectAcceptanceCriterionPreviewSchema.nullable(),
  taskGraphPreview: ProjectTaskGraphPreviewSchema.nullable(),
  discoveryDraft: DiscoveryDraftSchema.nullable().optional(),
  confirmedDiscovery: ConfirmedDiscoveryContextSchema.nullable().optional(),
  techStackDraft: ProjectTechStackDraftSchema.nullable().optional(),
  featureGenerationHandoff: FeatureGenerationHandoffSchema.nullable().optional(),
  featureCanvasState: ProjectFeatureCanvasStateSchema.nullable().optional(),
  wireframeState: ProjectWireframeStateSchema.nullable().optional(),
  initialPrdHandoff: InitialPrdHandoffSchema.nullable().optional(),
  prdWorkspaceState: ProjectPrdWorkspaceStateSchema.nullable().optional(),
  acWorkspaceState: AcWorkspaceStateSchema.nullable().optional(),
  acceptanceCriteriaGenerationResult:
    AcceptanceCriteriaGenerationResultSchema.nullable().optional(),
  taskGenerationResult: TaskGenerationResultSchema.nullable().optional(),
  taskWorkspaceState: TaskWorkspaceStateSchema.nullable().optional(),
  projectAssistantState: ProjectAssistantStateSchema.nullable().optional(),
  // R38.33 canonical Design artifact, present only once generated and
  // committed from a committed Spec + Acceptance Criteria. Absent for
  // legacy projects (committed Tasks without Design) and non-UI projects.
  designGenerationResult: ProjectDesignGenerationResultSchema.nullable().optional(),
  // Optional recorded Design Direction selection, preferred by the mock
  // generator over its deterministic default. No selection UI in R38.33.
  designDirection: ProjectDesignDirectionSchema.nullable().optional(),
  downstreamArtifactStatus: DownstreamArtifactStatusSchema.nullable().optional(),
})
export type ProjectRecord = z.infer<typeof ProjectRecordSchema>

/**
 * Canonical project payload returned by authenticated server operations.
 *
 * Deliberately excludes deferred workspace artifact fields (owned by the
 * transitional browser overlay until P05–P10). Structurally assignable to
 * `ProjectRecord` and safe to serialize through server functions.
 */
export const CanonicalProjectRecordSchema = ProjectRecordSchema.pick({
  id: true,
  ownerId: true,
  name: true,
  description: true,
  lifecycle: true,
  planningStage: true,
  isDraft: true,
  createdAt: true,
  updatedAt: true,
  archivedAt: true,
  mainPreview: true,
  acceptancePreview: true,
  taskGraphPreview: true,
  discoveryDraft: true,
  confirmedDiscovery: true,
}).extend({
  revision: z.number().int().min(0),
})
export type CanonicalProjectRecord = z.infer<typeof CanonicalProjectRecordSchema>

export const PersistedProjectLibrarySchema = z.object({
  version: z.literal(1),
  ownerId: z.string().min(1),
  initialized: z.boolean(),
  projects: z.array(ProjectRecordSchema),
  updatedAt: z.string(),
})
export type PersistedProjectLibrary = z.infer<typeof PersistedProjectLibrarySchema>

export const EMPTY_NAME_ERROR = 'Project name is required.'

/** Project identifiers are route-safe, canonical strings (`proj_*` for new projects). */
export const PROJECT_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/
export const ProjectIdSchema = z.string().regex(PROJECT_ID_PATTERN, 'Invalid project identifier.')

export function createProjectIdentifier(): string {
  return `proj_${globalThis.crypto.randomUUID()}`
}

/**
 * Server transport input for persistent draft creation.
 *
 * Owner identity is intentionally absent: the server derives the authenticated
 * application account from the validated session. Strict objects reject
 * unexpected ownership, lifecycle, revision, or timestamp fields.
 */
export const CreateDraftProjectInputSchema = z
  .object({
    projectId: ProjectIdSchema.optional(),
    name: z.string().trim().min(1, EMPTY_NAME_ERROR),
    description: z.string(),
    discoveryDraft: DiscoveryDraftSchema,
  })
  .strict()
export type CreateDraftProjectInput = z.infer<typeof CreateDraftProjectInputSchema>

export const RenameProjectInputSchema = z
  .object({
    projectId: ProjectIdSchema,
    name: z.string(),
    expectedRevision: z.number().int().min(0),
  })
  .strict()
export type RenameProjectInput = z.infer<typeof RenameProjectInputSchema>

export const ProjectLifecycleInputSchema = z
  .object({
    projectId: ProjectIdSchema,
    expectedRevision: z.number().int().min(0),
  })
  .strict()
export type ProjectLifecycleInput = z.infer<typeof ProjectLifecycleInputSchema>

export const GetProjectInputSchema = z
  .object({
    projectId: ProjectIdSchema,
  })
  .strict()
export type GetProjectInput = z.infer<typeof GetProjectInputSchema>

/**
 * Narrow transitional metadata operations issued by deferred workspace flows.
 *
 * Each variant validates one specific existing workflow transition. There is
 * intentionally no generic project patch operation. Planning transitions are
 * temporary prototype semantics: the server validates the transition and
 * lifecycle invariants, not the browser-local artifact evidence (owned by
 * P05–P10).
 */
export const ProjectWorkspaceTransitionSchema = z.discriminatedUnion('type', [
  z
    .object({
      type: z.literal('discovery-draft'),
      name: z.string().trim().min(1, EMPTY_NAME_ERROR),
      description: z.string(),
    })
    .strict(),
  z.object({ type: z.literal('discovery-completed') }).strict(),
  z.object({ type: z.literal('tech-stack-draft') }).strict(),
  z.object({ type: z.literal('tech-stack-completed') }).strict(),
  z
    .object({
      type: z.literal('feature-canvas-saved'),
      name: z.string().trim().min(1, EMPTY_NAME_ERROR),
    })
    .strict(),
  z.object({ type: z.literal('planning-step-saved') }).strict(),
  z
    .object({
      type: z.literal('spec-handoff-committed'),
      name: z.string().trim().min(1, EMPTY_NAME_ERROR),
    })
    .strict(),
  z.object({ type: z.literal('prd-workspace-saved') }).strict(),
  z
    .object({
      type: z.literal('workspace-saved'),
      expectedUpdatedAt: z.string().min(1).optional(),
    })
    .strict(),
])
export type ProjectWorkspaceTransition = z.infer<typeof ProjectWorkspaceTransitionSchema>

export const TransitionProjectWorkspaceInputSchema = z
  .object({
    projectId: ProjectIdSchema,
    transition: ProjectWorkspaceTransitionSchema,
  })
  .strict()
export type TransitionProjectWorkspaceInput = z.infer<typeof TransitionProjectWorkspaceInputSchema>

export function validateProjectName(rawName: string): {
  valid: boolean
  trimmed: string
  error: string | null
} {
  const trimmed = rawName.trim()
  if (trimmed.length === 0) {
    return { valid: false, trimmed, error: EMPTY_NAME_ERROR }
  }
  return { valid: true, trimmed, error: null }
}
