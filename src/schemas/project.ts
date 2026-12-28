import { z } from 'zod'
import {
  InitialPrdHandoffSchema,
  ProjectFeatureCanvasStateSchema,
} from '@/features/feature-canvas/domain/hierarchy-schema'
import { AcConversationSchema, AcWorkspaceStateSchema } from './ac'
import {
  AcceptanceCriteriaGenerationResultSchema,
  DownstreamArtifactStatusSchema,
  PrdConversationSchema,
  ProjectPrdWorkspaceStateSchema,
} from './prd'
import {
  TaskConversationSchema,
  TaskGenerationResultSchema,
  TaskPlanProposalSchema,
  TaskWorkspaceStateSchema,
} from './task'
import {
  DesignProposalSchema,
  ProjectDesignDirectionSchema,
  ProjectDesignGenerationResultSchema,
} from './design'
import {
  ConfirmedDiscoveryContextSchema,
  DiscoveryDraftInputSchema,
  DiscoveryDraftSchema,
} from './discovery'
import { FeatureGenerationHandoffSchema, ProjectTechStackDraftSchema } from './tech-stack'
import { ProjectAssistantStateSchema } from './project-assistant'

export const ProjectLifecycleSchema = z.enum(['active', 'archived'])
export type ProjectLifecycle = z.infer<typeof ProjectLifecycleSchema>

/** First-class project target platform selected at project creation. */
export const ProjectPlatformSchema = z.enum(['web', 'mobile'])
export type ProjectPlatform = z.infer<typeof ProjectPlatformSchema>
export const DEFAULT_PROJECT_PLATFORM: ProjectPlatform = 'web'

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

/**
 * Canonical, account-owned Workspace Assistant metadata.
 *
 * Conversations and proposals are persisted metadata, never artifact
 * authority. Applying a proposal always goes through the canonical artifact
 * mutation boundary. The aggregate keeps all four workspace targets plus
 * scope proposals in one optimistic-concurrency write.
 */
export const ProjectAssistantWorkspaceUpdateSchema = z.discriminatedUnion('target', [
  z.strictObject({
    target: z.literal('prd'),
    state: ProjectPrdWorkspaceStateSchema,
  }),
  z.strictObject({
    target: z.literal('ac'),
    state: AcWorkspaceStateSchema,
  }),
  z.strictObject({
    target: z.literal('design'),
    state: ProjectDesignGenerationResultSchema,
  }),
  z.strictObject({
    target: z.literal('tasks'),
    state: TaskWorkspaceStateSchema,
  }),
])
export type ProjectAssistantWorkspaceUpdateInput = z.infer<
  typeof ProjectAssistantWorkspaceUpdateSchema
>

export const ApplyScopeProposalInputSchema = z.strictObject({
  projectId: z.string().min(1),
  proposalId: z.string().min(1),
  expectedAssistantWriteRevision: z.number().int().min(0),
})
export type ApplyScopeProposalInput = z.infer<typeof ApplyScopeProposalInputSchema>

export const SaveProjectAssistantStateInputSchema = z.strictObject({
  projectId: z.string().min(1),
  expectedAssistantWriteRevision: z.number().int().min(0),
  projectAssistantState: ProjectAssistantStateSchema,
  workspaceUpdate: ProjectAssistantWorkspaceUpdateSchema.optional(),
})
export type SaveProjectAssistantStateInput = z.infer<typeof SaveProjectAssistantStateInputSchema>

export const AssistantWorkspaceStateSchema = z.object({
  projectAssistantState: ProjectAssistantStateSchema.nullable().optional(),
  prd: z
    .object({
      conversations: z.array(PrdConversationSchema),
      activeConversationId: z.string(),
    })
    .nullable()
    .optional(),
  ac: z
    .object({
      conversations: z.array(AcConversationSchema),
      activeConversationId: z.string(),
    })
    .nullable()
    .optional(),
  designProposals: z.array(DesignProposalSchema).optional(),
  build: z
    .object({
      conversations: z.array(TaskConversationSchema),
      activeConversationId: z.string().nullable(),
      proposals: z.array(TaskPlanProposalSchema),
    })
    .nullable()
    .optional(),
})
export type AssistantWorkspaceState = z.infer<typeof AssistantWorkspaceStateSchema>

export const ProjectRecordSchema = z.object({
  id: z.string().min(1),
  ownerId: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  lifecycle: ProjectLifecycleSchema,
  planningStage: PlanningStageSchema,
  /** Canonical platform; optional only for legacy prototype/fixture records. */
  platform: ProjectPlatformSchema.optional(),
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
  /** Monotonic write revision for the Discovery artifact (draft + confirmed context). */
  discoveryWriteRevision: z.number().int().min(0).optional(),
  /** Monotonic write revision for the Tech Stack artifact (draft + feature handoff). */
  techStackWriteRevision: z.number().int().min(0).optional(),
  /** Monotonic write revision for account-owned Workspace Assistant metadata. */
  assistantWriteRevision: z.number().int().min(0).optional(),
  featureCanvasState: ProjectFeatureCanvasStateSchema.nullable().optional(),
  initialPrdHandoff: InitialPrdHandoffSchema.nullable().optional(),
  prdWorkspaceState: ProjectPrdWorkspaceStateSchema.nullable().optional(),
  acWorkspaceState: AcWorkspaceStateSchema.nullable().optional(),
  /** Monotonic write revision of the canonical Spec document (P08). */
  prdWriteRevision: z.number().int().min(0).optional(),
  /** Monotonic write revision of the canonical AC artifact (P08). */
  acWriteRevision: z.number().int().min(0).optional(),
  acceptanceCriteriaGenerationResult:
    AcceptanceCriteriaGenerationResultSchema.nullable().optional(),
  taskGenerationResult: TaskGenerationResultSchema.nullable().optional(),
  taskWorkspaceState: TaskWorkspaceStateSchema.nullable().optional(),
  projectAssistantState: ProjectAssistantStateSchema.nullable().optional(),
  // R38.33 canonical Design artifact, present only once generated and
  // committed from a committed Spec + Acceptance Criteria. Absent for
  // legacy projects (committed Tasks without Design) and non-UI projects.
  designGenerationResult: ProjectDesignGenerationResultSchema.nullable().optional(),
  // Canonical current Design Direction (selected or honest deterministic
  // default). Persisted in PostgreSQL since P09; no selection UI exists.
  designDirection: ProjectDesignDirectionSchema.nullable().optional(),
  /** Monotonic content write revision of the canonical Design artifact (P09). */
  designWriteRevision: z.number().int().min(0).optional(),
  /** Independent monotonic layout write revision of the Design artifact (P09). */
  designLayoutRevision: z.number().int().min(0).optional(),
  /** Honest derived Design review state when its canonical sources changed. */
  designNeedsReview: z.boolean().optional(),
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
  techStackDraft: true,
  featureGenerationHandoff: true,
  featureCanvasState: true,
  initialPrdHandoff: true,
  prdWorkspaceState: true,
  acWorkspaceState: true,
  designGenerationResult: true,
  designDirection: true,
  taskWorkspaceState: true,
  projectAssistantState: true,
  downstreamArtifactStatus: true,
}).extend({
  platform: ProjectPlatformSchema,
  revision: z.number().int().min(0),
  discoveryWriteRevision: z.number().int().min(0),
  techStackWriteRevision: z.number().int().min(0),
  assistantWriteRevision: z.number().int().min(0),
  prdWriteRevision: z.number().int().min(0).optional(),
  acWriteRevision: z.number().int().min(0).optional(),
  designWriteRevision: z.number().int().min(0).optional(),
  designLayoutRevision: z.number().int().min(0).optional(),
  designNeedsReview: z.boolean().optional(),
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
    platform: ProjectPlatformSchema.default(DEFAULT_PROJECT_PLATFORM),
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

/**
 * P05 authenticated transport inputs. Owner identity, lifecycle, planning
 * stage, timestamps, and server-managed revisions are never accepted here.
 * Both the project metadata revision and the artifact write revision describe
 * the exact snapshot the client edited.
 */
export const SaveDiscoveryDraftInputSchema = z
  .object({
    projectId: ProjectIdSchema,
    name: z.string().trim().min(1, EMPTY_NAME_ERROR).optional(),
    description: z.string().max(20_000).optional(),
    discoveryDraft: DiscoveryDraftInputSchema,
    expectedRevision: z.number().int().min(0),
    expectedWriteRevision: z.number().int().min(0),
  })
  .strict()
export type SaveDiscoveryDraftInput = z.infer<typeof SaveDiscoveryDraftInputSchema>

export const CompleteDiscoveryInputSchema = z
  .object({
    projectId: ProjectIdSchema,
    draft: DiscoveryDraftInputSchema,
    expectedRevision: z.number().int().min(0),
    expectedWriteRevision: z.number().int().min(0),
  })
  .strict()
export type CompleteDiscoveryInput = z.infer<typeof CompleteDiscoveryInputSchema>

const ProjectTechStackDraftInputSchema = ProjectTechStackDraftSchema.superRefine(
  (draft, context) => {
    if (draft.categories.length > 100) {
      context.addIssue({
        code: 'custom',
        path: ['categories'],
        message: 'Tech Stack draft has too many categories.',
      })
    }
    if (draft.selections.length > 200) {
      context.addIssue({
        code: 'custom',
        path: ['selections'],
        message: 'Tech Stack draft has too many selections.',
      })
    }
    if (draft.baseline && draft.baseline.items.length > 100) {
      context.addIssue({
        code: 'custom',
        path: ['baseline', 'items'],
        message: 'Tech Stack baseline has too many items.',
      })
    }
    if (Object.keys(draft.customTechnologies).length > 100) {
      context.addIssue({
        code: 'custom',
        path: ['customTechnologies'],
        message: 'Tech Stack draft has too many custom technologies.',
      })
    }
  },
)

export const SaveTechStackDraftInputSchema = z
  .object({
    projectId: ProjectIdSchema,
    techStackDraft: ProjectTechStackDraftInputSchema,
    expectedRevision: z.number().int().min(0),
    expectedWriteRevision: z.number().int().min(0),
  })
  .strict()
export type SaveTechStackDraftInput = z.infer<typeof SaveTechStackDraftInputSchema>

const FeatureGenerationHandoffInputSchema = FeatureGenerationHandoffSchema.superRefine(
  (handoff, context) => {
    if (handoff.seedNodes.length > 2_000) {
      context.addIssue({
        code: 'custom',
        path: ['seedNodes'],
        message: 'Feature Generation handoff has too many seed nodes.',
      })
    }
    if (handoff.seedNodes.length === 0) {
      context.addIssue({
        code: 'custom',
        path: ['seedNodes'],
        message: 'Feature Generation handoff requires seed nodes.',
      })
    }
  },
)

export const CompleteTechStackInputSchema = z
  .object({
    projectId: ProjectIdSchema,
    techStackDraft: ProjectTechStackDraftInputSchema,
    featureGenerationHandoff: FeatureGenerationHandoffInputSchema,
    expectedRevision: z.number().int().min(0),
    expectedWriteRevision: z.number().int().min(0),
  })
  .strict()
export type CompleteTechStackInput = z.infer<typeof CompleteTechStackInputSchema>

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
