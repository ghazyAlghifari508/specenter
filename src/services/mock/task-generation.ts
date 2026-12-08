import { validateTaskGenerationResult } from '@/features/ac/domain/task-seed'
import { resolveConfirmedCapabilities } from '@/features/tech-stack/domain/stack-capabilities'
import { resolveTechnology } from '@/features/tech-stack/content/technology-catalog'
import type { TaskSeed } from '@/schemas/task'
import {
  TaskGenerationError,
  type TaskGenerationRequest,
  type TaskGenerationService,
} from '@/services/task-generation'

function waitWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) {
    return signal?.aborted
      ? Promise.reject(new TaskGenerationError('cancelled', 'Task generation cancelled.'))
      : Promise.resolve()
  }
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new TaskGenerationError('cancelled', 'Task generation cancelled.'))
      return
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    function onAbort() {
      clearTimeout(timer)
      reject(new TaskGenerationError('cancelled', 'Task generation cancelled.'))
    }
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

function selectedTechnologyLabels(request: TaskGenerationRequest): string[] {
  const draft = request.project.techStackDraft
  if (!draft) {
    return []
  }
  return draft.selections
    .filter((selection) => selection.technologyId)
    .map((selection) => {
      const resolved = resolveTechnology(selection.technologyId, draft.customTechnologies)
      return resolved?.name ?? selection.technologyId ?? ''
    })
    .filter((label) => label.length > 0)
}

export function createMockTaskGenerationService(): TaskGenerationService {
  return {
    async generateTasks(request: TaskGenerationRequest) {
      if (
        request.projectId !== request.project.id ||
        request.workspace.projectId !== request.project.id ||
        request.sourceAcRevision !== request.workspace.revision
      ) {
        throw new TaskGenerationError(
          'validation',
          'Task generation input no longer matches the active project or AC artifact.',
        )
      }
      if (!request.project.prdWorkspaceState) {
        throw new TaskGenerationError(
          'validation',
          'A confirmed PRD is required before task generation.',
        )
      }
      if (request.project.taskGenerationResult) {
        throw new TaskGenerationError(
          'existing-artifact',
          'A task artifact already exists for this project.',
        )
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        throw new TaskGenerationError(
          'offline',
          'Connection interrupted. Planning artifacts are preserved.',
        )
      }

      await waitWithAbort(request.delayMs ?? 900, request.signal)
      if (request.signal?.aborted) {
        throw new TaskGenerationError('cancelled', 'Task generation cancelled.')
      }
      if (request.simulateOutcome === 'failed' || request.simulateOutcome === 'offline') {
        throw new TaskGenerationError('failed', 'Task generation could not complete.')
      }
      if (request.simulateOutcome === 'insufficient-usage') {
        const isFree = (request.project.techStackDraft?.stackRevision ?? '').length > 0
        throw new TaskGenerationError(
          'insufficient-usage',
          'AI usage is unavailable for this operation. Manual planning content is preserved.',
          isFree,
        )
      }

      const capabilities = resolveConfirmedCapabilities(request.project)
      const needsDataModel = capabilities.persistence.length > 0
      const needsAccessBoundary = capabilities.authentication
      const foundationPrerequisites = [...(needsDataModel ? ['task_03'] : []), 'task_05']

      const tech = selectedTechnologyLabels(request)
      const techContext = tech.length > 0 ? ` Use ${tech.join(', ')} as selected.` : ''
      const nodes = request.project.featureCanvasState?.nodes ?? []
      const features = nodes.filter((node) => node.kind === 'feature')
      const tasks: TaskSeed[] = []
      const add = (task: Omit<TaskSeed, 'status'>) => {
        tasks.push({ ...task, status: 'To do' })
      }

      add({
        id: 'task_01',
        displayId: 'T-001',
        title: `Initialize ${request.project.name}`,
        description: `Establish the project structure and baseline configuration for ${request.project.name}.${techContext}`,
        priority: 'medium',
        groupId: 'foundation',
        featureIds: [],
        sourceRequirementIds: [],
        sourceCriterionIds: [],
        prerequisiteTaskIds: [],
      })
      add({
        id: 'task_02',
        displayId: 'T-002',
        title: 'Set up design system',
        description: 'Prepare the shared visual foundation and reusable interface primitives.',
        priority: 'medium',
        groupId: 'foundation',
        featureIds: [],
        sourceRequirementIds: [],
        sourceCriterionIds: [],
        prerequisiteTaskIds: ['task_01'],
      })
      if (needsDataModel) {
        add({
          id: 'task_03',
          displayId: 'T-003',
          title: 'Create project data models',
          description: `Define the ${capabilities.persistence
            .map((item) => item.technology?.technologyName ?? item.kind.replace(/-/g, ' '))
            .join(' and ')} data structures needed by the confirmed PRD and acceptance criteria.`,
          priority: 'high',
          groupId: 'core-services',
          featureIds: [],
          sourceRequirementIds: [],
          sourceCriterionIds: [],
          prerequisiteTaskIds: ['task_01'],
        })
      }
      if (needsAccessBoundary) {
        add({
          id: 'task_04',
          displayId: 'T-004',
          title: 'Configure access and isolation',
          description: 'Establish the planned boundary between users and their project data.',
          priority: 'high',
          groupId: 'core-services',
          featureIds: [],
          sourceRequirementIds: [],
          sourceCriterionIds: [],
          prerequisiteTaskIds: ['task_01'],
        })
      }
      add({
        id: 'task_05',
        displayId: 'T-005',
        title: 'Build application shell',
        description: 'Compose the navigation and workspace shell that hosts product features.',
        priority: 'medium',
        groupId: 'core-services',
        featureIds: [],
        sourceRequirementIds: [],
        sourceCriterionIds: [],
        prerequisiteTaskIds: ['task_02'],
      })

      let counter = 6
      const productTaskIds: string[] = []
      for (const feature of features) {
        const id = `task_${String(counter).padStart(2, '0')}`
        const displayId = `T-${String(counter).padStart(3, '0')}`
        const related = request.workspace.criteria.filter(
          (criterion) => criterion.featureId === feature.id,
        )
        const featureDescription = feature.description.trim()
        add({
          id,
          displayId,
          title: `Implement ${feature.title}`,
          description:
            related.length > 0
              ? `Implement the ${feature.title} behaviour described by the accepted criteria.${techContext}`
              : featureDescription
                ? `Implement the confirmed ${feature.title} behaviour: ${featureDescription}${techContext}`
                : `Implement the confirmed ${feature.title} behaviour for ${request.project.name}.${techContext}`,
          priority:
            feature.priority === 'must-have'
              ? 'high'
              : feature.priority === 'optional'
                ? 'low'
                : 'medium',
          groupId: 'product-features',
          featureIds: [feature.id],
          sourceRequirementIds: [
            ...new Set(related.flatMap((criterion) => criterion.sourceRequirementIds)),
          ],
          sourceCriterionIds: related.map((criterion) => criterion.displayId || criterion.id),
          prerequisiteTaskIds: foundationPrerequisites,
        })
        productTaskIds.push(id)
        counter += 1
      }

      add({
        id: `task_${String(counter).padStart(2, '0')}`,
        displayId: `T-${String(counter).padStart(3, '0')}`,
        title: 'Verify acceptance criteria',
        description:
          request.workspace.criteria.length > 0
            ? `Check that the planned implementation satisfies the ${request.workspace.criteria.length} accepted criteria.`
            : 'Check that the planned implementation satisfies the confirmed feature scope.',
        priority: 'medium',
        groupId: 'verification',
        featureIds: features.map((feature) => feature.id),
        sourceRequirementIds: [
          ...new Set(
            request.workspace.criteria.flatMap((criterion) => criterion.sourceRequirementIds),
          ),
        ],
        sourceCriterionIds: request.workspace.criteria.map(
          (criterion) => criterion.displayId || criterion.id,
        ),
        prerequisiteTaskIds: productTaskIds.length > 0 ? productTaskIds : foundationPrerequisites,
      })

      const result = {
        operationId: request.operationId,
        projectId: request.project.id,
        sourcePrdRevision: request.sourcePrdRevision,
        sourceAcRevision: request.sourceAcRevision,
        sourceFeatureRevision: request.sourceFeatureRevision,
        sourceStackRevision: request.sourceStackRevision,
        tasks,
        generatedAt: new Date().toISOString(),
      }
      const issues = validateTaskGenerationResult(result, request.project.id)
      if (issues.length > 0) {
        throw new TaskGenerationError('failed', 'Generated task seed failed structural validation.')
      }

      return result
    },
  }
}

export const mockTaskGenerationService: TaskGenerationService = createMockTaskGenerationService()
