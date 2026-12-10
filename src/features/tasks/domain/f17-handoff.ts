import type { ProjectRecord } from '@/schemas/project'
import type {
  TaskCliStatus,
  TaskImplementationStatus,
  TaskPriority,
  TaskStatusUpdate,
  TaskWorkspaceState,
} from '@/schemas/task'
import { type TaskProgressSnapshot, computeImplementationProgress } from './implementation-progress'
import {
  type ImplementationReadiness,
  getImplementationReadiness,
} from './implementation-readiness'
import { getRecommendedOrder } from './task-selectors'

export interface F17TaskReadModel {
  id: string
  displayId: string
  title: string
  objective: string
  groupId: string
  priority: TaskPriority
  phaseId: string | null
  subfeatureIds: string[]
  status: TaskImplementationStatus
  prerequisiteTaskIds: string[]
  implementationScope: string[]
  verificationRequirements: string[]
  sourceRequirementIds: string[]
  sourceCriterionIds: string[]
  featureIds: string[]
  reviewRequired: boolean
  reviewReasons: string[]
  lastStatusUpdate: TaskStatusUpdate | null
  recommendedOrder: number
}

/** Read-only F17 contract built from current canonical planning data. */
export interface F17HandoffModel {
  project: {
    id: string
    name: string
    confirmedDiscovery: ProjectRecord['confirmedDiscovery']
    selectedStack: ProjectRecord['techStackDraft']
    featureHierarchy: ProjectRecord['featureCanvasState']
    prd: ProjectRecord['prdWorkspaceState']
    acceptanceCriteria: ProjectRecord['acWorkspaceState']
  }
  tasks: F17TaskReadModel[]
  progress: TaskProgressSnapshot
  readiness: ImplementationReadiness
  sourceRevisions: {
    prd: string
    ac: string
    feature: string
    stack: string
    plan: string
    progress: string
  }
  cli: {
    status: TaskCliStatus
    lastEventId: string | null
    lastSequence: number
    failureMessage: string | null
  }
}

/**
 * Deterministic, dependency-ordered read model. Invalid graphs keep tasks in a
 * discoverable order but never claim readiness.
 */
export function buildF17HandoffModel(
  project: ProjectRecord | null | undefined,
  workspace: TaskWorkspaceState | null,
): F17HandoffModel {
  const tasks = workspace?.tasks ?? []
  const ordered = getRecommendedOrder(tasks)
  const orderIndex = new Map(ordered.map((task, index) => [task.id, index]))
  return {
    project: {
      id: project?.id ?? '',
      name: project?.name ?? '',
      confirmedDiscovery: project?.confirmedDiscovery ?? null,
      selectedStack: project?.techStackDraft ?? null,
      featureHierarchy: project?.featureCanvasState ?? null,
      prd: project?.prdWorkspaceState ?? null,
      acceptanceCriteria: project?.acWorkspaceState ?? null,
    },
    tasks: ordered.map((task) => ({
      id: task.id,
      displayId: task.displayId,
      title: task.title,
      objective: task.description,
      groupId: task.groupId,
      priority: task.priority ?? 'medium',
      phaseId: task.phaseId ?? null,
      subfeatureIds: [...(task.subfeatureIds ?? [])],
      status: task.status,
      prerequisiteTaskIds: [...task.prerequisiteTaskIds],
      implementationScope: [...task.implementationScope],
      verificationRequirements: [...task.verificationRequirements],
      sourceRequirementIds: [...task.sourceRequirementIds],
      sourceCriterionIds: [...task.sourceCriterionIds],
      featureIds: [...task.featureIds],
      reviewRequired: task.reviewState.required,
      reviewReasons: [...task.reviewState.reasons],
      lastStatusUpdate: task.lastStatusUpdate,
      recommendedOrder: orderIndex.get(task.id) ?? 0,
    })),
    progress: computeImplementationProgress(tasks),
    readiness: getImplementationReadiness(project, tasks),
    sourceRevisions: {
      prd: workspace?.source.prdRevision ?? '',
      ac: workspace?.source.acRevision ?? '',
      feature: workspace?.source.featureRevision ?? '',
      stack: workspace?.source.stackRevision ?? '',
      plan: workspace?.planRevision ?? '',
      progress: workspace?.progressRevision ?? '',
    },
    cli: {
      status: workspace?.cli.status ?? 'disconnected',
      lastEventId: workspace?.cli.lastEventId ?? null,
      lastSequence: workspace?.cli.lastSequence ?? 0,
      failureMessage: workspace?.cli.failureMessage ?? null,
    },
  }
}
