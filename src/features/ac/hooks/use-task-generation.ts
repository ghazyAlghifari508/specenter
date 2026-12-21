import { useCallback, useEffect, useRef, useState } from 'react'
import { GENERATION_STATE_VISIBILITY_DELAY_MS } from '@/components/brand'
import { useSaveTaskGenerationResultMutation } from '@/features/projects/hooks/use-projects'
import { extractTocHeadings } from '@/features/prd/domain/document-identity'
import type { PrdDocument } from '@/schemas/prd'
import type { ProjectRecord } from '@/schemas/project'
import type { AcWorkspaceState } from '@/schemas/ac'
import type { ProjectService } from '@/services/projects'
import type { TaskGenerationService } from '@/services/task-generation'
import type { DurableGenerationHandle } from '@/services/prd-generation'
import type { TaskGenerationResult } from '@/schemas/task'
import { computeCoverage, validateAcWorkspace } from '../domain/criteria'
import { detectWorkspaceDrift } from '../domain/drift'

function isDurableTaskResult(
  result: TaskGenerationResult | DurableGenerationHandle,
): result is DurableGenerationHandle {
  return 'mode' in result && result.mode === 'durable'
}

export interface TaskGenerationState {
  phase: 'generating' | 'error'
  operationId: string
  message?: string
  /**
   * Distinguishes a precondition guard or a persistence failure from a real
   * generation failure so the error view never claims unsaved state is saved.
   */
  failureKind?: 'generation' | 'save-failed' | 'precondition'
}

export interface UseTaskGenerationOptions {
  project: ProjectRecord | null
  ownerId: string
  projectService: ProjectService
  taskGenerationService: TaskGenerationService
  taskGenerationDelayMs?: number
  /** Live AC workspace snapshot (AC: editor ref; Design: committed record). */
  getSnapshot: () => AcWorkspaceState
  /** Persist the snapshot before generating; false blocks generation. */
  persistSnapshot: (snapshot: AcWorkspaceState) => Promise<boolean>
  /** Unacknowledged Spec drift blocks generation: AC opens its review dialog, Design navigates to AC. */
  onDriftReviewRequired: () => void
  onNavigateToTasks: () => void | Promise<void>
  onGenerationStart?: () => void
}

/**
 * Shared task-generation controller (R38.36.4 follow-up): previously owned by
 * the AC workspace session, which forced the Design page's "Generate build plan"
 * button to navigate to the AC tab with a mount intent just to run this.
 * Both workspaces now run it in place; success navigates to Tasks.
 */
export function useTaskGeneration({
  project,
  ownerId,
  projectService,
  taskGenerationService,
  taskGenerationDelayMs,
  getSnapshot,
  persistSnapshot,
  onDriftReviewRequired,
  onNavigateToTasks,
  onGenerationStart,
}: UseTaskGenerationOptions) {
  const saveTaskMutation = useSaveTaskGenerationResultMutation(ownerId, projectService)
  const [taskGeneration, setTaskGeneration] = useState<TaskGenerationState | null>(null)
  const [isTaskGenerationVisible, setIsTaskGenerationVisible] = useState(false)
  const taskAbortRef = useRef<AbortController | null>(null)
  const taskSeqRef = useRef(0)
  const taskStartRef = useRef(false)
  const taskGenerationVisibilityTimerRef = useRef<number | null>(null)

  useEffect(
    () => () => {
      taskSeqRef.current += 1
      taskAbortRef.current?.abort()
      clearTimeout(taskGenerationVisibilityTimerRef.current ?? undefined)
    },
    [],
  )

  const resetTaskGeneration = useCallback(() => {
    taskSeqRef.current += 1
    taskAbortRef.current?.abort()
    taskAbortRef.current = null
    taskStartRef.current = false
    if (taskGenerationVisibilityTimerRef.current) {
      clearTimeout(taskGenerationVisibilityTimerRef.current)
      taskGenerationVisibilityTimerRef.current = null
    }
    setIsTaskGenerationVisible(false)
    setTaskGeneration(null)
  }, [])

  const runTaskGeneration = useCallback(
    async (activeDocument: PrdDocument) => {
      if (!project || taskStartRef.current) return
      if (project.taskWorkspaceState || project.taskGenerationResult) {
        await onNavigateToTasks()
        return
      }
      onGenerationStart?.()
      taskStartRef.current = true
      const operationId = `taskgen_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
      const requestId = taskSeqRef.current + 1
      taskSeqRef.current = requestId
      const snapshot = getSnapshot()
      const revisions = {
        projectId: project.id,
        sourcePrdRevision: activeDocument.documentRevision,
        sourceAcRevision: snapshot.revision,
        sourceFeatureRevision: project.featureCanvasState?.hierarchyRevision ?? '',
        sourceStackRevision: project.techStackDraft?.stackRevision ?? '',
        sourceDesignVersionId: project.designGenerationResult?.versionId ?? '',
      }
      const controller = new AbortController()
      taskAbortRef.current = controller
      setTaskGeneration({ phase: 'generating', operationId })
      setIsTaskGenerationVisible(false)
      clearTimeout(taskGenerationVisibilityTimerRef.current ?? undefined)
      taskGenerationVisibilityTimerRef.current = window.setTimeout(() => {
        taskGenerationVisibilityTimerRef.current = null
        if (
          !controller.signal.aborted &&
          requestId === taskSeqRef.current &&
          taskAbortRef.current === controller
        ) {
          setIsTaskGenerationVisible(true)
        }
      }, GENERATION_STATE_VISIBILITY_DELAY_MS)
      try {
        const isPersisted = await persistSnapshot(snapshot)
        if (requestId !== taskSeqRef.current || controller.signal.aborted) return
        if (!isPersisted) {
          taskStartRef.current = false
          setTaskGeneration({
            phase: 'error',
            operationId,
            failureKind: 'save-failed',
            message:
              'Acceptance criteria could not be saved before task generation. Retry the save, then try again.',
          })
          return
        }

        const result = await taskGenerationService.generateTasks({
          project,
          workspace: snapshot,
          operationId,
          ...revisions,
          signal: controller.signal,
          delayMs: taskGenerationDelayMs,
        })
        if (requestId !== taskSeqRef.current || controller.signal.aborted) {
          return
        }
        if (isDurableTaskResult(result)) {
          // The server owns the operation; accept its stored result through the
          // canonical acceptance boundary instead of a browser artifact write.
          await projectService.acceptBuildGeneration({
            ownerId,
            projectId: project.id,
            operationId: result.operationId,
          })
          if (requestId !== taskSeqRef.current || controller.signal.aborted) return
          taskStartRef.current = false
          await onNavigateToTasks()
          if (requestId === taskSeqRef.current && !controller.signal.aborted) {
            setTaskGeneration(null)
            setIsTaskGenerationVisible(false)
          }
          return
        }
        if (
          result.projectId !== project.id ||
          result.sourceAcRevision !== getSnapshot().revision ||
          result.sourcePrdRevision !== revisions.sourcePrdRevision
        ) {
          if (!controller.signal.aborted && requestId === taskSeqRef.current) {
            setTaskGeneration({
              phase: 'error',
              operationId,
              failureKind: 'precondition',
              message:
                'The Spec or acceptance criteria changed during generation. The existing task artifact, if any, was preserved.',
            })
            taskStartRef.current = false
          }
          return
        }
        const latestProject = await projectService.getProject({
          ownerId,
          projectId: project.id,
        })
        if (requestId !== taskSeqRef.current || controller.signal.aborted) return
        if (latestProject?.taskWorkspaceState || latestProject?.taskGenerationResult) {
          taskStartRef.current = false
          await onNavigateToTasks()
          if (requestId === taskSeqRef.current && !controller.signal.aborted) {
            setTaskGeneration(null)
            setIsTaskGenerationVisible(false)
          }
          return
        }
        await saveTaskMutation.mutateAsync({ projectId: project.id, result })
        if (requestId !== taskSeqRef.current || controller.signal.aborted) return
        taskStartRef.current = false
        await onNavigateToTasks()
        if (requestId === taskSeqRef.current && !controller.signal.aborted) {
          setTaskGeneration(null)
          setIsTaskGenerationVisible(false)
        }
      } catch (error) {
        if (requestId !== taskSeqRef.current || controller.signal.aborted) {
          return
        }
        setTaskGeneration({
          phase: 'error',
          operationId,
          message: error instanceof Error ? error.message : undefined,
        })
        taskStartRef.current = false
      } finally {
        if (taskGenerationVisibilityTimerRef.current) {
          clearTimeout(taskGenerationVisibilityTimerRef.current)
          taskGenerationVisibilityTimerRef.current = null
        }
        if (taskAbortRef.current === controller) taskAbortRef.current = null
      }
    },
    [
      project,
      ownerId,
      projectService,
      taskGenerationService,
      taskGenerationDelayMs,
      getSnapshot,
      persistSnapshot,
      onNavigateToTasks,
      onGenerationStart,
      saveTaskMutation,
    ],
  )

  const startTaskGeneration = useCallback(async () => {
    if (!project || taskStartRef.current || taskGeneration?.phase === 'generating') return
    if (project.taskWorkspaceState || project.taskGenerationResult) {
      await onNavigateToTasks()
      return
    }
    const snapshot = getSnapshot()
    const featureNodes = project.featureCanvasState?.nodes ?? []
    const coverage = computeCoverage(snapshot.criteria, featureNodes)
    if (coverage.uncovered.length > 0) {
      setTaskGeneration({
        phase: 'error',
        operationId: '',
        failureKind: 'precondition',
        message: `Add acceptance criteria linked to these confirmed features before generating tasks: ${coverage.uncovered.map((feature) => feature.title).join(', ')}.`,
      })
      return
    }
    const document = project.prdWorkspaceState?.document ?? null
    const validRequirementIds = new Set(
      document ? extractTocHeadings(document.content).map((heading) => heading.sectionId) : [],
    )
    const validFeatureIds = new Set(
      featureNodes.filter((node) => node.kind === 'feature').map((node) => node.id),
    )
    const blockingIssues = validateAcWorkspace(snapshot, project.id, {
      validFeatureIds,
      validRequirementIds,
    }).filter((issue) => issue.severity === 'error')
    if (blockingIssues.length > 0) {
      setTaskGeneration({
        phase: 'error',
        operationId: '',
        failureKind: 'precondition',
        message: `Acceptance criteria need repair before task generation: ${blockingIssues.map((issue) => issue.message).join(' ')}`,
      })
      return
    }
    if (!document) {
      setTaskGeneration({
        phase: 'error',
        operationId: '',
        failureKind: 'precondition',
        message: 'A confirmed Spec is required before generating tasks.',
      })
      return
    }
    const drift = detectWorkspaceDrift(
      snapshot.source,
      document,
      project.downstreamArtifactStatus?.affectedRequirementIds ?? [],
    )
    if (
      drift.hasDrift &&
      project.downstreamArtifactStatus?.acknowledgedPrdRevision !== document.meaningfulRevision
    ) {
      onDriftReviewRequired()
      return
    }
    await runTaskGeneration(document)
  }, [
    project,
    taskGeneration,
    getSnapshot,
    onDriftReviewRequired,
    onNavigateToTasks,
    runTaskGeneration,
  ])

  return {
    taskGeneration,
    isTaskGenerationVisible,
    startTaskGeneration,
    runTaskGeneration,
    resetTaskGeneration,
  }
}
