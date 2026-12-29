import type { DesignDraftChanges } from '@/features/design/domain/generation/draft-changes'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useSyncExternalStore } from 'react'
import type { ProjectService } from '@/services/projects'
import type { PrdGenerationService, PrdGenerationOutcome } from '@/services/prd-generation'
import type {
  AcceptanceCriteriaGenerationService,
  AcGenerationOutcome,
} from '@/services/acceptance-criteria-generation'
import type { DesignGenerationService } from '@/services/design-generation'
import type { TaskGenerationService } from '@/services/task-generation'
import { useSessionStore } from '@/stores/session'
import {
  checkTaskGenerationPreconditions,
  configureGenerationProject,
  dismissGeneration,
  getDesignDraftChanges,
  getGenerationOperations,
  getGenerationPhases,
  isGenerationActive,
  startAcGeneration,
  startDesignGeneration,
  startSpecGeneration,
  startTaskGeneration,
  subscribeGenerationProject,
  type GenerationOperationPhase,
  type GenerationPhasesSnapshot,
  type GenerationProjectConfig,
  type GenerationTarget,
  type GenerationTargetOperation,
  type StartAcGenerationArgs,
  type StartDesignGenerationArgs,
  type StartGenerationResult,
  type StartSpecGenerationArgs,
  type StartTaskGenerationArgs,
} from './generation-manager'

export interface GenerationWorkflowOverrides {
  projectService?: ProjectService
  prdGenerationService?: PrdGenerationService
  acGenerationService?: AcceptanceCriteriaGenerationService
  designGenerationService?: DesignGenerationService
  taskGenerationService?: TaskGenerationService
  planTier?: string
  prdDelayMs?: number
  acDelayMs?: number
  designGenerationDelayMs?: number
  taskGenerationDelayMs?: number
  simulatePrdOutcome?: PrdGenerationOutcome
  simulateAcOutcome?: AcGenerationOutcome
}

export function GenerationWorkflowBoundary({
  projectId,
  overrides,
  children,
}: {
  projectId: string
  overrides?: GenerationWorkflowOverrides
  children: React.ReactNode
}) {
  const queryClient = useQueryClient()
  const user = useSessionStore((store) => store.user)
  const ownerId = user?.id ?? 'user_demo'

  useEffect(() => {
    // Only explicit overrides are forwarded; omitted services inherit the
    // outer boundary's selection or resolve to the production defaults.
    const config: GenerationProjectConfig = {
      ownerId,
      projectId,
      queryClient,
      ...(overrides?.projectService ? { projectService: overrides.projectService } : {}),
      ...(overrides?.prdGenerationService
        ? { prdGenerationService: overrides.prdGenerationService }
        : {}),
      ...(overrides?.acGenerationService
        ? { acGenerationService: overrides.acGenerationService }
        : {}),
      ...(overrides?.designGenerationService
        ? { designGenerationService: overrides.designGenerationService }
        : {}),
      ...(overrides?.taskGenerationService
        ? { taskGenerationService: overrides.taskGenerationService }
        : {}),
      ...(overrides?.planTier !== undefined ? { planTier: overrides.planTier } : {}),
      ...(overrides?.prdDelayMs !== undefined ? { prdDelayMs: overrides.prdDelayMs } : {}),
      ...(overrides?.acDelayMs !== undefined ? { acDelayMs: overrides.acDelayMs } : {}),
      ...(overrides?.designGenerationDelayMs !== undefined
        ? { designGenerationDelayMs: overrides.designGenerationDelayMs }
        : {}),
      ...(overrides?.taskGenerationDelayMs !== undefined
        ? { taskGenerationDelayMs: overrides.taskGenerationDelayMs }
        : {}),
      ...(overrides?.simulatePrdOutcome !== undefined
        ? { simulatePrdOutcome: overrides.simulatePrdOutcome }
        : {}),
      ...(overrides?.simulateAcOutcome !== undefined
        ? { simulateAcOutcome: overrides.simulateAcOutcome }
        : {}),
    }
    configureGenerationProject(projectId, config)
  }, [
    overrides?.acDelayMs,
    overrides?.acGenerationService,
    overrides?.designGenerationDelayMs,
    overrides?.designGenerationService,
    overrides?.planTier,
    overrides?.prdDelayMs,
    overrides?.prdGenerationService,
    overrides?.projectService,
    overrides?.simulateAcOutcome,
    overrides?.simulatePrdOutcome,
    overrides?.taskGenerationDelayMs,
    overrides?.taskGenerationService,
    ownerId,
    projectId,
    queryClient,
  ])

  return <>{children}</>
}

export interface GenerationWorkflowValue {
  operations: GenerationPhasesSnapshot
  operationFor: (target: GenerationTarget) => GenerationOperationPhase | undefined
  isActive: (target: GenerationTarget) => boolean
  hasOperation: (target: GenerationTarget) => boolean
  startSpecGeneration: (args: StartSpecGenerationArgs) => StartGenerationResult
  startAcGeneration: (args: StartAcGenerationArgs) => StartGenerationResult
  startDesignGeneration: (args: StartDesignGenerationArgs) => StartGenerationResult
  startTaskGeneration: (args: StartTaskGenerationArgs) => StartGenerationResult
  dismiss: (target: GenerationTarget) => void
  checkTaskGenerationPreconditions: typeof checkTaskGenerationPreconditions
}

/**
 * Lifecycle of a project's generations. Streamed content is deliberately not
 * part of it, so a workspace shell does not render again for every update;
 * `GenerationOperation` provides the content to the view that shows it.
 */
export function useGenerationWorkflow(projectId: string): GenerationWorkflowValue {
  const operations = useSyncExternalStore(
    (listener) => subscribeGenerationProject(projectId, listener),
    () => getGenerationPhases(projectId),
    () => getGenerationPhases(projectId),
  )
  return {
    operations,
    operationFor: (target) => operations[target],
    isActive: (target) => isGenerationActive(operations[target]),
    hasOperation: (target) => Boolean(operations[target]),
    startSpecGeneration: (args) => startSpecGeneration(projectId, args),
    startAcGeneration: (args) => startAcGeneration(projectId, args),
    startDesignGeneration: (args) => startDesignGeneration(projectId, args),
    startTaskGeneration: (args) => startTaskGeneration(projectId, args),
    dismiss: (target) => dismissGeneration(projectId, target),
    checkTaskGenerationPreconditions,
  }
}

/** The live operation of one target, including its streamed content. */
export function useGenerationOperation(
  projectId: string,
  target: GenerationTarget,
): GenerationTargetOperation | undefined {
  const read = () => getGenerationOperations(projectId)[target]
  return useSyncExternalStore(
    (listener) => subscribeGenerationProject(projectId, listener),
    read,
    read,
  )
}

/** Changes the user made on the Design draft of this project. */
export function useDesignDraftChanges(projectId: string): DesignDraftChanges | undefined {
  const read = () => getDesignDraftChanges(projectId)
  return useSyncExternalStore(
    (listener) => subscribeGenerationProject(projectId, listener),
    read,
    read,
  )
}

/** Renders the live operation of one target, including its streamed content. */
export function GenerationOperation({
  projectId,
  target,
  children,
}: {
  projectId: string
  target: GenerationTarget
  children: (operation: GenerationTargetOperation) => React.ReactNode
}) {
  const operation = useGenerationOperation(projectId, target)
  return operation ? <>{children(operation)}</> : null
}

/**
 * The target the user can currently stop, preferring the open artifact. The
 * selector returns a primitive, so streamed progress never re-renders its
 * consumer. Saving is excluded: a save cannot be interrupted halfway.
 */
export function useStoppableGenerationTarget(
  projectId: string,
  preferredTarget: GenerationTarget,
): GenerationTarget | null {
  const read = () => {
    const operations = getGenerationOperations(projectId)
    const targets: GenerationTarget[] = [preferredTarget, 'prd', 'ac', 'design', 'tasks']
    return (
      targets.find((target) => {
        const status = operations[target]?.status
        return status === 'preparing' || status === 'generating'
      }) ?? null
    )
  }
  return useSyncExternalStore(
    (listener) => subscribeGenerationProject(projectId, listener),
    read,
    read,
  )
}

/** Retry label for one operation, or null while that operation cannot be retried. */
export function useGenerationRetryLabel(
  projectId: string,
  target: GenerationTarget | undefined,
  operationId: string | undefined,
): string | null {
  const read = () => {
    const operation = target ? getGenerationOperations(projectId)[target] : undefined
    if (!operation || operation.operationId !== operationId) return null
    if (operation.status !== 'failed' && operation.status !== 'cancelled') return null
    return operation.failureKind === 'save-failed' ? 'Retry saving' : 'Retry'
  }
  return useSyncExternalStore(
    (listener) => subscribeGenerationProject(projectId, listener),
    read,
    read,
  )
}

export function artifactIsOpenable(
  target: GenerationTarget,
  committed: boolean,
  operations: GenerationPhasesSnapshot,
): boolean {
  return committed || Boolean(operations[target])
}
