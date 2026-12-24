import type { AcConversation, AcProposal, AcWorkspaceState } from '@/schemas/ac'
import type {
  ProjectAssistantArtifactTarget,
  ProjectAssistantMessage,
  ScopeProposal,
  SelectedProjectAssistantContext,
} from '@/schemas/project-assistant'
import type { ProjectRecord } from '@/schemas/project'
import type { ProjectAssistantWorkspaceUpdate } from '@/services/projects'
import type { PrdProposal, ProjectPrdWorkspaceState } from '@/schemas/prd'
import type { TaskConversation, TaskPlanProposal, TaskWorkspaceState } from '@/schemas/task'
import type { AcAssistantService, AcContextualAction, AcQuickAction } from '@/services/ac-assistant'
import type { DesignAssistantService } from '@/services/design-assistant'
import type {
  PrdAssistantService,
  PrdContextualAction,
  PrdQuickAction,
} from '@/services/prd-assistant'
import type { TaskAssistantService } from '@/services/task-assistant'
import { createAcWorkspaceFromGeneration } from '@/features/ac/domain/criteria'
import { attachDesignProposal } from '@/features/design/domain/content-revision'
import {
  resolveDesignArtifactScreens,
  resolveProjectCriteria,
  resolveProjectSourceDocument,
} from '@/features/design/domain/artifact-content'
import { initializeTaskWorkspace } from '@/features/tasks/domain/task-commands'

export interface LockedProjectAssistantRequest {
  requestId: string
  projectId: string
  conversationId: string
  target: ProjectAssistantArtifactTarget
  message: string
  baseRevision: string
  conversationHistory: readonly ProjectAssistantMessage[]
  context?: SelectedProjectAssistantContext | null
  quickAction?: string
  contextualAction?: string
  signal?: AbortSignal
}

export interface ProjectAssistantServices {
  prd: PrdAssistantService
  ac: AcAssistantService
  design: DesignAssistantService
  tasks: TaskAssistantService
}

export interface ProjectAssistantDispatchResult {
  content: string
  proposalId: string | null
  workspaceUpdate?: ProjectAssistantWorkspaceUpdate
  scopeProposal?: ScopeProposal
  limited?: boolean
}

export class ProjectAssistantTargetUnavailableError extends Error {
  constructor(target: ProjectAssistantArtifactTarget) {
    super(
      `${target === 'prd' ? 'Spec' : target === 'ac' ? 'Acceptance Criteria' : target === 'design' ? 'Design' : 'Build'} has not been generated yet.`,
    )
    this.name = 'ProjectAssistantTargetUnavailableError'
  }
}

export async function dispatchProjectAssistantRequest(
  project: ProjectRecord,
  request: LockedProjectAssistantRequest,
  services: ProjectAssistantServices,
): Promise<ProjectAssistantDispatchResult> {
  if (request.projectId !== project.id) {
    throw new Error('Assistant request belongs to another project.')
  }

  switch (request.target) {
    case 'prd':
      return dispatchPrd(project, request, services.prd)
    case 'ac':
      return dispatchAc(project, request, services.ac)
    case 'design':
      return dispatchDesign(project, request, services.design)
    case 'tasks':
      return dispatchTasks(project, request, services.tasks)
  }
}

async function dispatchDesign(
  project: ProjectRecord,
  request: LockedProjectAssistantRequest,
  service: DesignAssistantService,
): Promise<ProjectAssistantDispatchResult> {
  const artifact = project.designGenerationResult
  if (!artifact || artifact.screens.length === 0) {
    throw new ProjectAssistantTargetUnavailableError('design')
  }
  const screens = resolveDesignArtifactScreens(artifact)
  const context = request.context?.target === 'design' ? request.context.context : null
  if (context) {
    if (
      context.projectId !== project.id ||
      context.artifactId !== artifact.id ||
      context.versionId !== artifact.versionId
    ) {
      throw new Error(
        'The selected Design context is out of date. Select the frame or element again before sending the request.',
      )
    }
    if (!screens.some((screen) => screen.id === context.screenId)) {
      throw new Error(
        'The selected Design screen no longer exists. Select it again before sending the request.',
      )
    }
  }
  const screenId = context?.screenId ?? screens[0]!.id
  const screen = screens.find((candidate) => candidate.id === screenId)
  if (!screen) {
    throw new Error(
      'The selected Design screen no longer exists. Select it again before sending the request.',
    )
  }
  const response = await service.sendInstruction({
    projectId: project.id,
    projectName: project.name,
    artifactId: artifact.id,
    versionId: artifact.versionId,
    screenId: screen.id,
    screenName: screen.name,
    scope: context?.scope ?? 'frame',
    elementId: context?.elementId ?? null,
    elementLabel: context?.elementLabel ?? null,
    elementPath: context?.elementPath,
    elementTag: context?.elementTag ?? null,
    elementSignature: context?.elementSignature ?? null,
    screens,
    instruction: request.message,
    designDirection: artifact.designDirection,
    sourceDocument: resolveProjectSourceDocument(project),
    criteria: resolveProjectCriteria(project),
    context,
    conversationHistory: request.conversationHistory,
    signal: request.signal,
    conversationId: request.conversationId,
    messageId: request.requestId,
  })
  if (response.scopeProposal) {
    return {
      content: response.assistantMessage,
      proposalId: response.scopeProposal.id,
      scopeProposal: response.scopeProposal,
    }
  }
  if (response.proposal) {
    return {
      content: response.assistantMessage,
      proposalId: response.proposal.id,
      workspaceUpdate: {
        target: 'design',
        state: attachDesignProposal(artifact, response.proposal),
      },
      ...(response.limited ? { limited: true } : {}),
    }
  }
  return {
    content: response.assistantMessage,
    proposalId: null,
    ...(response.limited ? { limited: true } : {}),
  }
}

export function rebaseProjectAssistantProposalUpdate(
  latestProject: ProjectRecord,
  update: ProjectAssistantWorkspaceUpdate,
  proposalId: string,
): ProjectAssistantWorkspaceUpdate {
  if (update.target === 'prd') {
    const proposal = update.state.conversations
      .flatMap((conversation) => conversation.proposals)
      .find((item) => item.id === proposalId)
    const current = latestProject.prdWorkspaceState
    if (!proposal || !current) return update
    const currentProposal =
      current.document.documentRevision === proposal.baseRevision
        ? proposal
        : { ...proposal, status: 'outdated' as const }
    return {
      target: 'prd',
      state: attachPrdProposal(current, update.state.activeConversationId, currentProposal),
    }
  }

  if (update.target === 'ac') {
    const proposal = update.state.conversations
      .flatMap((conversation) => conversation.proposals)
      .find((item) => item.id === proposalId)
    const current = latestProject.acWorkspaceState
    if (!proposal || !current) return update
    const currentProposal =
      current.revision === proposal.baseRevision
        ? proposal
        : { ...proposal, status: 'outdated' as const }
    return {
      target: 'ac',
      state: attachAcProposal(current, update.state.activeConversationId, currentProposal),
    }
  }

  if (update.target === 'design') {
    const proposal = update.state.proposals?.find((item) => item.id === proposalId)
    const current = latestProject.designGenerationResult
    if (!proposal || !current) return update
    const currentProposal =
      current.versionId === proposal.baseVersionId
        ? proposal
        : { ...proposal, status: 'outdated' as const }
    return {
      target: 'design',
      state: attachDesignProposal(current, currentProposal),
    }
  }

  const proposal = update.state.proposals.find((item) => item.id === proposalId)
  if (!proposal) return update
  const current = latestProject.taskWorkspaceState
  if (!proposal || !current) return update
  const currentProposal =
    current.planRevision === proposal.basePlanRevision &&
    `${current.source.prdRevision}|${current.source.acRevision}|${current.source.featureRevision}|${current.source.stackRevision}` ===
      proposal.sourceRevisionFingerprint
      ? proposal
      : { ...proposal, status: 'outdated' as const }
  return {
    target: 'tasks',
    state: attachTaskProposal(
      current,
      update.state.activeConversationId ?? update.state.conversations[0]?.id ?? proposalId,
      currentProposal,
    ),
  }
}

async function dispatchPrd(
  project: ProjectRecord,
  request: LockedProjectAssistantRequest,
  service: PrdAssistantService,
): Promise<ProjectAssistantDispatchResult> {
  const workspace = project.prdWorkspaceState
  if (!workspace?.document) {
    throw new ProjectAssistantTargetUnavailableError('prd')
  }
  const response = await service.sendInstruction({
    project,
    document: workspace.document,
    instruction: request.message,
    quickAction: asPrdQuickAction(request.quickAction),
    contextualAction: asPrdContextualAction(request.contextualAction),
    selectedContext: request.context?.target === 'prd' ? request.context.context : null,
    signal: request.signal,
    conversationHistory: request.conversationHistory,
    conversationId: request.conversationId,
    messageId: request.requestId,
  })
  if (response.scopeProposal) {
    return {
      content: response.assistantMessage,
      proposalId: response.scopeProposal.id,
      scopeProposal: response.scopeProposal,
    }
  }
  const proposal = response.kind === 'proposal' ? response.proposal : null
  return {
    content: response.assistantMessage,
    proposalId: proposal?.id ?? null,
    ...(proposal
      ? {
          workspaceUpdate: {
            target: 'prd' as const,
            state: attachPrdProposal(workspace, request.conversationId, proposal),
          },
        }
      : {}),
  }
}

async function dispatchAc(
  project: ProjectRecord,
  request: LockedProjectAssistantRequest,
  service: AcAssistantService,
): Promise<ProjectAssistantDispatchResult> {
  const workspace =
    project.acWorkspaceState ??
    (project.acceptanceCriteriaGenerationResult
      ? createAcWorkspaceFromGeneration(
          project.id,
          project.acceptanceCriteriaGenerationResult,
          undefined,
          project.featureCanvasState?.nodes ?? [],
        )
      : null)
  if (!workspace) {
    throw new ProjectAssistantTargetUnavailableError('ac')
  }
  const selectedContext = request.context?.target === 'ac' ? request.context.context : null
  const response = await service.sendInstruction({
    project,
    workspace,
    projectId: project.id,
    artifactId: `ac_${project.id}`,
    baseAcRevision: workspace.revision,
    sourcePrdRevision: project.prdWorkspaceState?.document.documentRevision ?? '',
    sourceFeatureRevision: project.featureCanvasState?.hierarchyRevision ?? '',
    instruction: request.message,
    selectedCriterionIds: selectedContext?.criterionId ? [selectedContext.criterionId] : [],
    selectedFeatureIds: selectedContext?.featureId ? [selectedContext.featureId] : [],
    quickAction: asAcQuickAction(request.quickAction),
    contextualAction: asAcContextualAction(request.contextualAction),
    selectedContext,
    signal: request.signal,
    conversationHistory: request.conversationHistory,
    conversationId: request.conversationId,
    messageId: request.requestId,
  })
  if (response.scopeProposal) {
    return {
      content: response.assistantMessage,
      proposalId: response.scopeProposal.id,
      scopeProposal: response.scopeProposal,
    }
  }
  const proposal = response.kind === 'proposal' ? response.proposal : null
  return {
    content: response.assistantMessage,
    proposalId: proposal?.id ?? null,
    ...(proposal
      ? {
          workspaceUpdate: {
            target: 'ac' as const,
            state: attachAcProposal(workspace, request.conversationId, proposal),
          },
        }
      : {}),
  }
}

async function dispatchTasks(
  project: ProjectRecord,
  request: LockedProjectAssistantRequest,
  service: TaskAssistantService,
): Promise<ProjectAssistantDispatchResult> {
  const workspace =
    project.taskWorkspaceState ??
    (project.taskGenerationResult
      ? initializeTaskWorkspace(project.id, project.taskGenerationResult)
      : null)
  if (!workspace) {
    throw new ProjectAssistantTargetUnavailableError('tasks')
  }
  const context = request.context?.target === 'tasks' ? request.context.context : null
  const response = await service.askTask({
    projectId: project.id,
    artifactId: workspace.artifactId,
    basePlanRevision: workspace.planRevision,
    sourcePrdRevision: workspace.source.prdRevision,
    sourceAcRevision: workspace.source.acRevision,
    sourceFeatureRevision: workspace.source.featureRevision,
    sourceStackRevision: workspace.source.stackRevision,
    sourceDesignVersionId: workspace.source.designRevision ?? '',
    instruction: request.message,
    selectedTaskIds: context?.selectedTaskIds ?? [],
    signal: request.signal,
    workspace,
    conversationHistory: request.conversationHistory,
    conversationId: request.conversationId,
    messageId: request.requestId,
  })
  if (response.failure) {
    const failure = new Error(response.failure.message)
    Object.assign(failure, { code: response.failure.code, canTopUp: response.failure.canTopUp })
    throw failure
  }
  if (response.scopeProposal) {
    return {
      content: response.content,
      proposalId: response.scopeProposal.id,
      scopeProposal: response.scopeProposal,
      limited: response.limited,
    }
  }
  return {
    content: response.content,
    proposalId: response.proposal?.id ?? null,
    limited: response.limited,
    ...(response.proposal
      ? {
          workspaceUpdate: {
            target: 'tasks' as const,
            state: attachTaskProposal(workspace, request.conversationId, response.proposal),
          },
        }
      : {}),
  }
}

function attachPrdProposal(
  workspace: ProjectPrdWorkspaceState,
  conversationId: string,
  proposal: PrdProposal,
): ProjectPrdWorkspaceState {
  const existing = workspace.conversations.find(
    (conversation) => conversation.id === conversationId,
  )
  const nowIso = new Date().toISOString()
  const conversation = existing
    ? {
        ...existing,
        proposals: [...existing.proposals.filter((item) => item.id !== proposal.id), proposal],
        updatedAt: nowIso,
      }
    : {
        id: conversationId,
        projectId: workspace.document.projectId,
        title: 'Project assistant conversation',
        messages: [],
        proposals: [proposal],
        createdAt: nowIso,
        updatedAt: nowIso,
      }
  return {
    ...workspace,
    conversations: existing
      ? workspace.conversations.map((item) => (item.id === conversationId ? conversation : item))
      : [...workspace.conversations, conversation],
    activeConversationId: conversationId,
  }
}

function attachAcProposal(
  workspace: AcWorkspaceState,
  conversationId: string,
  proposal: AcProposal,
): AcWorkspaceState {
  const existing = workspace.conversations.find(
    (conversation) => conversation.id === conversationId,
  )
  const nowIso = new Date().toISOString()
  const conversation: AcConversation = existing
    ? {
        ...existing,
        proposals: [...existing.proposals.filter((item) => item.id !== proposal.id), proposal],
        updatedAt: nowIso,
      }
    : {
        id: conversationId,
        projectId: workspace.projectId,
        title: 'Project assistant conversation',
        messages: [],
        proposals: [proposal],
        createdAt: nowIso,
        updatedAt: nowIso,
      }
  return {
    ...workspace,
    conversations: existing
      ? workspace.conversations.map((item) => (item.id === conversationId ? conversation : item))
      : [...workspace.conversations, conversation],
    activeConversationId: conversationId,
  }
}

function attachTaskProposal(
  workspace: TaskWorkspaceState,
  conversationId: string,
  proposal: TaskPlanProposal,
): TaskWorkspaceState {
  const nowIso = new Date().toISOString()
  const existing = workspace.conversations.find(
    (conversation) => conversation.id === conversationId,
  )
  const conversation: TaskConversation = existing
    ? { ...existing, updatedAt: nowIso }
    : {
        id: conversationId,
        projectId: workspace.projectId,
        createdAt: nowIso,
        updatedAt: nowIso,
        messages: [],
      }
  return {
    ...workspace,
    conversations: existing
      ? workspace.conversations.map((item) => (item.id === conversationId ? conversation : item))
      : [...workspace.conversations, conversation],
    activeConversationId: conversationId,
    proposals: [...workspace.proposals.filter((item) => item.id !== proposal.id), proposal],
  }
}

function asPrdQuickAction(value?: string): PrdQuickAction | undefined {
  return value === 'review' || value === 'missing' || value === 'improve' || value === 'scope'
    ? value
    : undefined
}

function asPrdContextualAction(value?: string): PrdContextualAction | undefined {
  return value === 'clarity' ||
    value === 'concise' ||
    value === 'expand' ||
    value === 'rewrite' ||
    value === 'custom'
    ? value
    : undefined
}

function asAcQuickAction(value?: string): AcQuickAction | undefined {
  return value === 'validation' || value === 'edge-cases' || value === 'clarity' ? value : undefined
}

function asAcContextualAction(value?: string): AcContextualAction | undefined {
  return value === 'clarity' ||
    value === 'concise' ||
    value === 'expand' ||
    value === 'rewrite' ||
    value === 'custom'
    ? value
    : undefined
}
