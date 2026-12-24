import { ARTIFACT_DISPLAY_LABELS } from '@/lib/artifact-display'
import { stableJson } from '@/lib/stable-json'
import { buildCanonicalConfirmedDiscovery } from '@/features/discovery/domain/discovery-validation'
import { applyDesignContentPatch } from '@/features/design/domain/content-revision'
import { initializeTaskWorkspace } from '@/features/tasks/domain/task-commands'
import {
  acknowledgeTaskReview,
  addTask,
  deleteTask,
  duplicateTask,
  setTaskPrerequisites,
  setTaskStatus,
  splitTask,
  updateTask,
  type TaskCommandResult,
} from '@/features/tasks/domain/task-commands'
import { rebuildKanbanOrder } from '@/features/tasks/domain/content-revision'
import { extractPlainText, extractTocHeadings } from '@/features/prd/domain/document-identity'
import type { AcWorkspaceState } from '@/schemas/ac'
import {
  getDiscoveryPresentationContent,
  getDiscoverySourceContent,
  type DiscoveryDraft,
} from '@/schemas/discovery'
import type { ProjectRecord } from '@/schemas/project'
import { computeDiscoveryRevision, computeStackRevision } from '@/schemas/tech-stack'
import type {
  CompleteDiscoveryRequest,
  CompleteFeaturesGeneratePrdRequest,
  CompletePrdAndGenerateAcRequest,
  CompleteTechStackRequest,
  SaveAcWorkspaceRequest,
  SaveDesignGenerationResultRequest,
  SaveDiscoveryDraftRequest,
  SaveFeatureCanvasRequest,
  SavePrdWorkspaceRequest,
  SaveProjectAssistantStateRequest,
  SaveTaskGenerationResultRequest,
  SaveTaskWorkspaceRequest,
  SaveTechStackDraftRequest,
  SaveWireframeRequest,
  UpdateDesignContentRequest,
  UpdateDesignLayoutRequest,
  UpdateWireframeCanvasRequest,
  MutateBuildPlanRequest,
  MutateBuildProgressRequest,
} from '@/services/projects'
import { hasCommittedPrd, PlanningWorkflowLockedError } from './project-lifecycle'

/**
 * Pure deferred-workspace artifact transformations.
 *
 * Shared by the isolated prototype/mock project service and the transitional
 * server-backed adapter so the same workflow rules and artifact derivations
 * apply while workspace persistence is still browser-local (P05–P10 own the
 * real persistence of these artifacts).
 */

export function applySaveDiscoveryDraft(
  existing: ProjectRecord,
  request: SaveDiscoveryDraftRequest,
  nowIso: string,
): ProjectRecord {
  if (hasCommittedPrd(existing)) {
    throw new PlanningWorkflowLockedError()
  }
  const storedDraft: DiscoveryDraft | null = existing.discoveryDraft ?? null
  const sourceChanged =
    storedDraft === null ||
    stableJson(getDiscoverySourceContent(storedDraft)) !==
      stableJson(getDiscoverySourceContent(request.discoveryDraft))
  const presentationChanged =
    storedDraft === null ||
    stableJson(getDiscoveryPresentationContent(storedDraft)) !==
      stableJson(getDiscoveryPresentationContent(request.discoveryDraft))
  const savedDraft: DiscoveryDraft = { ...request.discoveryDraft, updatedAt: nowIso }
  const total = savedDraft.questions.length
  const questionPos = Math.min(savedDraft.currentQuestionIndex + 1, total)
  const stageGuidance =
    savedDraft.viewMode === 'review'
      ? 'Discovery answers ready for review'
      : `Question ${questionPos} of ${total} in progress`

  if (!sourceChanged && !presentationChanged) {
    return existing
  }

  return {
    ...existing,
    name: request.name && request.name.trim().length > 0 ? request.name.trim() : existing.name,
    description: request.description ?? existing.description,
    updatedAt: nowIso,
    discoveryWriteRevision: (existing.discoveryWriteRevision ?? 0) + 1,
    discoveryDraft: {
      ...request.discoveryDraft,
      updatedAt: nowIso,
    },
    mainPreview: {
      ...existing.mainPreview,
      kind: 'brief',
      documentLabel: 'Discovery Brief',
      overviewHeading: existing.mainPreview.overviewHeading ?? 'Discovery progress',
      guidanceText: stageGuidance,
    },
  }
}

export function applyCompleteDiscovery(
  existing: ProjectRecord,
  request: CompleteDiscoveryRequest,
  nowIso: string,
): ProjectRecord {
  if (hasCommittedPrd(existing)) {
    throw new PlanningWorkflowLockedError()
  }
  const savedDraft = {
    ...request.draft,
    viewMode: 'review' as const,
    updatedAt: nowIso,
  }
  const confirmedDiscovery = buildCanonicalConfirmedDiscovery({
    projectId: existing.id,
    projectName: existing.name,
    draft: savedDraft,
    nowIso,
  })
  const nextDiscoveryRevision = computeDiscoveryRevision(confirmedDiscovery)
  const previousDiscoveryRevision = existing.confirmedDiscovery
    ? computeDiscoveryRevision(existing.confirmedDiscovery)
    : null
  const existingStack = existing.techStackDraft ?? null
  const existingHandoff = existing.featureGenerationHandoff ?? null
  const stackRevision = existingStack
    ? computeStackRevision({
        categories: existingStack.categories,
        selections: existingStack.selections,
        customTechnologies: existingStack.customTechnologies,
      })
    : null
  const handoffConsistent =
    existingHandoff !== null &&
    existingStack !== null &&
    stackRevision !== null &&
    previousDiscoveryRevision === nextDiscoveryRevision &&
    existing.planningStage === 'features' &&
    existingStack.discoveryRevision === nextDiscoveryRevision &&
    existingHandoff.discoveryRevision === nextDiscoveryRevision &&
    existingHandoff.stackRevision === stackRevision &&
    stableJson(existingHandoff.categories) === stableJson(existingStack.categories) &&
    stableJson(existingHandoff.selections) === stableJson(existingStack.selections) &&
    stableJson(existingHandoff.customTechnologies) === stableJson(existingStack.customTechnologies)

  const nextHandoff =
    handoffConsistent && existingHandoff !== null
      ? {
          ...existingHandoff,
          projectName: existing.name,
          confirmedDiscovery,
        }
      : null
  const handoffChanged =
    stableJson(existing.featureGenerationHandoff ?? null) !== stableJson(nextHandoff)

  return {
    ...existing,
    planningStage: handoffConsistent ? 'features' : 'tech-stack',
    isDraft: true,
    updatedAt: nowIso,
    discoveryWriteRevision: (existing.discoveryWriteRevision ?? 0) + 1,
    techStackWriteRevision: (existing.techStackWriteRevision ?? 0) + (handoffChanged ? 1 : 0),
    discoveryDraft: savedDraft,
    confirmedDiscovery,
    featureGenerationHandoff: nextHandoff,
    mainPreview: {
      kind: 'brief',
      documentLabel: 'Discovery Brief',
      overviewHeading: 'Confirmed discovery scope',
      guidanceText: confirmedDiscovery.analysisSummary,
    },
  }
}

export function applySaveTechStackDraft(
  existing: ProjectRecord,
  request: SaveTechStackDraftRequest,
  nowIso: string,
): ProjectRecord {
  if (existing.lifecycle === 'archived') {
    throw new Error('Archived projects cannot be modified directly.')
  }
  if (hasCommittedPrd(existing)) {
    throw new PlanningWorkflowLockedError()
  }

  const selectedCount = request.techStackDraft.selections.filter(
    (item) => item.technologyId !== null,
  ).length
  const totalCount = request.techStackDraft.categories.length
  const savedDraft = {
    ...request.techStackDraft,
    updatedAt: nowIso,
  }
  const existingHandoff = existing.featureGenerationHandoff ?? null
  const handoffConsistent =
    existingHandoff !== null &&
    existing.planningStage === 'features' &&
    existingHandoff.discoveryRevision === savedDraft.discoveryRevision &&
    existingHandoff.stackRevision === savedDraft.stackRevision &&
    stableJson(existingHandoff.categories) === stableJson(savedDraft.categories) &&
    stableJson(existingHandoff.selections) === stableJson(savedDraft.selections) &&
    stableJson(existingHandoff.customTechnologies) === stableJson(savedDraft.customTechnologies)
  const nextHandoff = handoffConsistent ? existingHandoff : null

  return {
    ...existing,
    planningStage: nextHandoff !== null ? 'features' : 'tech-stack',
    updatedAt: nowIso,
    techStackWriteRevision: (existing.techStackWriteRevision ?? 0) + 1,
    techStackDraft: savedDraft,
    featureGenerationHandoff: nextHandoff,
    mainPreview: {
      ...existing.mainPreview,
      kind: 'brief',
      documentLabel: 'Tech Stack Brief',
      overviewHeading: 'Tech stack selection',
      guidanceText: `${selectedCount} of ${totalCount} categories selected`,
    },
  }
}

export function applyCompleteTechStackAndGenerateFeatures(
  existing: ProjectRecord,
  request: CompleteTechStackRequest,
  nowIso: string,
): ProjectRecord {
  if (existing.lifecycle === 'archived') {
    throw new Error('Archived projects cannot advance to feature generation.')
  }
  if (hasCommittedPrd(existing)) {
    throw new PlanningWorkflowLockedError()
  }

  const moduleTitles = request.featureGenerationHandoff.seedNodes
    .filter((node) => node.kind === 'module')
    .map((node) => node.title)
    .slice(0, 4)

  return {
    ...existing,
    planningStage: 'features',
    isDraft: true,
    updatedAt: nowIso,
    techStackWriteRevision: (existing.techStackWriteRevision ?? 0) + 1,
    techStackDraft: {
      ...request.techStackDraft,
      updatedAt: nowIso,
    },
    featureGenerationHandoff: request.featureGenerationHandoff,
    mainPreview: {
      kind: 'features',
      documentLabel: 'Feature Seed',
      overviewHeading: 'Prepared modules',
      featureItems: moduleTitles,
      guidanceText: `${request.featureGenerationHandoff.seedNodes.length} hierarchy nodes prepared for Feature Canvas.`,
    },
  }
}

export function applySaveFeatureCanvas(
  existing: ProjectRecord,
  request: SaveFeatureCanvasRequest,
  nowIso: string,
): ProjectRecord {
  if (existing.lifecycle === 'archived') {
    throw new Error('Archived projects cannot be edited.')
  }
  if (hasCommittedPrd(existing)) {
    throw new PlanningWorkflowLockedError()
  }

  const rootNode = request.featureCanvasState.nodes.find((node) => node.kind === 'project')
  const resolvedName = rootNode?.title.trim() || existing.name
  const moduleNodes = request.featureCanvasState.nodes.filter((node) => node.kind === 'module')
  const featureNodes = request.featureCanvasState.nodes.filter((node) => node.kind === 'feature')

  return {
    ...existing,
    name: resolvedName,
    planningStage: request.planningStage ?? existing.planningStage,
    updatedAt: nowIso,
    featureCanvasState: {
      ...request.featureCanvasState,
      updatedAt: nowIso,
    },
    mainPreview:
      existing.planningStage === 'workspace' && existing.mainPreview.kind === 'prd'
        ? existing.mainPreview
        : {
            kind: 'features',
            documentLabel: 'Feature Canvas',
            overviewHeading: `${moduleNodes.length} modules - ${featureNodes.length} features`,
            featureItems: moduleNodes.slice(0, 4).map((module) => module.title),
            guidanceText: `${featureNodes.length} top-level features organized across ${moduleNodes.length} modules.`,
          },
  }
}

export function applySaveWireframe(
  existing: ProjectRecord,
  request: SaveWireframeRequest,
  nowIso: string,
): ProjectRecord {
  if (existing.lifecycle === 'archived') {
    throw new Error('Archived projects cannot be edited.')
  }
  if (hasCommittedPrd(existing)) {
    throw new PlanningWorkflowLockedError()
  }
  if (request.wireframeState.projectId !== request.projectId) {
    throw new Error('Wireframe does not belong to this project.')
  }
  return {
    ...existing,
    updatedAt: nowIso,
    wireframeState: {
      ...request.wireframeState,
      updatedAt: nowIso,
    },
  }
}

export function applyUpdateWireframeCanvas(
  existing: ProjectRecord,
  request: UpdateWireframeCanvasRequest,
  nowIso: string,
): ProjectRecord {
  if (existing.lifecycle === 'archived') {
    throw new Error('Archived projects cannot be edited.')
  }
  if (hasCommittedPrd(existing)) {
    throw new PlanningWorkflowLockedError()
  }
  const wireframe = existing.wireframeState
  if (!wireframe) {
    throw new Error('No wireframe exists for this project.')
  }
  return {
    ...existing,
    updatedAt: nowIso,
    wireframeState: {
      ...wireframe,
      canvasState: request.canvasState,
      updatedAt: nowIso,
    },
  }
}

export function applyCompleteFeaturesAndGeneratePrd(
  existing: ProjectRecord,
  request: CompleteFeaturesGeneratePrdRequest,
  nowIso: string,
): ProjectRecord {
  if (existing.lifecycle === 'archived') {
    throw new Error('Archived projects cannot advance to Spec generation.')
  }
  if (hasCommittedPrd(existing)) {
    throw new PlanningWorkflowLockedError()
  }

  const rootNode = request.featureCanvasState.nodes.find((node) => node.kind === 'project')
  const resolvedName =
    rootNode?.title.trim() || request.initialPrdHandoff.projectName || existing.name

  return {
    ...existing,
    name: resolvedName,
    planningStage: 'workspace',
    isDraft: true,
    updatedAt: nowIso,
    featureCanvasState: {
      ...request.featureCanvasState,
      updatedAt: nowIso,
    },
    initialPrdHandoff: {
      ...request.initialPrdHandoff,
      projectName: resolvedName,
    },
    mainPreview: {
      kind: 'prd',
      documentLabel: ARTIFACT_DISPLAY_LABELS.prd.label,
      overviewHeading: request.initialPrdHandoff.sections[0]?.heading ?? 'Overview',
      featureItems: request.initialPrdHandoff.featureTraceability
        .slice(0, 4)
        .map((item) => item.title),
      guidanceText: request.initialPrdHandoff.summary,
    },
  }
}

export function applySavePrdWorkspace(
  existing: ProjectRecord,
  request: SavePrdWorkspaceRequest,
  nowIso: string,
): ProjectRecord {
  if (existing.lifecycle === 'archived') {
    throw new Error('Archived projects cannot be edited.')
  }

  const doc = request.prdWorkspaceState.document
  const headings = extractTocHeadings(doc.content)
  const firstParagraph = (doc.content.content ?? []).find(
    (node) => node.type === 'paragraph' && extractPlainText(node).trim().length > 0,
  )
  const excerpt = firstParagraph ? extractPlainText(firstParagraph).trim().slice(0, 140) : undefined

  const existingAc = existing.acceptanceCriteriaGenerationResult
  const meaningfulChangedForAc = Boolean(
    existingAc && existingAc.sourceMeaningfulPrdRevision !== doc.meaningfulRevision,
  )

  const prevDownstream = existing.downstreamArtifactStatus
  const nextDownstream = existingAc
    ? {
        acNeedsReview: meaningfulChangedForAc,
        tasksNeedsReview: prevDownstream?.tasksNeedsReview ?? false,
        affectedRequirementIds: meaningfulChangedForAc
          ? headings.slice(0, 4).map((heading) => heading.sectionId)
          : (prevDownstream?.affectedRequirementIds ?? []),
        lastAcSyncedPrdRevision: existingAc.sourcePrdRevision,
        lastTasksSyncedAcRevision: prevDownstream?.lastTasksSyncedAcRevision,
      }
    : (prevDownstream ?? null)

  return {
    ...existing,
    planningStage: 'workspace',
    updatedAt: nowIso,
    prdWorkspaceState: {
      ...request.prdWorkspaceState,
      document: {
        ...doc,
        updatedAt: nowIso,
      },
    },
    downstreamArtifactStatus: nextDownstream,
    mainPreview: {
      kind: 'prd',
      documentLabel: ARTIFACT_DISPLAY_LABELS.prd.label,
      overviewHeading: headings[0]?.text ?? 'Product overview',
      secondaryHeading: headings[1]?.text,
      featureItems: headings.slice(0, 4).map((heading) => heading.text),
      guidanceText: excerpt ?? existing.mainPreview.guidanceText,
    },
  }
}

export function applyCompletePrdAndGenerateAc(
  existing: ProjectRecord,
  request: CompletePrdAndGenerateAcRequest,
  nowIso: string,
): ProjectRecord {
  if (existing.lifecycle === 'archived') {
    throw new Error('Archived projects cannot generate acceptance criteria.')
  }

  const firstCriterion = request.acGenerationResult.criteria[0]

  return {
    ...existing,
    planningStage: 'workspace',
    updatedAt: nowIso,
    prdWorkspaceState: {
      ...request.prdWorkspaceState,
      document: {
        ...request.prdWorkspaceState.document,
        updatedAt: nowIso,
      },
    },
    acceptanceCriteriaGenerationResult: request.acGenerationResult,
    downstreamArtifactStatus: {
      acNeedsReview: false,
      tasksNeedsReview: Boolean(existing.taskGraphPreview),
      affectedRequirementIds: [],
      lastAcSyncedPrdRevision: request.acGenerationResult.sourcePrdRevision,
      lastTasksSyncedAcRevision: existing.downstreamArtifactStatus?.lastTasksSyncedAcRevision,
    },
    acceptancePreview: firstCriterion
      ? {
          code: firstCriterion.id,
          title: firstCriterion.title,
          givenText: firstCriterion.givenText,
          whenText: firstCriterion.whenText,
          thenText: firstCriterion.thenText,
        }
      : existing.acceptancePreview,
  }
}

export function applySaveAcWorkspace(
  existing: ProjectRecord,
  request: SaveAcWorkspaceRequest,
  nowIso: string,
): ProjectRecord {
  if (existing.lifecycle === 'archived') {
    throw new Error('Archived projects cannot be edited.')
  }

  const state: AcWorkspaceState = request.acWorkspaceState
  const firstCriterion = state.criteria[0]
  const currentPrdRevision = existing.prdWorkspaceState?.document.meaningfulRevision ?? null
  const previousDownstream = existing.downstreamArtifactStatus
  const reviewed = request.acknowledgeReview === true

  return {
    ...existing,
    updatedAt: nowIso,
    acWorkspaceState: state,
    acceptancePreview: firstCriterion
      ? {
          code: firstCriterion.displayId || firstCriterion.id,
          title: firstCriterion.title,
          givenText: firstCriterion.givenText,
          whenText: firstCriterion.whenText,
          thenText: firstCriterion.thenText,
        }
      : null,
    downstreamArtifactStatus: {
      acNeedsReview: reviewed ? false : (previousDownstream?.acNeedsReview ?? false),
      tasksNeedsReview:
        Boolean(
          existing.taskWorkspaceState ?? existing.taskGenerationResult ?? existing.taskGraphPreview,
        ) ||
        (previousDownstream?.tasksNeedsReview ?? false),
      affectedRequirementIds: reviewed ? [] : (previousDownstream?.affectedRequirementIds ?? []),
      lastAcSyncedPrdRevision: existing.acceptanceCriteriaGenerationResult?.sourcePrdRevision,
      lastTasksSyncedAcRevision: previousDownstream?.lastTasksSyncedAcRevision,
      ...(reviewed && currentPrdRevision ? { acknowledgedPrdRevision: currentPrdRevision } : {}),
    },
  }
}

export function applySaveTaskGenerationResult(
  existing: ProjectRecord,
  request: SaveTaskGenerationResultRequest,
  nowIso: string,
): ProjectRecord {
  if (request.result.projectId !== request.projectId) {
    throw new Error('Task generation result belongs to another project.')
  }
  if (existing.lifecycle === 'archived') {
    throw new Error('Archived projects cannot be edited.')
  }
  if (existing.taskGenerationResult) {
    throw new Error('A task artifact already exists for this project.')
  }

  return {
    ...existing,
    updatedAt: nowIso,
    taskGenerationResult: request.result,
    taskWorkspaceState:
      existing.taskWorkspaceState ??
      initializeTaskWorkspace(request.projectId, request.result, nowIso),
    taskGraphPreview: {
      rootLabel: 'Foundation',
      leftLabel: 'Core services',
      rightLabel: 'Product features',
      outcomeLabel: 'Verification',
    },
    downstreamArtifactStatus: {
      acNeedsReview: existing.downstreamArtifactStatus?.acNeedsReview ?? false,
      tasksNeedsReview: false,
      affectedRequirementIds: existing.downstreamArtifactStatus?.affectedRequirementIds ?? [],
      lastAcSyncedPrdRevision: existing.downstreamArtifactStatus?.lastAcSyncedPrdRevision,
      lastTasksSyncedAcRevision: request.result.sourceAcRevision,
    },
  }
}

export function applySaveDesignGenerationResult(
  existing: ProjectRecord,
  request: SaveDesignGenerationResultRequest,
  nowIso: string,
): ProjectRecord {
  if (request.result.projectId !== request.projectId) {
    throw new Error('Design generation result belongs to another project.')
  }
  if (existing.lifecycle === 'archived') {
    throw new Error('Archived projects cannot be edited.')
  }
  if (existing.designGenerationResult) {
    throw new Error('A design artifact already exists for this project.')
  }

  // Design commit touches only its own field: no downstream status,
  // previews, or existing Spec/AC/Tasks state are rewritten.
  return {
    ...existing,
    updatedAt: nowIso,
    designGenerationResult: request.result,
  }
}

export function applyUpdateDesignLayout(
  existing: ProjectRecord,
  request: UpdateDesignLayoutRequest,
  nowIso: string,
): ProjectRecord {
  if (existing.lifecycle === 'archived') {
    throw new Error('Archived projects cannot be edited.')
  }
  const artifact = existing.designGenerationResult
  if (!artifact) {
    throw new Error('No design artifact exists for this project.')
  }

  // Layout patches only: positions, device preferences, and the canvas
  // viewport/selection. Screen identity, HTML, criteria links, and content
  // timestamps are never rewritten by layout changes.
  const patches = new Map((request.screens ?? []).map((patch) => [patch.id, patch]))
  const screens = artifact.screens.map((screen) => {
    const patch = patches.get(screen.id)
    if (!patch) return screen
    return {
      ...screen,
      ...(patch.position ? { position: patch.position } : {}),
      ...(patch.device ? { device: patch.device } : {}),
    }
  })

  return {
    ...existing,
    updatedAt: nowIso,
    designGenerationResult: {
      ...artifact,
      screens,
      ...(request.canvasState !== undefined ? { canvasState: request.canvasState } : {}),
      updatedAt: nowIso,
    },
  }
}

export function applyUpdateDesignContent(
  existing: ProjectRecord,
  request: UpdateDesignContentRequest,
  nowIso: string,
): ProjectRecord {
  if (existing.lifecycle === 'archived') {
    throw new Error('Archived projects cannot be edited.')
  }
  const artifact = existing.designGenerationResult
  if (!artifact) {
    throw new Error('No design artifact exists for this project.')
  }
  if (artifact.versionId !== request.baseVersionId) {
    throw new Error('Design has newer changes. Reload before applying this edit.')
  }
  const nextArtifact = applyDesignContentPatch(
    artifact,
    {
      screens: request.screens,
      title: request.title,
      source: request.source,
      ...(request.proposalId ? { proposalId: request.proposalId } : {}),
    },
    nowIso,
  )
  return {
    ...existing,
    updatedAt: nowIso,
    designGenerationResult: nextArtifact,
  }
}

/**
 * Prototype-only Build plan mutation for isolated fixtures. Production Build
 * mutations are applied inside the owner-scoped PostgreSQL transaction.
 */
export function applyPrototypeBuildPlanMutation(
  existing: ProjectRecord,
  mutation: MutateBuildPlanRequest['mutation'],
  nowIso: string,
): ProjectRecord {
  const state = existing.taskWorkspaceState
  if (!state) throw new Error('No Build plan exists for this project.')
  let command: TaskCommandResult
  switch (mutation.kind) {
    case 'update-task': {
      const { priority, ...patch } = mutation.patch
      command = updateTask(state, mutation.taskId, patch, nowIso)
      if (command.changed && priority !== undefined) {
        command = {
          ...command,
          state: {
            ...command.state,
            tasks: command.state.tasks.map((task) =>
              task.id === mutation.taskId ? { ...task, priority } : task,
            ),
          },
        }
      }
      break
    }
    case 'add-task':
      command = addTask(state, mutation.draft, nowIso)
      break
    case 'remove-task':
      command = deleteTask(state, mutation.taskId, nowIso)
      break
    case 'duplicate-task':
      command = duplicateTask(state, mutation.taskId, nowIso)
      break
    case 'split-task':
      command = splitTask(
        state,
        mutation.taskId,
        mutation.replacements,
        nowIso,
        mutation.arrangement,
      )
      break
    case 'set-dependencies':
      command = setTaskPrerequisites(state, mutation.taskId, mutation.prerequisiteTaskIds, nowIso)
      break
    case 'acknowledge-review':
      command = mutation.taskId
        ? acknowledgeTaskReview(state, mutation.taskId, nowIso)
        : { state, changed: true }
      break
  }
  if (command.warning) throw new Error(command.warning.message)
  if (command.error) throw new Error(command.error)
  if (!command.changed) return existing
  return {
    ...existing,
    updatedAt: nowIso,
    taskWorkspaceState: { ...command.state, updatedAt: nowIso },
  }
}

/** Prototype-only Build progress mutation for isolated fixtures. */
export function applyPrototypeBuildProgressMutation(
  existing: ProjectRecord,
  mutation: MutateBuildProgressRequest['mutation'],
  nowIso: string,
): ProjectRecord {
  const state = existing.taskWorkspaceState
  if (!state) throw new Error('No Build plan exists for this project.')
  if (mutation.kind === 'set-status') {
    const command = setTaskStatus(
      state,
      mutation.taskId,
      mutation.status,
      { source: 'manual', ...(mutation.acknowledgeWarning ? { acknowledgeWarning: true } : {}) },
      nowIso,
    )
    if (command.warning) throw new Error(command.warning.message)
    if (command.error) throw new Error(command.error)
    if (!command.changed) return existing
    return {
      ...existing,
      updatedAt: nowIso,
      taskWorkspaceState: { ...command.state, updatedAt: nowIso },
    }
  }
  const order = { ...state.kanbanOrder }
  for (const status of ['To do', 'In progress', 'In review', 'Done'] as const) {
    const ids = (mutation.kanbanOrder as Record<string, string[] | undefined>)[status] ?? []
    const allowed = new Set(state.tasks.filter((task) => task.status === status).map((t) => t.id))
    if (ids.some((id) => !allowed.has(id)) || new Set(ids).size !== ids.length) {
      throw new Error('The board ordering references invalid tasks.')
    }
    order[status] = ids
  }
  return {
    ...existing,
    updatedAt: nowIso,
    taskWorkspaceState: {
      ...state,
      kanbanOrder: rebuildKanbanOrder(state.tasks, order),
      updatedAt: nowIso,
    },
  }
}

export function applySaveTaskWorkspace(
  existing: ProjectRecord,
  request: SaveTaskWorkspaceRequest,
  nowIso: string,
): ProjectRecord {
  if (existing.lifecycle === 'archived') {
    throw new Error('Archived projects cannot be edited.')
  }
  if (request.taskWorkspaceState.projectId !== request.projectId) {
    throw new Error('Task workspace belongs to another project.')
  }
  if (request.expectedUpdatedAt && existing.updatedAt !== request.expectedUpdatedAt) {
    throw new Error(
      'A newer saved version replaced this task workspace. Reload before saving again.',
    )
  }

  const previous = existing.downstreamArtifactStatus
  const reviewed = request.acknowledgeReview === true
  return {
    ...existing,
    updatedAt: nowIso,
    taskWorkspaceState: request.taskWorkspaceState,
    downstreamArtifactStatus: {
      acNeedsReview: previous?.acNeedsReview ?? false,
      tasksNeedsReview: reviewed ? false : (previous?.tasksNeedsReview ?? false),
      affectedRequirementIds: previous?.affectedRequirementIds ?? [],
      lastAcSyncedPrdRevision: previous?.lastAcSyncedPrdRevision,
      lastTasksSyncedAcRevision:
        previous?.lastTasksSyncedAcRevision ?? request.taskWorkspaceState.source.acRevision,
    },
  }
}

export function applySaveProjectAssistantState(
  existing: ProjectRecord,
  request: SaveProjectAssistantStateRequest,
  nowIso: string,
): ProjectRecord {
  if (existing.lifecycle === 'archived') {
    throw new Error('Archived projects cannot be edited.')
  }
  if (request.projectAssistantState.projectId !== request.projectId) {
    throw new Error('Assistant conversation belongs to another project.')
  }

  const workspaceUpdate = request.workspaceUpdate
  const workspaceProjectId =
    workspaceUpdate?.target === 'prd'
      ? workspaceUpdate.state.document.projectId
      : workspaceUpdate?.state.projectId
  if (workspaceUpdate && workspaceProjectId !== request.projectId) {
    throw new Error('Assistant proposal belongs to another project.')
  }

  const isLegacyMigration = !existing.projectAssistantState
  const clearLegacyMessages = <T extends { conversations: Array<{ messages: unknown[] }> }>(
    workspace: T | null | undefined,
  ): T | null | undefined =>
    workspace
      ? {
          ...workspace,
          conversations: workspace.conversations.map((conversation) => ({
            ...conversation,
            messages: [],
          })),
        }
      : workspace

  const prdWorkspaceState =
    workspaceUpdate?.target === 'prd' ? workspaceUpdate.state : existing.prdWorkspaceState
  const acWorkspaceState =
    workspaceUpdate?.target === 'ac' ? workspaceUpdate.state : existing.acWorkspaceState
  const taskWorkspaceState =
    workspaceUpdate?.target === 'tasks' ? workspaceUpdate.state : existing.taskWorkspaceState
  const designGenerationResult =
    workspaceUpdate?.target === 'design' ? workspaceUpdate.state : existing.designGenerationResult
  let mainPreview = existing.mainPreview
  let acceptancePreview = existing.acceptancePreview
  let downstreamArtifactStatus = existing.downstreamArtifactStatus

  if (workspaceUpdate?.target === 'prd') {
    const document = workspaceUpdate.state.document
    const headings = extractTocHeadings(document.content)
    const firstParagraph = (document.content.content ?? []).find(
      (node) => node.type === 'paragraph' && extractPlainText(node).trim().length > 0,
    )
    const excerpt = firstParagraph
      ? extractPlainText(firstParagraph).trim().slice(0, 140)
      : undefined
    const existingAc = existing.acceptanceCriteriaGenerationResult
    const meaningfulChangedForAc = Boolean(
      existingAc && existingAc.sourceMeaningfulPrdRevision !== document.meaningfulRevision,
    )
    const previous = existing.downstreamArtifactStatus
    downstreamArtifactStatus = existingAc
      ? {
          acNeedsReview: meaningfulChangedForAc,
          tasksNeedsReview: previous?.tasksNeedsReview ?? false,
          affectedRequirementIds: meaningfulChangedForAc
            ? headings.slice(0, 4).map((heading) => heading.sectionId)
            : (previous?.affectedRequirementIds ?? []),
          lastAcSyncedPrdRevision: existingAc.sourcePrdRevision,
          lastTasksSyncedAcRevision: previous?.lastTasksSyncedAcRevision,
        }
      : (previous ?? null)
    mainPreview = {
      kind: 'prd',
      documentLabel: ARTIFACT_DISPLAY_LABELS.prd.label,
      overviewHeading: headings[0]?.text ?? 'Product overview',
      secondaryHeading: headings[1]?.text,
      featureItems: headings.slice(0, 4).map((heading) => heading.text),
      guidanceText: excerpt ?? existing.mainPreview.guidanceText,
    }
  } else if (workspaceUpdate?.target === 'ac') {
    const firstCriterion = workspaceUpdate.state.criteria[0]
    acceptancePreview = firstCriterion
      ? {
          code: firstCriterion.displayId || firstCriterion.id,
          title: firstCriterion.title,
          givenText: firstCriterion.givenText,
          whenText: firstCriterion.whenText,
          thenText: firstCriterion.thenText,
        }
      : null
    const previous = existing.downstreamArtifactStatus
    downstreamArtifactStatus = {
      acNeedsReview: previous?.acNeedsReview ?? false,
      tasksNeedsReview:
        Boolean(existing.taskGenerationResult ?? existing.taskGraphPreview) ||
        (previous?.tasksNeedsReview ?? false),
      affectedRequirementIds: previous?.affectedRequirementIds ?? [],
      lastAcSyncedPrdRevision: existing.acceptanceCriteriaGenerationResult?.sourcePrdRevision,
      lastTasksSyncedAcRevision: previous?.lastTasksSyncedAcRevision,
    }
  } else if (workspaceUpdate?.target === 'tasks') {
    const previous = existing.downstreamArtifactStatus
    downstreamArtifactStatus = {
      acNeedsReview: previous?.acNeedsReview ?? false,
      tasksNeedsReview: previous?.tasksNeedsReview ?? false,
      affectedRequirementIds: previous?.affectedRequirementIds ?? [],
      lastAcSyncedPrdRevision: previous?.lastAcSyncedPrdRevision,
      lastTasksSyncedAcRevision:
        previous?.lastTasksSyncedAcRevision ?? workspaceUpdate.state.source.acRevision,
    }
  }

  return {
    ...existing,
    ...(workspaceUpdate?.target === 'prd' ? { planningStage: 'workspace' as const } : {}),
    updatedAt: nowIso,
    projectAssistantState: request.projectAssistantState,
    mainPreview,
    acceptancePreview,
    downstreamArtifactStatus,
    prdWorkspaceState: isLegacyMigration
      ? clearLegacyMessages(prdWorkspaceState)
      : prdWorkspaceState,
    acWorkspaceState: isLegacyMigration ? clearLegacyMessages(acWorkspaceState) : acWorkspaceState,
    designGenerationResult,
    taskWorkspaceState: isLegacyMigration
      ? clearLegacyMessages(taskWorkspaceState)
      : taskWorkspaceState,
  }
}
