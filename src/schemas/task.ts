import { z } from 'zod'

export const TaskImplementationStatusSchema = z.enum(['To do', 'In progress', 'In review', 'Done'])
export type TaskImplementationStatus = z.infer<typeof TaskImplementationStatusSchema>
export type ImplementationStatusCounts = Record<TaskImplementationStatus, number>

export const TaskPrioritySchema = z.enum(['high', 'medium', 'low'])
export type TaskPriority = z.infer<typeof TaskPrioritySchema>

export const TaskPhaseSchema = z.object({
  id: z.string().min(1),
  order: z.number().int().min(1),
  title: z.string().min(1),
  description: z.string().optional(),
})
export type TaskPhase = z.infer<typeof TaskPhaseSchema>

// R38.36 — reference from a task to one committed Design screen. Optional on
// tasks (backend-only and legacy tasks carry none) and never duplicates the
// screen HTML: identity only, resolved against the Design artifact on read.
export const TaskDesignReferenceSchema = z.object({
  designVersionId: z.string().min(1),
  screenId: z.string().min(1),
  relationship: z.enum(['implements', 'supports', 'verifies']).optional(),
})
export type TaskDesignReference = z.infer<typeof TaskDesignReferenceSchema>

export const TaskSeedSchema = z.object({
  id: z.string().min(1),
  displayId: z.string().min(1),
  title: z.string().min(1),
  description: z.string(),
  groupId: z.string().min(1),
  featureIds: z.array(z.string()),
  sourceRequirementIds: z.array(z.string()),
  sourceCriterionIds: z.array(z.string()),
  prerequisiteTaskIds: z.array(z.string()),
  status: TaskImplementationStatusSchema.default('To do'),
  priority: TaskPrioritySchema.optional(),
  // R38.17 — explicit implementation phase and subfeature ownership. Optional
  // so legacy seeds/artifacts remain readable; the mock generator always emits
  // them, and selectors derive group-based phases for older tasks.
  phaseId: z.string().min(1).optional(),
  subfeatureIds: z.array(z.string()).optional(),
  // Carried from generation into the canonical artifact (see ImplementationTask).
  implementationScope: z.array(z.string()).optional(),
  verificationRequirements: z.array(z.string()).optional(),
  // R38.36 approved-screen references (UI tasks only). Optional so legacy
  // seeds and non-UI plans remain readable unchanged.
  designReferences: z.array(TaskDesignReferenceSchema).optional(),
})
export type TaskSeed = z.infer<typeof TaskSeedSchema>

export const TaskGenerationResultSchema = z.object({
  operationId: z.string().min(1),
  projectId: z.string().min(1),
  sourcePrdRevision: z.string().min(1),
  sourceAcRevision: z.string().min(1),
  sourceFeatureRevision: z.string(),
  sourceStackRevision: z.string(),
  // R38.36 committed Design version consumed at generation. Optional: absent
  // for non-UI projects and legacy results generated before Design existed.
  sourceDesignRevision: z.string().optional(),
  tasks: z.array(TaskSeedSchema),
  // R38.17 adaptive implementation phases. Optional for legacy results.
  phases: z.array(TaskPhaseSchema).optional(),
  generatedAt: z.string(),
})
export type TaskGenerationResult = z.infer<typeof TaskGenerationResultSchema>

// F16 — Task Workspace domain. F15 TaskSeed and TaskGenerationResult remain the
// generation contract; the records below are the canonical, editable artifact.
export const TaskReviewStateSchema = z.object({
  required: z.boolean(),
  reasons: z.array(z.string()),
  acknowledgedSourceRevision: z.string().nullable().optional(),
})
export type TaskReviewState = z.infer<typeof TaskReviewStateSchema>

export const TaskStatusUpdateSchema = z.object({
  source: z.enum(['manual', 'cli']),
  updatedAt: z.string(),
  eventId: z.string().optional(),
  /**
   * Concise agent-reported implementation/verification evidence attached by the
   * CLI. It is explicitly self-reported (`source: 'cli'`) and never treated as
   * an independently verified result.
   */
  evidence: z.string().max(2000).optional(),
  /** Explicit reason recorded when an agent blocks a task back to Not started. */
  blockedReason: z.string().max(500).optional(),
})
export type TaskStatusUpdate = z.infer<typeof TaskStatusUpdateSchema>

export const ImplementationTaskSchema = TaskSeedSchema.extend({
  projectId: z.string().min(1),
  // `description` inherits the F15 objective text. Scope and verification are
  // genuinely new planning fields, not aliases of existing ones.
  implementationScope: z.array(z.string()).default([]),
  verificationRequirements: z.array(z.string()).default([]),
  order: z.number().int(),
  reviewState: TaskReviewStateSchema,
  lastStatusUpdate: TaskStatusUpdateSchema.nullable().default(null),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
})
export type ImplementationTask = z.infer<typeof ImplementationTaskSchema>

export const TaskNodePositionSchema = z.object({ x: z.number(), y: z.number() })
export type TaskNodePosition = z.infer<typeof TaskNodePositionSchema>

export const TaskViewportSchema = z.object({
  x: z.number(),
  y: z.number(),
  zoom: z.number(),
})
export type TaskViewport = z.infer<typeof TaskViewportSchema>

// R39.1 — Build Workspace views. Canonical ids keep the existing Canvas and
// Kanban renderers (`canvas` → Map, `kanban` → Board); Phases replaces the
// standalone List. Legacy persisted `list` values normalize to `phases` at
// this boundary so older artifacts keep loading without regeneration.
export const TaskViewIdSchema = z.enum(['phases', 'canvas', 'kanban'])
export type TaskViewId = z.infer<typeof TaskViewIdSchema>

const TaskViewIdInputSchema = z.enum(['phases', 'canvas', 'list', 'kanban'])

/** Resolves any persisted/requested view id to a canonical Build view. */
export function normalizeTaskViewId(value: unknown): TaskViewId {
  if (value === 'canvas' || value === 'kanban') {
    return value
  }
  return 'phases'
}

export const TaskViewIdCompatSchema = TaskViewIdInputSchema.transform(normalizeTaskViewId)

export const TaskMessageSchema = z.object({
  id: z.string().min(1),
  role: z.enum(['user', 'assistant']),
  content: z.string(),
  createdAt: z.string(),
  selectedTaskIds: z.array(z.string()).default([]),
  proposalId: z.string().nullable().optional(),
  limited: z.boolean().default(false),
})
export type TaskMessage = z.infer<typeof TaskMessageSchema>

export const TaskConversationSchema = z.object({
  id: z.string().min(1),
  projectId: z.string().min(1),
  createdAt: z.string(),
  updatedAt: z.string(),
  messages: z.array(TaskMessageSchema),
})
export type TaskConversation = z.infer<typeof TaskConversationSchema>

export const TaskWorkspaceSourceSchema = z.object({
  prdRevision: z.string(),
  acRevision: z.string(),
  featureRevision: z.string(),
  stackRevision: z.string(),
  // R38.36 Design version the plan was generated against. Set only at
  // generation (never synced forward) so a later Design change stays
  // detectable; absent for non-UI and legacy plans.
  designRevision: z.string().optional(),
  generationOperationId: z.string().nullable().optional(),
  generatedAt: z.string().nullable().optional(),
})
export type TaskWorkspaceSource = z.infer<typeof TaskWorkspaceSourceSchema>

export const TaskVersionSourceSchema = z.enum(['generated', 'manual', 'ai-assisted', 'restored'])
export type TaskVersionSource = z.infer<typeof TaskVersionSourceSchema>

export const TaskVersionSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  source: TaskVersionSourceSchema,
  createdAt: z.string(),
  planRevision: z.string().min(1),
  tasks: z.array(ImplementationTaskSchema),
  positions: z.record(z.string(), TaskNodePositionSchema),
  // P10 canonical history fields. Optional so legacy browser versions remain
  // decodable; canonical versions always carry them.
  phases: z.array(TaskPhaseSchema).optional(),
  workspaceSource: TaskWorkspaceSourceSchema.optional(),
  restoredFromVersionId: z.string().optional(),
  sequence: z.number().int().positive().optional(),
})
export type TaskVersion = z.infer<typeof TaskVersionSchema>

export const TaskPlanChangeKindSchema = z.enum([
  'add',
  'modify',
  'remove',
  'replace',
  'add-dependency',
  'remove-dependency',
])
export type TaskPlanChangeKind = z.infer<typeof TaskPlanChangeKindSchema>

export const TaskPlanChangeSchema = z.object({
  id: z.string().min(1),
  kind: TaskPlanChangeKindSchema,
  targetTaskId: z.string().min(1),
  task: ImplementationTaskSchema.nullable().optional(),
  prerequisiteTaskId: z.string().optional(),
  dependentTaskId: z.string().optional(),
  field: z.string().optional(),
  before: z.string().optional(),
  after: z.string().optional(),
  description: z.string(),
})
export type TaskPlanChange = z.infer<typeof TaskPlanChangeSchema>

export const TaskProposalStatusSchema = z.enum([
  'ready',
  'outdated',
  'applying',
  'applied',
  'discarded',
  'apply-failed',
])
export type TaskProposalStatus = z.infer<typeof TaskProposalStatusSchema>

export const TaskPlanProposalSchema = z.object({
  id: z.string().min(1),
  projectId: z.string().min(1),
  target: z.literal('tasks').default('tasks'),
  artifactId: z.string().min(1),
  basePlanRevision: z.string().min(1),
  sourceRevisionFingerprint: z.string().min(1),
  instruction: z.string(),
  changes: z.array(TaskPlanChangeSchema),
  summary: z.object({
    added: z.number().int(),
    modified: z.number().int(),
    removed: z.number().int(),
    replaced: z.number().int(),
    dependencyChanges: z.number().int(),
  }),
  status: TaskProposalStatusSchema,
  createdAt: z.string(),
})
export type TaskPlanProposal = z.infer<typeof TaskPlanProposalSchema>

export const TaskProgressEventSchema = z.object({
  eventId: z.string().min(1),
  projectId: z.string().min(1),
  taskId: z.string().min(1),
  status: TaskImplementationStatusSchema,
  source: z.literal('cli'),
  occurredAt: z.string(),
  sequence: z.number().int().nonnegative().optional(),
})
export type TaskProgressEvent = z.infer<typeof TaskProgressEventSchema>

export const TaskCliStatusSchema = z.enum(['disconnected', 'connected', 'failed'])
export type TaskCliStatus = z.infer<typeof TaskCliStatusSchema>

export const TaskCliStateSchema = z.object({
  status: TaskCliStatusSchema,
  lastEventId: z.string().nullable(),
  lastSequence: z.number().int(),
  failureMessage: z.string().nullable(),
  incomingNotice: z
    .object({
      eventId: z.string(),
      taskId: z.string(),
      displayId: z.string(),
      title: z.string(),
      status: TaskImplementationStatusSchema,
    })
    .nullable(),
})
export type TaskCliState = z.infer<typeof TaskCliStateSchema>

/** Layout of the Build views that stored coordinates and viewports belong to. */
export const TASK_LAYOUT_VERSION = 2

export const TaskWorkspaceStateSchema = z.object({
  projectId: z.string().min(1),
  artifactId: z.string().min(1),
  planRevision: z.string().min(1),
  /** Increment when persisted graph coordinates need a one-time layout refresh. */
  layoutVersion: z.number().int().nonnegative().optional(),
  progressRevision: z.string().min(1),
  nextDisplayNumber: z.number().int(),
  tasks: z.array(ImplementationTaskSchema),
  // R38.17 explicit implementation phases; absent on legacy workspaces, where
  // selectors derive presentation phases from task groups.
  phases: z.array(TaskPhaseSchema).optional(),
  positions: z.record(z.string(), TaskNodePositionSchema),
  viewport: TaskViewportSchema,
  /** True after the user or fit-view has established a persisted viewport. */
  viewportInitialized: z.boolean().optional(),
  selectedTaskId: z.string().nullable(),
  activeView: TaskViewIdCompatSchema,
  kanbanOrder: z.record(TaskImplementationStatusSchema, z.array(z.string())),
  source: TaskWorkspaceSourceSchema,
  conversations: z.array(TaskConversationSchema),
  activeConversationId: z.string().nullable(),
  proposals: z.array(TaskPlanProposalSchema),
  versions: z.array(TaskVersionSchema),
  cli: TaskCliStateSchema,
  processedEventIds: z.array(z.string()),
  updatedAt: z.string(),
  // P10 canonical concurrency preconditions. Optional for legacy browser
  // workspaces; canonical server artifacts always include them.
  planWriteRevision: z.number().int().min(0).optional(),
  progressWriteRevision: z.number().int().min(0).optional(),
  layoutRevision: z.number().int().min(0).optional(),
})
export type TaskWorkspaceState = z.infer<typeof TaskWorkspaceStateSchema>

/**
 * Exact canonical source provenance captured when a Build plan is generated.
 * A composed project record is never authoritative; acceptance re-verifies
 * every revision against PostgreSQL.
 */
export const ProjectBuildSourceReferencesSchema = z.object({
  specificationDocumentId: z.string().min(1),
  specificationDocumentRevision: z.string().min(1),
  specificationMeaningfulRevision: z.string().min(1),
  specificationWriteRevision: z.number().int().min(0),
  acceptanceCriteriaDocumentId: z.string().min(1),
  acceptanceCriteriaRevision: z.string().min(1),
  acceptanceCriteriaWriteRevision: z.number().int().min(0),
  acceptanceCriteriaSourcePrdRevision: z.string().optional(),
  acceptanceCriteriaSourceMeaningfulPrdRevision: z.string().optional(),
  featureHierarchyRevision: z.string().min(1),
  techStackRevision: z.string(),
  designArtifactId: z.string().optional(),
  designVersionId: z.string().optional(),
  designContentRevision: z.string().optional(),
  designDirectionRevision: z.string().optional(),
})
export type ProjectBuildSourceReferences = z.infer<typeof ProjectBuildSourceReferencesSchema>

/**
 * Deferred browser-local Build metadata. Canonical plan content, progress,
 * layout and history live in PostgreSQL; only unaccepted assistant proposals,
 * conversations and the prototype CLI simulation remain in the overlay.
 */
export const TaskWorkspaceDeferredStateSchema = z.object({
  conversations: z.array(TaskConversationSchema).default([]),
  activeConversationId: z.string().nullable().default(null),
  proposals: z.array(TaskPlanProposalSchema).default([]),
  cli: TaskCliStateSchema.optional(),
  processedEventIds: z.array(z.string()).default([]),
})
export type TaskWorkspaceDeferredState = z.infer<typeof TaskWorkspaceDeferredStateSchema>

export const TASK_ARTIFACT_ID_PREFIX = 'tasks:'

/** Bounded user instruction accepted for Build generation. */
export const BUILD_MAX_INSTRUCTION_LENGTH = 2_000

export function createTaskArtifactId(projectId: string): string {
  return `${TASK_ARTIFACT_ID_PREFIX}${projectId}`
}
