import '@tanstack/react-start/server-only'
import { and, asc, eq, sql } from 'drizzle-orm'
import { getDatabase, type SpecenterDatabase } from '@/db'
import * as schema from '@/db/schema'
import { MAX_CANVAS_ZOOM, MIN_CANVAS_ZOOM } from '@/features/feature-canvas/domain/hierarchy-schema'
import { runTaskDagreLayout } from '@/features/tasks/canvas/dagre-layout'
import { extractTocHeadings } from '@/features/prd/domain/document-identity'
import {
  bumpTaskProgressRevision,
  computeBuildSourceFingerprint,
  rebuildKanbanOrder,
} from '@/features/tasks/domain/content-revision'
import {
  validateCanonicalBuildTasks,
  type BuildPlanValidationSource,
} from '@/features/tasks/domain/generation/build-plan'
import { findMisplacedBuildTasks } from '@/features/tasks/domain/generation/feature-tasks'
import { resolveBuildScope } from '@/features/tasks/domain/generation/provisional-plan'
import {
  acknowledgeTaskReview,
  addTask,
  applyProposalChanges,
  deleteTask,
  duplicateTask,
  setTaskPrerequisites,
  setTaskStatus,
  splitTask,
  updateTask,
  type TaskCommandResult,
} from '@/features/tasks/domain/task-commands'
import { restoreTaskVersion } from '@/features/tasks/domain/task-history'
import { getTaskPhases } from '@/features/tasks/domain/task-selectors'
import { AiOperationResultPayloadSchema, BuildGenerationExecutableInputSchema } from '@/schemas/ai'
import type {
  AcceptBuildGenerationInput,
  ApplyBuildProposalInput,
  CreateBuildVersionInput,
  RestoreBuildVersionInput,
  SaveBuildLayoutInput,
} from '@/schemas/build'
import type { BuildPlanMutationInput, BuildProgressMutationInput } from '@/schemas/build'
import {
  TaskPlanProposalSchema,
  TaskWorkspaceStateSchema,
  type ImplementationTask,
  type TaskWorkspaceState,
} from '@/schemas/task'
import { resolveDesignApplicability } from '@/features/projects/domain/artifact-availability'
import { createServerLogger } from '@/server/logger'
import { lockOwnedProjectRow } from './planning-store'
import {
  composeTaskWorkspace,
  deriveCurrentBuildSource,
  parseStoredBuildPhases,
  parseStoredBuildPositions,
  parseStoredBuildSourceReferences,
  parseStoredBuildTasks,
  parseStoredBuildViewport,
  parseStoredDesignScreens,
  parseStoredSpecContent,
  toTaskVersion,
  type AcDocumentRow,
  type DesignArtifactRow,
  type PrdDocumentRow,
  type TaskArtifactRow,
  type TaskVersionRow,
} from './workspace-records'
import type { ProjectMutationFailureReason, ProjectRow } from './store'

const log = createServerLogger({ name: 'build-store' })

type Transaction = Parameters<Parameters<SpecenterDatabase['transaction']>[0]>[0]

export type BuildStoreResult =
  | { status: 'updated'; row: ProjectRow }
  | { status: 'unchanged'; row: ProjectRow }
  | { status: 'failed'; reason: ProjectMutationFailureReason; detail?: string }

function failed(reason: ProjectMutationFailureReason, detail?: string): BuildStoreResult {
  return { status: 'failed', reason, ...(detail ? { detail } : {}) }
}

const TASK_STATUSES = ['To do', 'In progress', 'In review', 'Done'] as const

const MAX_POSITION_COORDINATE = 2_000_000
const MAX_VIEWPORT_PAN = 10_000_000

async function lockTaskArtifact(
  tx: Transaction,
  projectId: string,
): Promise<TaskArtifactRow | null> {
  const [row] = await tx
    .select()
    .from(schema.taskArtifacts)
    .where(eq(schema.taskArtifacts.projectId, projectId))
    .limit(1)
    .for('update')
  return row ?? null
}

async function lockSpecDocument(
  tx: Transaction,
  projectId: string,
): Promise<PrdDocumentRow | null> {
  const [row] = await tx
    .select()
    .from(schema.prdDocuments)
    .where(eq(schema.prdDocuments.projectId, projectId))
    .limit(1)
    .for('update')
  return row ?? null
}

async function lockAcDocument(tx: Transaction, projectId: string): Promise<AcDocumentRow | null> {
  const [row] = await tx
    .select()
    .from(schema.acDocuments)
    .where(eq(schema.acDocuments.projectId, projectId))
    .limit(1)
    .for('update')
  return row ?? null
}

async function lockDesignArtifact(
  tx: Transaction,
  projectId: string,
): Promise<DesignArtifactRow | null> {
  const [row] = await tx
    .select()
    .from(schema.designArtifacts)
    .where(eq(schema.designArtifacts.projectId, projectId))
    .limit(1)
    .for('update')
  return row ?? null
}

async function touchProject(tx: Transaction, projectId: string): Promise<ProjectRow | null> {
  const [row] = await tx
    .update(schema.projects)
    .set({ revision: sql`${schema.projects.revision} + 1`, updatedAt: new Date() })
    .where(eq(schema.projects.id, projectId))
    .returning()
  return row ?? null
}

async function latestTaskVersion(
  tx: Transaction,
  artifactId: string,
): Promise<TaskVersionRow | null> {
  const [row] = await tx
    .select()
    .from(schema.taskVersions)
    .where(eq(schema.taskVersions.artifactId, artifactId))
    .orderBy(sql`${schema.taskVersions.sequence} desc`)
    .limit(1)
  return row ?? null
}

async function nextTaskVersionSequence(tx: Transaction, artifactId: string): Promise<number> {
  const [row] = await tx
    .select({ max: sql<number>`coalesce(max(${schema.taskVersions.sequence}), 0)::int` })
    .from(schema.taskVersions)
    .where(eq(schema.taskVersions.artifactId, artifactId))
  return (row?.max ?? 0) + 1
}

function workspaceFromArtifact(artifact: TaskArtifactRow): TaskWorkspaceState {
  return composeTaskWorkspace(artifact, [])
}

/**
 * Canonical reference sets used to validate task references after every
 * mutation. Read inside the same transaction as the artifact write.
 */
async function loadBuildReferenceSource(
  tx: Transaction,
  row: ProjectRow,
  designArtifact: DesignArtifactRow | null,
): Promise<BuildPlanValidationSource> {
  const [spec] = await tx
    .select()
    .from(schema.prdDocuments)
    .where(eq(schema.prdDocuments.projectId, row.id))
    .limit(1)
  const [ac] = await tx
    .select()
    .from(schema.acDocuments)
    .where(eq(schema.acDocuments.projectId, row.id))
    .limit(1)
  const requirements = spec
    ? extractTocHeadings(parseStoredSpecContent(spec.content)).map((heading) => ({
        id: heading.sectionId,
        text: heading.text,
      }))
    : []
  const screens = designArtifact
    ? parseStoredDesignScreens(designArtifact.screens).map((screen) => ({
        id: screen.id,
        name: screen.name,
        featureIds: screen.featureIds,
        acceptanceCriterionIds: screen.acceptanceCriterionIds,
      }))
    : []
  return {
    projectId: row.id,
    featureNodes: row.featureCanvasState?.nodes ?? [],
    requirements,
    criteria: ac?.criteria ?? [],
    designScreens: screens,
    ...(designArtifact ? { designVersionId: designArtifact.versionId } : {}),
  }
}

function assertValidWorkspace(
  next: TaskWorkspaceState,
  referenceSource: BuildPlanValidationSource,
): string[] {
  const errors = validateCanonicalBuildTasks(next.tasks, getTaskPhases(next), referenceSource)
  // The workspace identity itself must stay coherent.
  if (next.projectId !== referenceSource.projectId) {
    errors.push('The Build workspace belongs to another project.')
  }
  const parsed = TaskWorkspaceStateSchema.safeParse(next)
  if (!parsed.success) {
    errors.push('The resulting Build workspace is invalid.')
  }
  return errors
}

interface ArtifactWriteResponsibilities {
  plan?: boolean
  progress?: boolean
  layout?: boolean
}

async function updateArtifactFromWorkspace(
  tx: Transaction,
  artifact: TaskArtifactRow,
  next: TaskWorkspaceState,
  responsibilities: ArtifactWriteResponsibilities,
): Promise<TaskArtifactRow | null> {
  const [updated] = await tx
    .update(schema.taskArtifacts)
    .set({
      ...(responsibilities.plan
        ? {
            tasks: next.tasks,
            phases: getTaskPhases(next),
            nextDisplayNumber: next.nextDisplayNumber,
            planRevision: next.planRevision,
            planWriteRevision: sql`${schema.taskArtifacts.planWriteRevision} + 1`,
          }
        : {}),
      ...(responsibilities.progress
        ? {
            // Status and provenance live on the task rows; the plan content is
            // merged from the locked current artifact, never client-supplied.
            tasks: next.tasks,
            progressRevision: next.progressRevision,
            kanbanOrder: next.kanbanOrder,
            progressWriteRevision: sql`${schema.taskArtifacts.progressWriteRevision} + 1`,
          }
        : {}),
      ...(responsibilities.layout
        ? {
            positions: next.positions,
            viewport: next.viewport,
            viewportInitialized: next.viewportInitialized ?? false,
            activeView: next.activeView,
            selectedTaskId: next.selectedTaskId,
            layoutRevision: sql`${schema.taskArtifacts.layoutRevision} + 1`,
          }
        : {}),
      updatedAt: new Date(),
    })
    .where(eq(schema.taskArtifacts.id, artifact.id))
    .returning()
  return updated ?? null
}

async function archiveCurrentPlan(
  tx: Transaction,
  artifact: TaskArtifactRow,
  source: 'manual' | 'ai-assisted',
  title?: string,
): Promise<void> {
  const latest = await latestTaskVersion(tx, artifact.id)
  if (latest && latest.planRevision === artifact.planRevision) return
  const sequence = await nextTaskVersionSequence(tx, artifact.id)
  await tx.insert(schema.taskVersions).values({
    projectId: artifact.projectId,
    artifactId: artifact.id,
    sequence,
    planRevision: artifact.planRevision,
    tasks: parseStoredBuildTasks(artifact.tasks),
    phases: parseStoredBuildPhases(artifact.phases),
    positions: parseStoredBuildPositions(artifact.positions),
    sourceReferences: parseStoredBuildSourceReferences(artifact.sourceReferences),
    source: latest ? source : 'generated',
    title: title ?? (latest ? `Version ${sequence}` : 'Initial version'),
  })
}

// ── Accepted generation ─────────────────────────────────────────────────

/**
 * Server-authoritative Build acceptance.
 *
 * A successful stored durable operation is the only plan authority. The
 * current artifact, its initial layout, initial progress state and the initial
 * immutable generated version commit in one owner-scoped transaction.
 * Duplicate acceptance returns current state (including later edits).
 */
export async function acceptBuildGenerationRow(
  input: AcceptBuildGenerationInput & { ownerId: string },
): Promise<BuildStoreResult> {
  return getDatabase().transaction(async (tx) => {
    const row = await lockOwnedProjectRow(tx, input.ownerId, input.projectId)
    if (!row) return failed('not-found')
    if (row.lifecycle === 'archived') return failed('archived')
    if (row.planningStage !== 'workspace') return failed('invalid-transition')

    const [operation] = await tx
      .select()
      .from(schema.executionOperations)
      .where(
        and(
          eq(schema.executionOperations.id, input.operationId),
          eq(schema.executionOperations.accountId, input.ownerId),
          eq(schema.executionOperations.projectId, input.projectId),
          eq(schema.executionOperations.operationType, 'build.generate-plan'),
          eq(schema.executionOperations.executionMode, 'worker'),
          eq(schema.executionOperations.status, 'succeeded'),
        ),
      )
      .limit(1)
      .for('share')
    if (!operation) return failed('invalid')
    const stored = AiOperationResultPayloadSchema.safeParse(operation.result)
    if (
      !stored.success ||
      stored.data.operationType !== 'build.generate-plan' ||
      stored.data.result.projectId !== row.id
    ) {
      return failed('invalid')
    }
    const payload = stored.data.result

    // Lock order: project -> Spec -> AC -> Design where required -> Build.
    const spec = await lockSpecDocument(tx, input.projectId)
    if (!spec) return failed('invalid-transition')
    const ac = await lockAcDocument(tx, input.projectId)
    if (!ac) return failed('invalid-transition')
    const designApplicable = resolveDesignApplicability(row) === 'applicable'
    const designArtifact = designApplicable ? await lockDesignArtifact(tx, input.projectId) : null
    const artifact = await lockTaskArtifact(tx, input.projectId)

    if (artifact) {
      const [acceptedVersion] = await tx
        .select({ id: schema.taskVersions.id })
        .from(schema.taskVersions)
        .where(
          and(
            eq(schema.taskVersions.artifactId, artifact.id),
            eq(schema.taskVersions.operationId, input.operationId),
          ),
        )
        .limit(1)
      if (acceptedVersion) return { status: 'unchanged', row }
      // No regenerate-all workflow exists: a new generation never overwrites
      // an existing accepted Build plan.
      return failed('conflict')
    }
    if (
      input.expectedProjectRevision !== undefined &&
      input.expectedProjectRevision !== row.revision
    ) {
      return failed('stale', 'projectRevision')
    }

    const parsedInput = BuildGenerationExecutableInputSchema.safeParse(operation.executableInput)
    if (!parsedInput.success) return failed('invalid')
    const expected = parsedInput.data
    const currentSource = deriveCurrentBuildSource({
      specDocument: spec,
      acDocument: ac,
      project: row,
      designArtifact,
    })
    const drift: string[] = []
    if (expected.projectId !== row.id) drift.push('projectId')
    if (expected.expectedProjectRevision !== row.revision) drift.push('projectRevision')
    if (expected.expectedSpecDocumentId !== spec.id) drift.push('specDocumentId')
    if (expected.expectedSpecDocumentRevision !== spec.documentRevision) {
      drift.push('specDocumentRevision')
    }
    if (expected.expectedSpecMeaningfulRevision !== spec.meaningfulRevision) {
      drift.push('specMeaningfulRevision')
    }
    if (expected.expectedSpecWriteRevision !== spec.writeRevision) drift.push('specWriteRevision')
    if (expected.expectedAcDocumentId !== ac.id) drift.push('acDocumentId')
    if (expected.expectedAcRevision !== ac.revision) drift.push('acRevision')
    if (expected.expectedAcWriteRevision !== ac.writeRevision) drift.push('acWriteRevision')
    if (expected.expectedAcSourcePrdRevision !== (ac.sourcePrdRevision ?? '')) {
      drift.push('acSourcePrdRevision')
    }
    if (expected.expectedAcSourceMeaningfulPrdRevision !== (ac.sourceMeaningfulPrdRevision ?? '')) {
      drift.push('acSourceMeaningfulPrdRevision')
    }
    if (expected.expectedFeatureHierarchyRevision !== currentSource.featureRevision) {
      drift.push('featureHierarchyRevision')
    }
    if (expected.expectedStackRevision !== currentSource.stackRevision) {
      drift.push('stackRevision')
    }
    if (expected.expectedDesignArtifactId !== designArtifact?.id) drift.push('designArtifactId')
    if (expected.expectedDesignVersionId !== currentSource.designRevision) {
      drift.push('designVersionId')
    }
    if (
      designArtifact
        ? expected.expectedDesignContentRevision !== designArtifact.contentRevision
        : expected.expectedDesignContentRevision !== undefined
    ) {
      drift.push('designContentRevision')
    }
    if (drift.length > 0) return failed('stale', drift.join(','))
    const references = parseStoredBuildSourceReferences(payload.sourceReferences)
    if (
      references.specificationDocumentId !== spec.id ||
      references.specificationDocumentRevision !== spec.documentRevision ||
      references.specificationMeaningfulRevision !== spec.meaningfulRevision ||
      references.specificationWriteRevision !== spec.writeRevision ||
      references.acceptanceCriteriaDocumentId !== ac.id ||
      references.acceptanceCriteriaRevision !== ac.revision ||
      references.acceptanceCriteriaWriteRevision !== ac.writeRevision ||
      references.acceptanceCriteriaSourcePrdRevision !== (ac.sourcePrdRevision ?? undefined) ||
      references.acceptanceCriteriaSourceMeaningfulPrdRevision !==
        (ac.sourceMeaningfulPrdRevision ?? undefined) ||
      references.featureHierarchyRevision !== currentSource.featureRevision ||
      references.techStackRevision !== currentSource.stackRevision ||
      references.designArtifactId !== designArtifact?.id ||
      references.designVersionId !== currentSource.designRevision
    ) {
      return failed('stale', 'sourceReferences')
    }

    const phases = parseStoredBuildPhases(payload.phases)
    const tasks = parseStoredBuildTasks(payload.tasks)
    const highestDisplayNumber = tasks.reduce((max, task) => {
      const parsed = Number.parseInt(task.displayId.replace(/\D/g, ''), 10)
      return Number.isFinite(parsed) ? Math.max(max, parsed) : max
    }, 0)
    if (payload.nextDisplayNumber <= highestDisplayNumber) return failed('invalid')
    const referenceSource = await loadBuildReferenceSource(tx, row, designArtifact)
    // A generated plan has one hierarchy, the confirmed Scope: every task belongs
    // to exactly one of its features or subfeatures.
    const scope = resolveBuildScope(row.featureCanvasState?.nodes ?? [])
    const errors = [
      ...findMisplacedBuildTasks(tasks, scope.features).map(
        (task) => `Task ${task.displayId} has no valid parent.`,
      ),
      ...validateCanonicalBuildTasks(tasks, phases, referenceSource),
    ]
    if (errors.length > 0) {
      log.warn({ projectId: row.id, errors }, 'Rejected accepted Build plan')
      return failed('invalid')
    }

    const planRevision = 'plan-1'
    const progressRevision = 'progress-1'
    const initialLayout = runTaskDagreLayout(tasks, row.id)
    const positions = initialLayout.ok ? initialLayout.positions : {}
    const kanbanOrder = rebuildKanbanOrder(tasks)
    const now = new Date()
    const [inserted] = await tx
      .insert(schema.taskArtifacts)
      .values({
        projectId: row.id,
        planRevision,
        planWriteRevision: 1,
        progressRevision,
        progressWriteRevision: 1,
        layoutRevision: 1,
        nextDisplayNumber: payload.nextDisplayNumber,
        tasks,
        phases,
        kanbanOrder,
        positions,
        viewport: { x: 0, y: 0, zoom: 1 },
        viewportInitialized: false,
        activeView: 'phases',
        selectedTaskId: null,
        sourceReferences: references,
        createdAt: now,
        updatedAt: now,
      })
      .returning()
    if (!inserted) return failed('invalid')
    await tx.insert(schema.taskVersions).values({
      projectId: row.id,
      artifactId: inserted.id,
      sequence: 1,
      planRevision,
      tasks,
      phases,
      positions,
      sourceReferences: references,
      source: 'generated',
      title: 'Initial build plan',
      operationId: input.operationId,
      createdAt: now,
    })
    const project = await touchProject(tx, input.projectId)
    if (!project) return failed('stale')
    log.info(
      { projectId: row.id, operationId: input.operationId, taskCount: tasks.length },
      'Build plan accepted',
    )
    return { status: 'updated', row: project }
  })
}

// ── Plan mutations ──────────────────────────────────────────────────────

export async function mutateBuildPlanRow(
  input: BuildPlanMutationInput & { ownerId: string },
): Promise<BuildStoreResult> {
  return getDatabase().transaction(async (tx) => {
    const row = await lockOwnedProjectRow(tx, input.ownerId, input.projectId)
    if (!row) return failed('not-found')
    if (row.lifecycle === 'archived') return failed('archived')
    if (row.planningStage !== 'workspace') return failed('invalid-transition')
    const artifact = await lockTaskArtifact(tx, input.projectId)
    if (!artifact) return failed('not-found')
    if (artifact.planWriteRevision !== input.expectedPlanWriteRevision) return failed('stale')

    const current = workspaceFromArtifact(artifact)
    let command: TaskCommandResult
    switch (input.kind) {
      case 'update-task': {
        const patch = input.patch
        command = updateTask(current, input.taskId, {
          ...(patch.title !== undefined ? { title: patch.title } : {}),
          ...(patch.description !== undefined ? { description: patch.description } : {}),
          ...(patch.phaseId !== undefined ? { phaseId: patch.phaseId } : {}),
          ...(patch.featureIds !== undefined ? { featureIds: patch.featureIds } : {}),
          ...(patch.subfeatureIds !== undefined ? { subfeatureIds: patch.subfeatureIds } : {}),
          ...(patch.sourceRequirementIds !== undefined
            ? { sourceRequirementIds: patch.sourceRequirementIds }
            : {}),
          ...(patch.sourceCriterionIds !== undefined
            ? { sourceCriterionIds: patch.sourceCriterionIds }
            : {}),
          ...(patch.implementationScope !== undefined
            ? { implementationScope: patch.implementationScope }
            : {}),
          ...(patch.verificationRequirements !== undefined
            ? { verificationRequirements: patch.verificationRequirements }
            : {}),
        })
        if (command.changed && patch.priority !== undefined) {
          command = {
            ...command,
            state: {
              ...command.state,
              tasks: command.state.tasks.map((task) =>
                task.id === input.taskId ? { ...task, priority: patch.priority } : task,
              ),
            },
          }
        }
        break
      }
      case 'add-task':
        command = addTask(current, input.draft)
        break
      case 'remove-task':
        command = deleteTask(current, input.taskId)
        break
      case 'duplicate-task':
        command = duplicateTask(current, input.taskId)
        break
      case 'split-task':
        command = splitTask(current, input.taskId, input.replacements, undefined, input.arrangement)
        break
      case 'set-dependencies':
        command = setTaskPrerequisites(current, input.taskId, input.prerequisiteTaskIds)
        break
      case 'acknowledge-review': {
        if (input.taskId) {
          command = acknowledgeTaskReview(current, input.taskId)
          break
        }
        const source = await loadCurrentSourceForAcknowledgment(tx, row)
        const [updated] = await tx
          .update(schema.taskArtifacts)
          .set({
            reviewAcknowledgedRevision: computeBuildSourceFingerprint(source),
            updatedAt: new Date(),
          })
          .where(eq(schema.taskArtifacts.id, artifact.id))
          .returning()
        return updated ? { status: 'updated', row } : failed('stale')
      }
    }
    if (command.warning) return failed('conflict')
    if (command.error) return failed('invalid')
    if (!command.changed) return { status: 'unchanged', row }

    const next = command.state
    const membershipChanged =
      next.tasks.length !== current.tasks.length ||
      next.tasks.some((task) => !current.tasks.some((item) => item.id === task.id))
    if (membershipChanged) {
      next.progressRevision = bumpTaskProgressRevision(next.progressRevision)
      next.kanbanOrder = rebuildKanbanOrder(next.tasks, next.kanbanOrder)
    }
    const designArtifact = await tx
      .select()
      .from(schema.designArtifacts)
      .where(eq(schema.designArtifacts.projectId, input.projectId))
      .limit(1)
      .then((rows) => rows[0] ?? null)
    const referenceSource = await loadBuildReferenceSource(tx, row, designArtifact)
    const errors = assertValidWorkspace(next, referenceSource)
    if (errors.length > 0) return failed('invalid')

    const updated = await updateArtifactFromWorkspace(tx, artifact, next, {
      plan: true,
      ...(membershipChanged ? { progress: true, layout: true } : {}),
    })
    if (!updated) return failed('stale')
    const project = await touchProject(tx, input.projectId)
    return project ? { status: 'updated', row: project } : failed('stale')
  })
}

async function loadCurrentSourceForAcknowledgment(
  tx: Transaction,
  row: ProjectRow,
): Promise<TaskWorkspaceState['source']> {
  const [spec] = await tx
    .select()
    .from(schema.prdDocuments)
    .where(eq(schema.prdDocuments.projectId, row.id))
    .limit(1)
  const [ac] = await tx
    .select()
    .from(schema.acDocuments)
    .where(eq(schema.acDocuments.projectId, row.id))
    .limit(1)
  const [design] = await tx
    .select()
    .from(schema.designArtifacts)
    .where(eq(schema.designArtifacts.projectId, row.id))
    .limit(1)
  return deriveCurrentBuildSource({
    specDocument: spec ?? null,
    acDocument: ac ?? null,
    project: row,
    designArtifact: design ?? null,
  })
}

// ── Progress mutations ─────────────────────────────────────────────────

export interface AgentProgressProvenance {
  /** Marks the transition as agent-originated (CLI) rather than manual UI. */
  source?: 'manual' | 'cli'
  evidence?: string
  blockedReason?: string
}

export async function mutateBuildProgressRow(
  input: BuildProgressMutationInput & { ownerId: string } & AgentProgressProvenance,
): Promise<BuildStoreResult> {
  return getDatabase().transaction(async (tx) => {
    const row = await lockOwnedProjectRow(tx, input.ownerId, input.projectId)
    if (!row) return failed('not-found')
    if (row.lifecycle === 'archived') return failed('archived')
    if (row.planningStage !== 'workspace') return failed('invalid-transition')
    const artifact = await lockTaskArtifact(tx, input.projectId)
    if (!artifact) return failed('not-found')
    if (artifact.progressWriteRevision !== input.expectedProgressWriteRevision) {
      return failed('stale')
    }
    const current = workspaceFromArtifact(artifact)
    let next: TaskWorkspaceState
    if (input.kind === 'set-status') {
      const nowIso = new Date().toISOString()
      const command = setTaskStatus(
        current,
        input.taskId,
        input.status,
        {
          source: input.source ?? 'manual',
          ...(input.acknowledgeWarning ? { acknowledgeWarning: true } : {}),
          ...(input.evidence ? { evidence: input.evidence } : {}),
          ...(input.blockedReason ? { blockedReason: input.blockedReason } : {}),
        },
        nowIso,
      )
      // An acknowledged warning accompanies an applied change; only an
      // unacknowledged one refuses it.
      if (command.warning && !command.changed) return failed('conflict')
      if (command.error) return failed('invalid')
      if (!command.changed) return { status: 'unchanged', row }
      next = command.state
    } else {
      const order = canonicalizeKanbanOrder(current.tasks, input.kanbanOrder)
      if (!order) return failed('invalid')
      next = {
        ...current,
        kanbanOrder: order,
        progressRevision: bumpTaskProgressRevision(current.progressRevision),
        updatedAt: new Date().toISOString(),
      }
    }
    const updated = await updateArtifactFromWorkspace(tx, artifact, next, { progress: true })
    return updated ? { status: 'updated', row } : failed('stale')
  })
}

function canonicalizeKanbanOrder(
  tasks: readonly ImplementationTask[],
  input: Readonly<Record<string, readonly string[]>>,
): TaskWorkspaceState['kanbanOrder'] | null {
  const byId = new Map(tasks.map((task) => [task.id, task]))
  const seen = new Set<string>()
  const order: TaskWorkspaceState['kanbanOrder'] = {
    'To do': [],
    'In progress': [],
    'In review': [],
    Done: [],
  }
  for (const status of TASK_STATUSES) {
    for (const id of input[status] ?? []) {
      const task = byId.get(id)
      if (!task || task.status !== status || seen.has(id)) return null
      seen.add(id)
      order[status].push(id)
    }
  }
  for (const task of [...tasks].sort((left, right) => left.order - right.order)) {
    if (!seen.has(task.id)) order[task.status].push(task.id)
  }
  return order
}

// ── Layout mutations ───────────────────────────────────────────────────

export async function saveBuildLayoutRow(
  input: SaveBuildLayoutInput & { ownerId: string },
): Promise<BuildStoreResult> {
  return getDatabase().transaction(async (tx) => {
    const row = await lockOwnedProjectRow(tx, input.ownerId, input.projectId)
    if (!row) return failed('not-found')
    if (row.lifecycle === 'archived') return failed('archived')
    if (row.planningStage !== 'workspace') return failed('invalid-transition')
    const artifact = await lockTaskArtifact(tx, input.projectId)
    if (!artifact) return failed('not-found')
    if (artifact.layoutRevision !== input.expectedLayoutRevision) return failed('stale')

    const tasks = parseStoredBuildTasks(artifact.tasks)
    const taskIds = new Set(tasks.map((task) => task.id))
    const currentPositions = parseStoredBuildPositions(artifact.positions)
    let positions = currentPositions
    if (input.positions !== undefined) {
      const next: typeof currentPositions = {}
      for (const [id, position] of Object.entries(input.positions)) {
        if (!taskIds.has(id)) return failed('invalid')
        if (
          !Number.isFinite(position.x) ||
          !Number.isFinite(position.y) ||
          Math.abs(position.x) > MAX_POSITION_COORDINATE ||
          Math.abs(position.y) > MAX_POSITION_COORDINATE
        ) {
          return failed('invalid')
        }
        next[id] = { x: position.x, y: position.y }
      }
      // Tasks omitted from a complete patch keep their existing position.
      positions = { ...currentPositions, ...next }
    }
    let viewport = parseStoredBuildViewport(artifact.viewport)
    if (input.viewport !== undefined) {
      const candidate = input.viewport
      if (
        !Number.isFinite(candidate.zoom) ||
        candidate.zoom < MIN_CANVAS_ZOOM ||
        candidate.zoom > MAX_CANVAS_ZOOM ||
        !Number.isFinite(candidate.x) ||
        !Number.isFinite(candidate.y) ||
        Math.abs(candidate.x) > MAX_VIEWPORT_PAN ||
        Math.abs(candidate.y) > MAX_VIEWPORT_PAN
      ) {
        return failed('invalid')
      }
      viewport = candidate
    }
    if (
      input.selectedTaskId !== undefined &&
      input.selectedTaskId !== null &&
      !taskIds.has(input.selectedTaskId)
    ) {
      return failed('invalid')
    }
    const [updated] = await tx
      .update(schema.taskArtifacts)
      .set({
        positions,
        viewport,
        viewportInitialized: input.viewportInitialized ?? artifact.viewportInitialized,
        activeView: input.activeView ?? artifact.activeView,
        selectedTaskId:
          input.selectedTaskId !== undefined ? input.selectedTaskId : artifact.selectedTaskId,
        layoutRevision: sql`${schema.taskArtifacts.layoutRevision} + 1`,
      })
      .where(
        and(
          eq(schema.taskArtifacts.id, artifact.id),
          eq(schema.taskArtifacts.layoutRevision, input.expectedLayoutRevision),
        ),
      )
      .returning()
    return updated ? { status: 'updated', row } : failed('stale')
  })
}

// ── Version history ───────────────────────────────────────────────────

export async function createBuildVersionRow(
  input: CreateBuildVersionInput & { ownerId: string },
): Promise<BuildStoreResult> {
  return getDatabase().transaction(async (tx) => {
    const row = await lockOwnedProjectRow(tx, input.ownerId, input.projectId)
    if (!row) return failed('not-found')
    if (row.lifecycle === 'archived') return failed('archived')
    if (row.planningStage !== 'workspace') return failed('invalid-transition')
    const artifact = await lockTaskArtifact(tx, input.projectId)
    if (!artifact) return failed('not-found')
    if (artifact.planWriteRevision !== input.expectedPlanWriteRevision) return failed('stale')
    const latest = await latestTaskVersion(tx, artifact.id)
    if (latest && latest.planRevision === artifact.planRevision) {
      return { status: 'unchanged', row }
    }
    const sequence = await nextTaskVersionSequence(tx, artifact.id)
    await tx.insert(schema.taskVersions).values({
      projectId: artifact.projectId,
      artifactId: artifact.id,
      sequence,
      planRevision: artifact.planRevision,
      tasks: parseStoredBuildTasks(artifact.tasks),
      phases: parseStoredBuildPhases(artifact.phases),
      positions: parseStoredBuildPositions(artifact.positions),
      sourceReferences: parseStoredBuildSourceReferences(artifact.sourceReferences),
      source: input.source,
      title: input.title ?? (latest ? `Version ${sequence}` : 'Initial version'),
    })
    return { status: 'updated', row }
  })
}

export async function applyBuildProposalRow(
  input: ApplyBuildProposalInput & { ownerId: string },
): Promise<BuildStoreResult> {
  return getDatabase().transaction(async (tx) => {
    const row = await lockOwnedProjectRow(tx, input.ownerId, input.projectId)
    if (!row) return failed('not-found')
    if (row.lifecycle === 'archived') return failed('archived')
    if (row.planningStage !== 'workspace') return failed('invalid-transition')
    const artifact = await lockTaskArtifact(tx, input.projectId)
    if (!artifact) return failed('not-found')

    // Idempotency first: a repeated application of the same proposal returns
    // current state even if its original revision precondition is now stale.
    const [existing] = await tx
      .select({ id: schema.taskVersions.id })
      .from(schema.taskVersions)
      .where(
        and(
          eq(schema.taskVersions.artifactId, artifact.id),
          eq(schema.taskVersions.proposalId, input.proposalId),
        ),
      )
      .limit(1)
    if (existing) return { status: 'unchanged', row }

    if (artifact.planWriteRevision !== input.expectedPlanWriteRevision) return failed('stale')

    const current = workspaceFromArtifact(artifact)
    if (input.basePlanRevision !== current.planRevision) return failed('stale')
    const fingerprint = `${current.source.prdRevision}|${current.source.acRevision}|${current.source.featureRevision}|${current.source.stackRevision}`
    if (input.sourceRevisionFingerprint !== fingerprint) return failed('stale')

    const canonicalized = canonicalizeProposal(current, input)
    if (!canonicalized.ok) return failed(canonicalized.reason)
    const next = canonicalized.state
    const membershipChanged =
      next.tasks.length !== current.tasks.length ||
      next.tasks.some((task) => !current.tasks.some((item) => item.id === task.id))
    if (membershipChanged) {
      next.progressRevision = bumpTaskProgressRevision(next.progressRevision)
      next.kanbanOrder = rebuildKanbanOrder(next.tasks, next.kanbanOrder)
    }
    const designArtifact = await tx
      .select()
      .from(schema.designArtifacts)
      .where(eq(schema.designArtifacts.projectId, input.projectId))
      .limit(1)
      .then((rows) => rows[0] ?? null)
    const referenceSource = await loadBuildReferenceSource(tx, row, designArtifact)
    const errors = assertValidWorkspace(next, referenceSource)
    if (errors.length > 0) return failed('invalid')

    await archiveCurrentPlan(tx, artifact, 'manual', 'Before AI edit')
    const updated = await updateArtifactFromWorkspace(tx, artifact, next, {
      plan: true,
      ...(membershipChanged ? { progress: true, layout: true } : {}),
    })
    if (!updated) return failed('stale')
    const sequence = await nextTaskVersionSequence(tx, artifact.id)
    await tx.insert(schema.taskVersions).values({
      projectId: artifact.projectId,
      artifactId: artifact.id,
      sequence,
      planRevision: next.planRevision,
      tasks: next.tasks,
      phases: getTaskPhases(next),
      positions: next.positions,
      sourceReferences: parseStoredBuildSourceReferences(artifact.sourceReferences),
      source: 'ai-assisted',
      title: `Applied: ${input.instruction.slice(0, 60) || 'AI proposal'}`.slice(0, 200),
      proposalId: input.proposalId,
    })
    const project = await touchProject(tx, input.projectId)
    return project ? { status: 'updated', row: project } : failed('stale')
  })
}

function canonicalizeProposal(
  state: TaskWorkspaceState,
  input: ApplyBuildProposalInput,
): { ok: true; state: TaskWorkspaceState } | { ok: false; reason: ProjectMutationFailureReason } {
  const parsedChanges = input.changes
  const phases = getTaskPhases(state)
  const phaseIds = new Set(phases.map((phase) => phase.id))
  const currentById = new Map(state.tasks.map((task) => [task.id, task]))
  const newIds = new Map<string, { id: string; displayId: string }>()
  let counter = state.nextDisplayNumber
  const assign = (proposedId: string): { id: string; displayId: string } => {
    const existing = newIds.get(proposedId)
    if (existing) return existing
    while (
      state.tasks.some((task) => task.id === `task_${String(counter).padStart(3, '0')}`) ||
      [...newIds.values()].some((item) => item.id === `task_${String(counter).padStart(3, '0')}`)
    ) {
      counter += 1
    }
    const assigned = {
      id: `task_${String(counter).padStart(3, '0')}`,
      displayId: `T-${String(counter).padStart(3, '0')}`,
    }
    counter += 1
    newIds.set(proposedId, assigned)
    return assigned
  }
  const remap = (ids: readonly string[]): string[] =>
    unique(ids.map((id) => newIds.get(id)?.id ?? id))

  const changes = parsedChanges.map((change) => {
    const target = newIds.get(change.targetTaskId)?.id ?? change.targetTaskId
    if (!currentById.has(target) && !newIds.has(change.targetTaskId) && change.kind !== 'add') {
      return null
    }
    if (change.task) {
      const existing = currentById.get(target)
      const sanitized = {
        ...change.task,
        ...(existing
          ? {
              id: existing.id,
              displayId: existing.displayId,
              projectId: existing.projectId,
              status: existing.status,
              lastStatusUpdate: existing.lastStatusUpdate,
              reviewState: existing.reviewState,
              order: existing.order,
              createdAt: existing.createdAt,
            }
          : {
              ...assign(change.targetTaskId),
              projectId: state.projectId,
              status: 'To do' as const,
              lastStatusUpdate: null,
              reviewState: { required: false, reasons: [] },
              order: state.tasks.length + parsedChanges.length,
              createdAt: new Date().toISOString(),
            }),
        phaseId:
          change.task.phaseId && phaseIds.has(change.task.phaseId)
            ? change.task.phaseId
            : (existing?.phaseId ?? phases[0]?.id),
        prerequisiteTaskIds: remap(change.task.prerequisiteTaskIds),
      }
      return { ...change, targetTaskId: target, task: sanitized }
    }
    return {
      ...change,
      targetTaskId: target,
      ...(change.prerequisiteTaskId
        ? {
            prerequisiteTaskId:
              newIds.get(change.prerequisiteTaskId)?.id ?? change.prerequisiteTaskId,
          }
        : {}),
      ...(change.dependentTaskId
        ? { dependentTaskId: newIds.get(change.dependentTaskId)?.id ?? change.dependentTaskId }
        : {}),
    }
  })
  if (changes.some((change) => change === null)) {
    return { ok: false, reason: 'invalid' }
  }
  const nonNullChanges = changes.filter((change): change is NonNullable<typeof change> => {
    return change !== null
  })
  const proposal = TaskPlanProposalSchema.safeParse({
    id: input.proposalId,
    projectId: state.projectId,
    target: 'tasks',
    artifactId: state.artifactId,
    basePlanRevision: input.basePlanRevision,
    sourceRevisionFingerprint: input.sourceRevisionFingerprint,
    instruction: input.instruction,
    changes: nonNullChanges,
    summary: summarizeChanges(nonNullChanges),
    status: 'ready',
    createdAt: new Date().toISOString(),
  })
  if (!proposal.success) return { ok: false, reason: 'invalid' }
  const command = applyProposalChanges(state, proposal.data)
  if (!command.changed) return { ok: false, reason: 'invalid' }
  return { ok: true, state: command.state }
}

function summarizeChanges(
  changes: readonly NonNullable<ApplyBuildProposalInput['changes'][number]>[],
): {
  added: number
  modified: number
  removed: number
  replaced: number
  dependencyChanges: number
} {
  return {
    added: changes.filter((change) => change.kind === 'add').length,
    modified: changes.filter((change) => change.kind === 'modify').length,
    removed: changes.filter((change) => change.kind === 'remove').length,
    replaced: changes.filter((change) => change.kind === 'replace').length,
    dependencyChanges: changes.filter(
      (change) => change.kind === 'add-dependency' || change.kind === 'remove-dependency',
    ).length,
  }
}

function unique<T>(values: readonly T[]): T[] {
  return [...new Set(values)]
}

export async function restoreBuildVersionRow(
  input: RestoreBuildVersionInput & { ownerId: string },
): Promise<BuildStoreResult> {
  return getDatabase().transaction(async (tx) => {
    const row = await lockOwnedProjectRow(tx, input.ownerId, input.projectId)
    if (!row) return failed('not-found')
    if (row.lifecycle === 'archived') return failed('archived')
    if (row.planningStage !== 'workspace') return failed('invalid-transition')
    const artifact = await lockTaskArtifact(tx, input.projectId)
    if (!artifact) return failed('not-found')
    if (artifact.planWriteRevision !== input.expectedPlanWriteRevision) return failed('stale')
    const [versionRow] = await tx
      .select()
      .from(schema.taskVersions)
      .where(
        and(
          eq(schema.taskVersions.id, input.versionId),
          eq(schema.taskVersions.artifactId, artifact.id),
          eq(schema.taskVersions.projectId, input.projectId),
        ),
      )
      .limit(1)
    if (!versionRow) return failed('not-found')
    const version = toTaskVersion(versionRow)
    const current = workspaceFromArtifact(artifact)
    const withVersions: TaskWorkspaceState = {
      ...current,
      versions: [version],
    }
    const restored = restoreTaskVersion(withVersions, version)
    if (!restored) return failed('invalid')

    const next: TaskWorkspaceState = {
      ...restored,
      // Presentation state is reconciled by the restore helper; explicit
      // selection is cleared like the documented prototype behavior.
      selectedTaskId: null,
    }
    const designArtifact = await tx
      .select()
      .from(schema.designArtifacts)
      .where(eq(schema.designArtifacts.projectId, input.projectId))
      .limit(1)
      .then((rows) => rows[0] ?? null)
    const referenceSource = await loadBuildReferenceSource(tx, row, designArtifact)
    const errors = assertValidWorkspace(next, referenceSource)
    if (errors.length > 0) return failed('invalid')

    await archiveCurrentPlan(tx, artifact, 'manual', 'Before restore')
    const updated = await updateArtifactFromWorkspace(tx, artifact, next, {
      plan: true,
      progress: true,
      layout: true,
    })
    if (!updated) return failed('stale')
    const sequence = await nextTaskVersionSequence(tx, artifact.id)
    await tx.insert(schema.taskVersions).values({
      projectId: artifact.projectId,
      artifactId: artifact.id,
      sequence,
      planRevision: next.planRevision,
      tasks: next.tasks,
      phases: getTaskPhases(next),
      positions: next.positions,
      sourceReferences: parseStoredBuildSourceReferences(artifact.sourceReferences),
      source: 'restored',
      title: `Restored ${version.label}`.slice(0, 200),
      restoredFromVersionId: versionRow.id,
    })
    const project = await touchProject(tx, input.projectId)
    return project ? { status: 'updated', row: project } : failed('stale')
  })
}

export async function listBuildVersionRows(
  ownerId: string,
  projectId: string,
  limit = 100,
): Promise<
  | { ok: true; versions: ReturnType<typeof toTaskVersion>[] }
  | { ok: false; reason: ProjectMutationFailureReason }
> {
  const [project] = await getDatabase()
    .select()
    .from(schema.projects)
    .where(
      and(
        eq(schema.projects.id, projectId),
        eq(schema.projects.ownerId, ownerId),
        sql`${schema.projects.deletedAt} is null`,
      ),
    )
    .limit(1)
  if (!project) return { ok: false, reason: 'not-found' }
  const [artifact] = await getDatabase()
    .select()
    .from(schema.taskArtifacts)
    .where(eq(schema.taskArtifacts.projectId, projectId))
    .limit(1)
  if (!artifact) return { ok: true, versions: [] }
  const rows = await getDatabase()
    .select()
    .from(schema.taskVersions)
    .where(eq(schema.taskVersions.artifactId, artifact.id))
    .orderBy(asc(schema.taskVersions.sequence))
    .limit(Math.min(Math.max(limit, 1), 100))
  return { ok: true, versions: rows.map(toTaskVersion) }
}

export async function getBuildVersionRow(
  ownerId: string,
  projectId: string,
  versionId: string,
): Promise<
  | { ok: true; version: ReturnType<typeof toTaskVersion> }
  | { ok: false; reason: ProjectMutationFailureReason }
> {
  const [project] = await getDatabase()
    .select()
    .from(schema.projects)
    .where(
      and(
        eq(schema.projects.id, projectId),
        eq(schema.projects.ownerId, ownerId),
        sql`${schema.projects.deletedAt} is null`,
      ),
    )
    .limit(1)
  if (!project) return { ok: false, reason: 'not-found' }
  const [version] = await getDatabase()
    .select()
    .from(schema.taskVersions)
    .where(and(eq(schema.taskVersions.id, versionId), eq(schema.taskVersions.projectId, projectId)))
    .limit(1)
  if (!version) return { ok: false, reason: 'not-found' }
  return { ok: true, version: toTaskVersion(version) }
}
