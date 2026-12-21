import { z } from 'zod'
import { AiOperationIdSchema } from './ai'
import { ProjectIdSchema } from './project'
import {
  TaskImplementationStatusSchema,
  TaskPlanChangeSchema,
  TaskPrioritySchema,
  TaskViewIdCompatSchema,
  TaskViewportSchema,
} from './task'

/**
 * Narrow, authenticated transport contracts for canonical P10 Build workspace
 * persistence.
 *
 * Every input is strict and carries only the edited fields plus the expected
 * write revision. Owner identity, artifact identity, accepted operation
 * identity, source provenance, server timestamps, version history, generation
 * completion state, progress-event provenance and revision counters are
 * server-controlled and can never be assigned by the browser.
 */

export const BUILD_MAX_TASKS = 200
export const BUILD_MAX_PHASES = 24
export const BUILD_MAX_DEPENDENCIES_PER_TASK = 20
export const BUILD_MAX_SCOPE_ITEMS = 20
export const BUILD_MAX_HISTORY_PAGE = 100
export const BUILD_MAX_PROPOSAL_CHANGES = 100

const BoundedIdSchema = z.string().trim().min(1).max(200)
const BoundedTextLineSchema = z.string().trim().min(1).max(500)

export const BuildTaskPatchInputSchema = z.strictObject({
  title: z.string().trim().min(1).max(200).optional(),
  description: z.string().trim().max(4_000).optional(),
  priority: TaskPrioritySchema.optional(),
  phaseId: z.string().trim().min(1).max(100).optional(),
  featureIds: z.array(BoundedIdSchema).max(50).optional(),
  subfeatureIds: z.array(BoundedIdSchema).max(50).optional(),
  sourceRequirementIds: z.array(BoundedIdSchema).max(50).optional(),
  sourceCriterionIds: z.array(BoundedIdSchema).max(50).optional(),
  implementationScope: z.array(BoundedTextLineSchema).max(BUILD_MAX_SCOPE_ITEMS).optional(),
  verificationRequirements: z.array(BoundedTextLineSchema).max(BUILD_MAX_SCOPE_ITEMS).optional(),
})
export type BuildTaskPatchInput = z.infer<typeof BuildTaskPatchInputSchema>

export const BuildTaskDraftInputSchema = z.strictObject({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(4_000),
  groupId: z.string().trim().min(1).max(100),
  phaseId: z.string().trim().min(1).max(100).optional(),
  featureIds: z.array(BoundedIdSchema).max(50),
  subfeatureIds: z.array(BoundedIdSchema).max(50),
  sourceRequirementIds: z.array(BoundedIdSchema).max(50),
  sourceCriterionIds: z.array(BoundedIdSchema).max(50),
  prerequisiteTaskIds: z.array(BoundedIdSchema).max(BUILD_MAX_DEPENDENCIES_PER_TASK),
  implementationScope: z.array(BoundedTextLineSchema).max(BUILD_MAX_SCOPE_ITEMS),
  verificationRequirements: z.array(BoundedTextLineSchema).max(BUILD_MAX_SCOPE_ITEMS),
})
export type BuildTaskDraftInput = z.infer<typeof BuildTaskDraftInputSchema>

export const BuildSplitReplacementInputSchema = z.strictObject({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(4_000),
  groupId: z.string().trim().min(1).max(100).optional(),
  implementationScope: z.array(BoundedTextLineSchema).max(BUILD_MAX_SCOPE_ITEMS).optional(),
  verificationRequirements: z.array(BoundedTextLineSchema).max(BUILD_MAX_SCOPE_ITEMS).optional(),
})
export type BuildSplitReplacementInput = z.infer<typeof BuildSplitReplacementInputSchema>

const ExpectedPlanWriteRevisionSchema = z.number().int().min(0)
const ExpectedProgressWriteRevisionSchema = z.number().int().min(0)

/** Plan-content mutations (tasks, phases, dependencies, review state). */
export const BuildPlanMutationInputSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('update-task'),
    projectId: ProjectIdSchema,
    taskId: BoundedIdSchema,
    patch: BuildTaskPatchInputSchema,
    expectedPlanWriteRevision: ExpectedPlanWriteRevisionSchema,
  }),
  z.strictObject({
    kind: z.literal('add-task'),
    projectId: ProjectIdSchema,
    draft: BuildTaskDraftInputSchema,
    expectedPlanWriteRevision: ExpectedPlanWriteRevisionSchema,
  }),
  z.strictObject({
    kind: z.literal('remove-task'),
    projectId: ProjectIdSchema,
    taskId: BoundedIdSchema,
    expectedPlanWriteRevision: ExpectedPlanWriteRevisionSchema,
  }),
  z.strictObject({
    kind: z.literal('duplicate-task'),
    projectId: ProjectIdSchema,
    taskId: BoundedIdSchema,
    expectedPlanWriteRevision: ExpectedPlanWriteRevisionSchema,
  }),
  z.strictObject({
    kind: z.literal('split-task'),
    projectId: ProjectIdSchema,
    taskId: BoundedIdSchema,
    replacements: z.array(BuildSplitReplacementInputSchema).min(2).max(6),
    arrangement: z.enum(['sequential', 'independent']),
    expectedPlanWriteRevision: ExpectedPlanWriteRevisionSchema,
  }),
  z.strictObject({
    kind: z.literal('set-dependencies'),
    projectId: ProjectIdSchema,
    taskId: BoundedIdSchema,
    prerequisiteTaskIds: z.array(BoundedIdSchema).max(BUILD_MAX_DEPENDENCIES_PER_TASK),
    expectedPlanWriteRevision: ExpectedPlanWriteRevisionSchema,
  }),
  z.strictObject({
    kind: z.literal('acknowledge-review'),
    projectId: ProjectIdSchema,
    taskId: BoundedIdSchema.optional(),
    expectedPlanWriteRevision: ExpectedPlanWriteRevisionSchema,
  }),
])
export type BuildPlanMutationInput = z.infer<typeof BuildPlanMutationInputSchema>

/** Implementation-progress mutations. */
export const BuildProgressMutationInputSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('set-status'),
    projectId: ProjectIdSchema,
    taskId: BoundedIdSchema,
    status: TaskImplementationStatusSchema,
    acknowledgeWarning: z.boolean().optional(),
    expectedProgressWriteRevision: ExpectedProgressWriteRevisionSchema,
  }),
  z.strictObject({
    kind: z.literal('reorder-board'),
    projectId: ProjectIdSchema,
    kanbanOrder: z.record(TaskImplementationStatusSchema, z.array(BoundedIdSchema)),
    expectedProgressWriteRevision: ExpectedProgressWriteRevisionSchema,
  }),
])
export type BuildProgressMutationInput = z.infer<typeof BuildProgressMutationInputSchema>

/** Layout/presentation mutations: never content, progress or history. */
export const SaveBuildLayoutInputSchema = z.strictObject({
  projectId: ProjectIdSchema,
  positions: z
    .record(
      z.string().min(1).max(200),
      z.object({ x: z.number().finite(), y: z.number().finite() }),
    )
    .optional(),
  viewport: TaskViewportSchema.optional(),
  viewportInitialized: z.boolean().optional(),
  activeView: TaskViewIdCompatSchema.optional(),
  selectedTaskId: z.string().trim().min(1).max(200).nullable().optional(),
  expectedLayoutRevision: z.number().int().min(0),
})
export type SaveBuildLayoutInput = z.infer<typeof SaveBuildLayoutInputSchema>

export const CreateBuildVersionInputSchema = z.strictObject({
  projectId: ProjectIdSchema,
  expectedPlanWriteRevision: ExpectedPlanWriteRevisionSchema,
  source: z.enum(['manual', 'ai-assisted']),
  title: z.string().trim().min(1).max(200).optional(),
})
export type CreateBuildVersionInput = z.infer<typeof CreateBuildVersionInputSchema>

/**
 * Existing deferred Assistant proposal applied through the canonical boundary.
 * The proposal's base plan revision and source fingerprint must still match;
 * its changes are revalidated and canonicalized server-side.
 */
export const ApplyBuildProposalInputSchema = z.strictObject({
  projectId: ProjectIdSchema,
  proposalId: z.string().trim().min(1).max(200),
  basePlanRevision: z.string().min(1).max(200),
  sourceRevisionFingerprint: z.string().min(1).max(200),
  instruction: z.string().trim().max(2_000),
  changes: z.array(TaskPlanChangeSchema).min(1).max(BUILD_MAX_PROPOSAL_CHANGES),
  expectedPlanWriteRevision: ExpectedPlanWriteRevisionSchema,
})
export type ApplyBuildProposalInput = z.infer<typeof ApplyBuildProposalInputSchema>

export const RestoreBuildVersionInputSchema = z.strictObject({
  projectId: ProjectIdSchema,
  versionId: z.uuid(),
  expectedPlanWriteRevision: ExpectedPlanWriteRevisionSchema,
})
export type RestoreBuildVersionInput = z.infer<typeof RestoreBuildVersionInputSchema>

export const ListBuildVersionsInputSchema = z.strictObject({
  projectId: ProjectIdSchema,
  limit: z.number().int().min(1).max(BUILD_MAX_HISTORY_PAGE).optional(),
})
export type ListBuildVersionsInput = z.infer<typeof ListBuildVersionsInputSchema>

export const GetBuildVersionInputSchema = z.strictObject({
  projectId: ProjectIdSchema,
  versionId: z.uuid(),
})
export type GetBuildVersionInput = z.infer<typeof GetBuildVersionInputSchema>

/**
 * Server-authoritative acceptance of a durable Build generation result. The
 * stored operation result is the only plan authority; the client supplies only
 * identifiers and an optional revision precondition.
 */
export const AcceptBuildGenerationInputSchema = z.strictObject({
  projectId: ProjectIdSchema,
  operationId: AiOperationIdSchema,
  expectedProjectRevision: z.number().int().min(0).optional(),
})
export type AcceptBuildGenerationInput = z.infer<typeof AcceptBuildGenerationInputSchema>
