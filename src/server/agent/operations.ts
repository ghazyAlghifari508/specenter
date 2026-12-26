import '@tanstack/react-start/server-only'
import { and, eq, isNull } from 'drizzle-orm'
import { getDatabase } from '@/db'
import * as schema from '@/db/schema'
import { parseStoredBuildPhases, parseStoredBuildTasks } from '@/server/projects/workspace-records'
import { loadTaskArtifact } from '@/server/projects/workspace-records'
import { parseStoredDesignScreens } from '@/server/projects/workspace-records'
import { parseStoredSpecContent } from '@/server/projects/workspace-records'
import { mutateBuildProgressRow } from '@/server/projects/build-store'
import { createServerLogger } from '@/server/logger'
import type { ProjectRow } from '@/server/projects/store'

const log = createServerLogger({ name: 'agent-operations' })

/**
 * Server-side mirror of the CLI wire contract (`packages/cli/src/contracts.ts`).
 * The client package is not part of the app build graph, so the shapes are
 * declared here and the Agent API route serializes exactly these fields.
 */
export type AgentArtifactPayload<T> = { projectId: string; revision: string; artifact: T }
export type AgentTaskSummary = {
  id: string
  displayId: string
  title: string
  description: string
  status: string
  priority: string | null
  phaseId: string | null
  featureIds: string[]
  sourceRequirementIds: string[]
  sourceCriterionIds: string[]
  prerequisiteTaskIds: string[]
  implementationScope: string[]
  verificationRequirements: string[]
  order: number
  reviewRequired: boolean
  reviewReasons: string[]
  lastStatusUpdate: {
    source: string
    updatedAt: string
    evidence?: string
    blockedReason?: string
  } | null
}
export type AgentTaskDetail = AgentTaskSummary & {
  projectId: string
  dependencies: { id: string; displayId: string; title: string; status: string }[]
  dependents: { id: string; displayId: string; title: string; status: string }[]
  eligible: boolean
  eligibilityReason: string | null
}
export type AgentTaskListPayload = {
  projectId: string
  planRevision: string
  progressRevision: string
  tasks: AgentTaskSummary[]
  phases: { id: string; title: string; order: number }[]
}
export type AgentNextTaskPayload = {
  projectId: string
  planRevision: string
  progressRevision: string
  task: AgentTaskDetail | null
  reason: string
}
export type AgentTaskMutationPayload = {
  projectId: string
  task: AgentTaskDetail
  planRevision: string
  progressRevision: string
  unchanged: boolean
}
export interface AgentProjectInfo {
  id: string
  name: string
  description: string
  planningStage: string
  lifecycle: string
  updatedAt: string
  artifacts: {
    discovery: { available: boolean; revision: string | null }
    techStack: { available: boolean; revision: string | null }
    featuresMap: { available: boolean; revision: string | null }
    spec: { available: boolean; revision: string | null }
    acceptanceCriteria: { available: boolean; revision: string | null }
    design: { available: boolean; revision: string | null; screenCount: number }
    build: { available: boolean; planRevision: string | null; progressRevision: string | null }
  }
}

/**
 * Agent API operations.
 *
 * Every operation is owner-scoped: the caller supplies a project id, and the
 * account identity comes only from the validated bearer session. No browser
 * value is trusted. All task mutations go through the existing canonical Build
 * store, so the Kanban Board and Build Canvas observe the same records and
 * progress revision.
 */

export type AgentFailure =
  | 'project_not_found'
  | 'access_denied'
  | 'task_not_found'
  | 'dependency_not_satisfied'
  | 'invalid_transition'
  | 'stale_artifact_revision'
  | 'concurrent_update_conflict'
  | 'invalid_request'
  | 'unavailable'

export class AgentOperationError extends Error {
  readonly code: AgentFailure
  readonly hint: string | undefined

  constructor(code: AgentFailure, message: string, hint?: string) {
    super(message)
    this.name = 'AgentOperationError'
    this.code = code
    this.hint = hint
  }
}

export interface AgentScope {
  accountId: string
}

async function loadOwnedProjectRow(accountId: string, projectId: string): Promise<ProjectRow> {
  const [row] = await getDatabase()
    .select()
    .from(schema.projects)
    .where(
      and(
        eq(schema.projects.id, projectId),
        eq(schema.projects.ownerId, accountId),
        isNull(schema.projects.deletedAt),
      ),
    )
    .limit(1)
  if (!row) {
    throw new AgentOperationError(
      'project_not_found',
      'No project matches this id for the authenticated account.',
      'Run `specenter project info` to confirm the bound project id.',
    )
  }
  return row
}

export async function getAgentProjectInfo(
  scope: AgentScope,
  projectId: string,
): Promise<AgentProjectInfo> {
  const row = await loadOwnedProjectRow(scope.accountId, projectId)
  const [spec] = await getDatabase()
    .select({ id: schema.prdDocuments.id, documentRevision: schema.prdDocuments.documentRevision })
    .from(schema.prdDocuments)
    .where(eq(schema.prdDocuments.projectId, projectId))
    .limit(1)
  const [ac] = await getDatabase()
    .select({ id: schema.acDocuments.id, revision: schema.acDocuments.revision })
    .from(schema.acDocuments)
    .where(eq(schema.acDocuments.projectId, projectId))
    .limit(1)
  const design = await loadDesignArtifact(projectId)
  const task = await loadTaskArtifact(projectId)

  return {
    id: row.id,
    name: row.name,
    description: row.description,
    planningStage: row.planningStage,
    lifecycle: row.lifecycle,
    updatedAt: row.updatedAt.toISOString(),
    artifacts: {
      discovery: {
        available: Boolean(row.confirmedDiscovery),
        revision: row.confirmedDiscovery
          ? (parseRevision(row.confirmedDiscovery, 'discoveryRevision') ?? null)
          : null,
      },
      techStack: {
        available: Boolean(row.techStackDraft),
        revision: row.techStackDraft
          ? (parseRevision(row.techStackDraft, 'stackRevision') ?? null)
          : null,
      },
      featuresMap: {
        available: Boolean(row.featureCanvasState),
        revision: row.featureCanvasState?.hierarchyRevision ?? null,
      },
      spec: { available: Boolean(spec), revision: spec?.documentRevision ?? null },
      acceptanceCriteria: { available: Boolean(ac), revision: ac?.revision ?? null },
      design: {
        available: Boolean(design),
        revision: design?.versionId ?? null,
        screenCount: design ? parseStoredDesignScreens(design.screens).length : 0,
      },
      build: {
        available: Boolean(task),
        planRevision: task?.planRevision ?? null,
        progressRevision: task?.progressRevision ?? null,
      },
    },
  }
}

function parseRevision(value: unknown, key: string): string | null {
  if (!value || typeof value !== 'object') return null
  const candidate = (value as Record<string, unknown>)[key]
  return typeof candidate === 'string' ? candidate : null
}

async function loadDesignArtifact(projectId: string) {
  const [row] = await getDatabase()
    .select()
    .from(schema.designArtifacts)
    .where(eq(schema.designArtifacts.projectId, projectId))
    .limit(1)
  return row ?? null
}

export async function getAgentSpec(
  scope: AgentScope,
  projectId: string,
): Promise<AgentArtifactPayload<{ contentType: string; content: unknown }>> {
  await loadOwnedProjectRow(scope.accountId, projectId)
  const [row] = await getDatabase()
    .select()
    .from(schema.prdDocuments)
    .where(eq(schema.prdDocuments.projectId, projectId))
    .limit(1)
  if (!row) {
    throw new AgentOperationError('invalid_request', 'This project has no committed Spec yet.')
  }
  const content = parseStoredSpecContent(row.content)
  return {
    projectId,
    revision: row.documentRevision,
    artifact: { contentType: 'json', content },
  }
}

export async function getAgentAcceptanceCriteria(
  scope: AgentScope,
  projectId: string,
): Promise<AgentArtifactPayload<{ revision: string; criteria: unknown[] }>> {
  await loadOwnedProjectRow(scope.accountId, projectId)
  const [row] = await getDatabase()
    .select()
    .from(schema.acDocuments)
    .where(eq(schema.acDocuments.projectId, projectId))
    .limit(1)
  if (!row) {
    throw new AgentOperationError(
      'invalid_request',
      'This project has no committed Acceptance Criteria yet.',
    )
  }
  return {
    projectId,
    revision: row.revision,
    artifact: { revision: row.revision, criteria: row.criteria },
  }
}

export async function getAgentDesign(
  scope: AgentScope,
  projectId: string,
): Promise<AgentArtifactPayload<{ direction: unknown; screens: { id: string; name: string }[] }>> {
  await loadOwnedProjectRow(scope.accountId, projectId)
  const artifact = await loadDesignArtifact(projectId)
  if (!artifact) {
    throw new AgentOperationError('invalid_request', 'This project has no committed Design yet.')
  }
  const screens = parseStoredDesignScreens(artifact.screens)
  const [direction] = await getDatabase()
    .select()
    .from(schema.designDirections)
    .where(eq(schema.designDirections.projectId, projectId))
    .limit(1)
  return {
    projectId,
    revision: artifact.versionId,
    artifact: {
      direction: direction?.direction ?? null,
      screens: screens.map((screen) => ({ id: screen.id, name: screen.name })),
    },
  }
}

export async function getAgentDesignScreen(
  scope: AgentScope,
  projectId: string,
  screenId: string,
): Promise<AgentArtifactPayload<{ id: string; name: string; html: string }>> {
  await loadOwnedProjectRow(scope.accountId, projectId)
  const artifact = await loadDesignArtifact(projectId)
  if (!artifact) {
    throw new AgentOperationError('invalid_request', 'This project has no committed Design yet.')
  }
  const screen = parseStoredDesignScreens(artifact.screens).find((item) => item.id === screenId)
  if (!screen) {
    throw new AgentOperationError('task_not_found', `No Design screen matches ${screenId}.`)
  }
  return {
    projectId,
    revision: artifact.versionId,
    artifact: { id: screen.id, name: screen.name, html: screen.html ?? '' },
  }
}

// ── Task lifecycle ─────────────────────────────────────────────────────

function toTaskSummary(task: ReturnType<typeof parseStoredBuildTasks>[number]): AgentTaskSummary {
  return {
    id: task.id,
    displayId: task.displayId,
    title: task.title,
    description: task.description,
    status: task.status,
    priority: task.priority ?? null,
    phaseId: task.phaseId ?? null,
    featureIds: [...task.featureIds],
    sourceRequirementIds: [...task.sourceRequirementIds],
    sourceCriterionIds: [...task.sourceCriterionIds],
    prerequisiteTaskIds: [...task.prerequisiteTaskIds],
    implementationScope: [...(task.implementationScope ?? [])],
    verificationRequirements: [...(task.verificationRequirements ?? [])],
    order: task.order,
    reviewRequired: task.reviewState.required,
    reviewReasons: [...task.reviewState.reasons],
    lastStatusUpdate: task.lastStatusUpdate
      ? {
          source: task.lastStatusUpdate.source,
          updatedAt: task.lastStatusUpdate.updatedAt,
          ...(task.lastStatusUpdate.evidence ? { evidence: task.lastStatusUpdate.evidence } : {}),
          ...(task.lastStatusUpdate.blockedReason
            ? { blockedReason: task.lastStatusUpdate.blockedReason }
            : {}),
        }
      : null,
  }
}

function unfinishedPrerequisites(
  tasks: ReturnType<typeof parseStoredBuildTasks>,
  taskId: string,
): string[] {
  const byId = new Map(tasks.map((task) => [task.id, task]))
  const task = byId.get(taskId)
  if (!task) return []
  return task.prerequisiteTaskIds.filter((id) => {
    const prerequisite = byId.get(id)
    return prerequisite !== undefined && prerequisite.status !== 'Done'
  })
}

function taskDetailFrom(
  tasks: ReturnType<typeof parseStoredBuildTasks>,
  taskId: string,
  projectId: string,
): AgentTaskDetail {
  const task = tasks.find((item) => item.id === taskId)
  if (!task) {
    throw new AgentOperationError(
      'task_not_found',
      `No task matches ${taskId}.`,
      'Run `specenter tasks list`.',
    )
  }
  const byId = new Map(tasks.map((item) => [item.id, item]))
  const summary = toTaskSummary(task)
  const unfinished = unfinishedPrerequisites(tasks, taskId)
  const eligible = task.status === 'To do' && unfinished.length === 0
  return {
    ...summary,
    projectId,
    dependencies: task.prerequisiteTaskIds.flatMap((id) => {
      const prerequisite = byId.get(id)
      return prerequisite
        ? [
            {
              id: prerequisite.id,
              displayId: prerequisite.displayId,
              title: prerequisite.title,
              status: prerequisite.status,
            },
          ]
        : []
    }),
    dependents: tasks
      .filter((item) => item.prerequisiteTaskIds.includes(taskId))
      .map((item) => ({
        id: item.id,
        displayId: item.displayId,
        title: item.title,
        status: item.status,
      })),
    eligible,
    eligibilityReason:
      task.status !== 'To do'
        ? `Task is already ${task.status}.`
        : unfinished.length > 0
          ? `Waiting on prerequisites: ${unfinished.map((id) => byId.get(id)?.displayId ?? id).join(', ')}`
          : null,
  }
}

async function loadTaskContext(scope: AgentScope, projectId: string) {
  const row = await loadOwnedProjectRow(scope.accountId, projectId)
  if (row.lifecycle === 'archived') {
    throw new AgentOperationError(
      'invalid_transition',
      'This project is archived; its Build plan cannot be changed.',
      'Restore the project in Specenter before running task commands.',
    )
  }
  const artifact = await loadTaskArtifact(projectId)
  if (!artifact) {
    throw new AgentOperationError(
      'invalid_request',
      'This project has no committed Build plan yet.',
      'Complete the Build generation step in Specenter first.',
    )
  }
  return {
    row,
    artifact,
    tasks: parseStoredBuildTasks(artifact.tasks),
    phases: parseStoredBuildPhases(artifact.phases),
  }
}

export async function listAgentTasks(
  scope: AgentScope,
  projectId: string,
): Promise<AgentTaskListPayload> {
  const { artifact, tasks, phases } = await loadTaskContext(scope, projectId)
  return {
    projectId,
    planRevision: artifact.planRevision,
    progressRevision: artifact.progressRevision,
    tasks: tasks.map(toTaskSummary),
    phases: phases.map((phase) => ({ id: phase.id, title: phase.title, order: phase.order })),
  }
}

export async function getAgentTask(
  scope: AgentScope,
  projectId: string,
  taskId: string,
): Promise<AgentArtifactPayload<AgentTaskDetail>> {
  const { artifact, tasks } = await loadTaskContext(scope, projectId)
  return {
    projectId,
    revision: artifact.progressRevision,
    artifact: taskDetailFrom(tasks, taskId, projectId),
  }
}

export async function getAgentNextTask(
  scope: AgentScope,
  projectId: string,
): Promise<AgentNextTaskPayload> {
  const { artifact, tasks } = await loadTaskContext(scope, projectId)
  // Dependency-aware: a task is eligible only when it is Not started and every
  // prerequisite is Done. Order follows the canonical task order.
  const ordered = [...tasks].sort((left, right) => left.order - right.order)
  const next = ordered.find(
    (task) => task.status === 'To do' && unfinishedPrerequisites(tasks, task.id).length === 0,
  )
  if (!next) {
    const inReview = ordered.find((task) => task.status === 'In review')
    return {
      projectId,
      planRevision: artifact.planRevision,
      progressRevision: artifact.progressRevision,
      task: null,
      reason: inReview
        ? `No eligible task. ${inReview.displayId} is waiting for review.`
        : 'No eligible task: every remaining task is blocked by an incomplete prerequisite.',
    }
  }
  return {
    projectId,
    planRevision: artifact.planRevision,
    progressRevision: artifact.progressRevision,
    task: taskDetailFrom(tasks, next.id, projectId),
    reason: 'Next eligible task with all prerequisites complete.',
  }
}

const ALLOWED_TRANSITIONS: Record<string, readonly string[]> = {
  'To do': ['In progress'],
  'In progress': ['In review', 'To do'],
  'In review': ['Done', 'In progress'],
  Done: ['In review'],
}

export interface AgentTaskMutationOptions {
  /** Concise agent-reported implementation/verification evidence. */
  evidence?: string
  /** The progress revision the agent based this command on. */
  expectedProgressRevision?: string | null
  /** The plan revision the agent based this command on. */
  expectedPlanRevision?: string | null
}

function normalizedEvidence(evidence: string | undefined): string | undefined {
  if (evidence === undefined) return undefined
  const trimmed = evidence.trim()
  if (trimmed.length === 0) return undefined
  if (trimmed.length > 2000) {
    throw new AgentOperationError(
      'invalid_request',
      'Evidence must be at most 2000 characters.',
      'Summarize the verification result instead of pasting raw logs.',
    )
  }
  return trimmed
}

function assertExpectedPlan(
  artifact: { planRevision: string },
  expectedPlanRevision: string | null | undefined,
): void {
  if (expectedPlanRevision && expectedPlanRevision !== artifact.planRevision) {
    throw new AgentOperationError(
      'stale_artifact_revision',
      `The task plan was replaced (now ${artifact.planRevision}); this command was based on ${expectedPlanRevision}.`,
      'Run `specenter tasks next` to reload the current plan, then re-check the task before continuing.',
    )
  }
}

function assertDependencyEligibility(
  tasks: ReturnType<typeof parseStoredBuildTasks>,
  task: ReturnType<typeof parseStoredBuildTasks>[number],
  fromStatus: string,
  toStatus: string,
): void {
  // Unfinished prerequisites block beginning the work, submitting it for
  // review, and completing it. Moving a task back (rework or block) is always
  // allowed so an agent can recover from a bad state.
  const forward =
    (fromStatus === 'To do' && toStatus === 'In progress') ||
    (fromStatus === 'In progress' && toStatus === 'In review') ||
    toStatus === 'Done'
  if (!forward) return
  const unfinished = unfinishedPrerequisites(tasks, task.id)
  if (unfinished.length === 0) return
  const byId = new Map(tasks.map((item) => [item.id, item]))
  throw new AgentOperationError(
    'dependency_not_satisfied',
    `${task.displayId} still has incomplete prerequisites.`,
    `Complete prerequisites first: ${unfinished.map((id) => byId.get(id)?.displayId ?? id).join(', ')}.`,
  )
}

async function mutateTaskStatus(
  scope: AgentScope,
  projectId: string,
  taskId: string,
  status: 'In progress' | 'In review' | 'Done',
  options: AgentTaskMutationOptions,
): Promise<AgentTaskMutationPayload> {
  const { artifact, tasks } = await loadTaskContext(scope, projectId)
  const task = tasks.find((item) => item.id === taskId)
  if (!task) {
    throw new AgentOperationError(
      'task_not_found',
      `No task matches ${taskId}.`,
      'Run `specenter tasks list`.',
    )
  }

  // A replaced task plan always invalidates the agent's snapshot, even for a
  // repeated command.
  assertExpectedPlan(artifact, options.expectedPlanRevision)

  const evidence = normalizedEvidence(options.evidence)

  // Idempotency: a repeated command that already reached the target status is
  // accepted without mutating the artifact or bumping the progress revision.
  if (task.status === status) {
    return {
      projectId,
      task: taskDetailFrom(tasks, taskId, projectId),
      planRevision: artifact.planRevision,
      progressRevision: artifact.progressRevision,
      unchanged: true,
    }
  }

  const currentStatus = task.status
  const allowed = ALLOWED_TRANSITIONS[currentStatus] ?? []
  if (!allowed.includes(status)) {
    throw new AgentOperationError(
      'invalid_transition',
      `Cannot move ${task.displayId} from "${currentStatus}" to "${status}".`,
      `Allowed transitions: ${allowed.join(', ') || 'none'}.`,
    )
  }

  assertDependencyEligibility(tasks, task, currentStatus, status)

  if (
    options.expectedProgressRevision &&
    options.expectedProgressRevision !== artifact.progressRevision
  ) {
    throw new AgentOperationError(
      'stale_artifact_revision',
      'The Build progress changed since this command read it.',
      'Re-run `specenter tasks get <task-id>` to refresh the revision.',
    )
  }

  const result = await mutateBuildProgressRow({
    kind: 'set-status',
    projectId,
    taskId,
    status,
    expectedProgressWriteRevision: artifact.progressWriteRevision,
    ownerId: scope.accountId,
    source: 'cli',
    ...(evidence ? { evidence } : {}),
    ...(status === 'Done' ? { acknowledgeWarning: false } : {}),
  })
  if (result.status === 'failed') {
    if (result.reason === 'stale') {
      throw new AgentOperationError(
        'concurrent_update_conflict',
        'Another update changed the Build progress while this command ran.',
        'Re-run the command; the latest state is authoritative.',
      )
    }
    if (result.reason === 'conflict') {
      throw new AgentOperationError(
        'dependency_not_satisfied',
        'The transition was rejected because a prerequisite is incomplete.',
      )
    }
    if (result.reason === 'archived') {
      throw new AgentOperationError('invalid_transition', 'This project is archived.')
    }
    if (result.reason === 'not-found') {
      throw new AgentOperationError('project_not_found', 'The project could not be found.')
    }
    throw new AgentOperationError(
      'invalid_transition',
      `The transition was rejected (${result.reason}).`,
    )
  }

  const updated = await loadTaskArtifact(projectId)
  if (!updated)
    throw new AgentOperationError('unavailable', 'The Build artifact could not be reloaded.')
  const updatedTasks = parseStoredBuildTasks(updated.tasks)
  log.info(
    { projectId, taskId, status, source: 'cli', evidence: evidence?.slice(0, 200) },
    'Agent task transition applied',
  )
  return {
    projectId,
    task: taskDetailFrom(updatedTasks, taskId, projectId),
    planRevision: updated.planRevision,
    progressRevision: updated.progressRevision,
    unchanged: result.status === 'unchanged',
  }
}

export function startAgentTask(
  scope: AgentScope,
  projectId: string,
  taskId: string,
  options: AgentTaskMutationOptions = {},
): Promise<AgentTaskMutationPayload> {
  return mutateTaskStatus(scope, projectId, taskId, 'In progress', options)
}

export function reviewAgentTask(
  scope: AgentScope,
  projectId: string,
  taskId: string,
  options: AgentTaskMutationOptions = {},
): Promise<AgentTaskMutationPayload> {
  return mutateTaskStatus(scope, projectId, taskId, 'In review', options)
}

export function completeAgentTask(
  scope: AgentScope,
  projectId: string,
  taskId: string,
  options: AgentTaskMutationOptions = {},
): Promise<AgentTaskMutationPayload> {
  return mutateTaskStatus(scope, projectId, taskId, 'Done', options)
}

/**
 * Marks a task blocked by returning it to Not started and recording the reason
 * on the canonical task record. Blocked information uses the established
 * Kanban columns (the task remains a "To do" card with an explicit reason).
 */
export async function blockAgentTask(
  scope: AgentScope,
  projectId: string,
  taskId: string,
  reason: string,
  options: { expectedProgressRevision?: string | null; expectedPlanRevision?: string | null } = {},
): Promise<AgentTaskMutationPayload> {
  const trimmed = reason.trim()
  if (trimmed.length < 3) {
    throw new AgentOperationError(
      'invalid_request',
      'A block reason of at least 3 characters is required.',
    )
  }
  if (trimmed.length > 500) {
    throw new AgentOperationError(
      'invalid_request',
      'A block reason must be at most 500 characters.',
    )
  }
  const { artifact, tasks } = await loadTaskContext(scope, projectId)
  const task = tasks.find((item) => item.id === taskId)
  if (!task) {
    throw new AgentOperationError('task_not_found', `No task matches ${taskId}.`)
  }
  assertExpectedPlan(artifact, options.expectedPlanRevision)
  if (task.status === 'To do') {
    return {
      projectId,
      task: taskDetailFrom(tasks, taskId, projectId),
      planRevision: artifact.planRevision,
      progressRevision: artifact.progressRevision,
      unchanged: true,
    }
  }
  if (
    options.expectedProgressRevision &&
    options.expectedProgressRevision !== artifact.progressRevision
  ) {
    throw new AgentOperationError(
      'stale_artifact_revision',
      'The Build progress changed since this command read it.',
      'Re-run `specenter tasks get <task-id>` to refresh the revision.',
    )
  }
  const result = await mutateBuildProgressRow({
    kind: 'set-status',
    projectId,
    taskId,
    status: 'To do',
    expectedProgressWriteRevision: artifact.progressWriteRevision,
    ownerId: scope.accountId,
    source: 'cli',
    blockedReason: trimmed,
  })
  if (result.status === 'failed') {
    throw new AgentOperationError(
      result.reason === 'stale' ? 'concurrent_update_conflict' : 'invalid_transition',
      `Could not mark ${task.displayId} blocked (${result.reason}).`,
    )
  }
  const updated = await loadTaskArtifact(projectId)
  const updatedTasks = updated ? parseStoredBuildTasks(updated.tasks) : tasks
  log.warn({ projectId, taskId, reason: trimmed.slice(0, 200) }, 'Agent task blocked')
  return {
    projectId,
    task: taskDetailFrom(updatedTasks, taskId, projectId),
    planRevision: updated?.planRevision ?? artifact.planRevision,
    progressRevision: updated?.progressRevision ?? artifact.progressRevision,
    unchanged: result.status === 'unchanged',
  }
}
