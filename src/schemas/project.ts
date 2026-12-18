import { z } from 'zod'
import {
  InitialPrdHandoffSchema,
  ProjectFeatureCanvasStateSchema,
} from '@/features/feature-canvas/domain/hierarchy-schema'
import { ProjectSitemapStateSchema } from '@/features/sitemap/domain/sitemap-schema'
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
  mainPreview: ProjectMainPreviewSchema,
  acceptancePreview: ProjectAcceptanceCriterionPreviewSchema.nullable(),
  taskGraphPreview: ProjectTaskGraphPreviewSchema.nullable(),
  discoveryDraft: DiscoveryDraftSchema.nullable().optional(),
  confirmedDiscovery: ConfirmedDiscoveryContextSchema.nullable().optional(),
  techStackDraft: ProjectTechStackDraftSchema.nullable().optional(),
  featureGenerationHandoff: FeatureGenerationHandoffSchema.nullable().optional(),
  featureCanvasState: ProjectFeatureCanvasStateSchema.nullable().optional(),
  sitemapState: ProjectSitemapStateSchema.nullable().optional(),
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

export const PersistedProjectLibrarySchema = z.object({
  version: z.literal(1),
  ownerId: z.string().min(1),
  initialized: z.boolean(),
  projects: z.array(ProjectRecordSchema),
  updatedAt: z.string(),
})
export type PersistedProjectLibrary = z.infer<typeof PersistedProjectLibrarySchema>

export const EMPTY_NAME_ERROR = 'Project name is required.'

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
