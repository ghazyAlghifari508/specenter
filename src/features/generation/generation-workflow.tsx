import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useSyncExternalStore } from 'react'
import type { ProjectService } from '@/services/projects'
import { mockProjectService } from '@/services/mock/projects'
import { mockPrdGenerationService } from '@/services/mock/prd-generation'
import { mockAcceptanceCriteriaGenerationService } from '@/services/mock/acceptance-criteria-generation'
import { mockDesignGenerationService } from '@/services/mock/design-generation'
import { mockTaskGenerationService } from '@/services/mock/task-generation'
import type { PrdGenerationService, PrdGenerationOutcome } from '@/services/prd-generation'
import type {
  AcceptanceCriteriaGenerationService,
  AcGenerationOutcome,
} from '@/services/acceptance-criteria-generation'
import type { DesignGenerationService } from '@/services/design-generation'
import type { TaskGenerationService } from '@/services/task-generation'
import { useMockSessionStore } from '@/stores/mock-session'
import {
  cancelGeneration,
  checkTaskGenerationPreconditions,
  configureGenerationProject,
  dismissGeneration,
  getGenerationOperations,
  isGenerationActive,
  retryGeneration,
  startAcGeneration,
  startDesignGeneration,
  startSpecGeneration,
  startTaskGeneration,
  subscribeGenerationProject,
  type GenerationOperationsSnapshot,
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
  const user = useMockSessionStore((store) => store.user)
  const ownerId = user?.id ?? 'user_demo'
  const projectService = overrides?.projectService ?? mockProjectService
  const prdGenerationService = overrides?.prdGenerationService ?? mockPrdGenerationService
  const acGenerationService =
    overrides?.acGenerationService ?? mockAcceptanceCriteriaGenerationService
  const designGenerationService = overrides?.designGenerationService ?? mockDesignGenerationService
  const taskGenerationService = overrides?.taskGenerationService ?? mockTaskGenerationService

  useEffect(() => {
    const config: GenerationProjectConfig = {
      ownerId,
      projectId,
      projectService,
      queryClient,
      prdGenerationService,
      acGenerationService,
      designGenerationService,
      taskGenerationService,
      planTier: overrides?.planTier,
      prdDelayMs: overrides?.prdDelayMs,
      acDelayMs: overrides?.acDelayMs,
      designGenerationDelayMs: overrides?.designGenerationDelayMs,
      taskGenerationDelayMs: overrides?.taskGenerationDelayMs,
      simulatePrdOutcome: overrides?.simulatePrdOutcome,
      simulateAcOutcome: overrides?.simulateAcOutcome,
    }
    configureGenerationProject(projectId, config)
  }, [
    acGenerationService,
    designGenerationService,
    overrides?.acDelayMs,
    overrides?.designGenerationDelayMs,
    overrides?.planTier,
    overrides?.prdDelayMs,
    overrides?.simulateAcOutcome,
    overrides?.simulatePrdOutcome,
    overrides?.taskGenerationDelayMs,
    ownerId,
    prdGenerationService,
    projectId,
    projectService,
    queryClient,
    taskGenerationService,
  ])

  return <>{children}</>
}

export interface GenerationWorkflowValue {
  operations: GenerationOperationsSnapshot
  operationFor: (target: GenerationTarget) => GenerationTargetOperation | undefined
  isActive: (target: GenerationTarget) => boolean
  hasOperation: (target: GenerationTarget) => boolean
  startSpecGeneration: (args: StartSpecGenerationArgs) => StartGenerationResult
  startAcGeneration: (args: StartAcGenerationArgs) => StartGenerationResult
  startDesignGeneration: (args: StartDesignGenerationArgs) => StartGenerationResult
  startTaskGeneration: (args: StartTaskGenerationArgs) => StartGenerationResult
  retry: (target: GenerationTarget) => Promise<StartGenerationResult>
  cancel: (target: GenerationTarget) => void
  dismiss: (target: GenerationTarget) => void
  checkTaskGenerationPreconditions: typeof checkTaskGenerationPreconditions
}

export function useGenerationWorkflow(projectId: string): GenerationWorkflowValue {
  const operations = useSyncExternalStore(
    (listener) => subscribeGenerationProject(projectId, listener),
    () => getGenerationOperations(projectId),
    () => getGenerationOperations(projectId),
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
    retry: (target) => retryGeneration(projectId, target),
    cancel: (target) => cancelGeneration(projectId, target),
    dismiss: (target) => dismissGeneration(projectId, target),
    checkTaskGenerationPreconditions,
  }
}

export function artifactIsOpenable(
  target: GenerationTarget,
  committed: boolean,
  operations: GenerationOperationsSnapshot,
): boolean {
  return committed || Boolean(operations[target])
}
