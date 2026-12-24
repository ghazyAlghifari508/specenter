import { useEffect, useRef, useState } from 'react'
import { createDeferred } from '@/lib/deferred'
import type { GetAiOperationStatusResult } from '@/schemas/ai'
import type { ProjectRecord } from '@/schemas/project'
import type { FeatureGenerationHandoff } from '@/schemas/tech-stack'
import {
  getAiOperationStatusFn,
  recoverFeatureGenerationFn,
  startFeatureGenerationFn,
} from '@/services/ai-functions'
import { useCompleteTechStackMutation } from '@/features/projects/hooks/use-projects'
import type { ProjectService } from '@/services/projects'

export type ScopeErrorCategory = 'generation' | 'save' | 'reconnect' | 'prerequisite'

export interface ScopeGenerationError {
  category: ScopeErrorCategory
  message: string
}

export type ScopeGenerationStatus =
  | 'idle'
  | 'recovering'
  | 'active'
  | 'accepting'
  | 'failed'
  | 'ready'

export type ScopeCanvasPresentation = 'skeleton' | 'ready' | 'error'

export interface ScopeGenerationInput {
  project: ProjectRecord | null
  ownerId: string
  projectService: ProjectService
  /** False for reference mode and non-server (mock) project services. */
  enabled: boolean
  /** Canonical artifact already present (including a legacy handoff seed). */
  hasAcceptedArtifact?: boolean
}

export interface ScopeGenerationState {
  status: ScopeGenerationStatus
  error: ScopeGenerationError | null
  presentation: ScopeCanvasPresentation
  /** True while the canonical feature artifact is accepted and current. */
  hasAcceptedFeatures: boolean
  retry: () => void
}

const POLL_INTERVAL_MS = 1000
const POLL_DEADLINE_MS = 5 * 60_000

function waitWithSignal(ms: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) {
    return Promise.resolve()
  }
  const { promise, resolve } = createDeferred<void>()
  const finish = () => {
    clearTimeout(timer)
    signal.removeEventListener('abort', finish)
    resolve()
  }
  const timer = setTimeout(finish, ms)
  signal.addEventListener('abort', finish, { once: true })
  return promise
}

export function hasAcceptedFeatureHierarchy(project: ProjectRecord | null): boolean {
  const canvas = project?.featureCanvasState
  return Boolean(
    project?.planningStage === 'features' &&
    canvas &&
    canvas.nodes.some((node) => node.kind === 'module'),
  )
}

/**
 * Single page-level authority for durable Feature Generation recovery,
 * polling, and canonical acceptance. Presentation skeletons are derived from
 * this state; no skeleton data ever enters the canonical project record.
 */
export function useScopeGeneration(input: ScopeGenerationInput): ScopeGenerationState {
  const { project, ownerId, projectService, enabled, hasAcceptedArtifact } = input
  const completeTechStack = useCompleteTechStackMutation(ownerId, projectService)
  const [status, setStatus] = useState<ScopeGenerationStatus>('idle')
  const [error, setError] = useState<ScopeGenerationError | null>(null)
  const [attempt, setAttempt] = useState(0)

  const projectRef = useRef(project)
  projectRef.current = project
  const completeRef = useRef(completeTechStack)
  completeRef.current = completeTechStack
  const pendingHandoffRef = useRef<FeatureGenerationHandoff | null>(null)

  const projectId = project?.id ?? null
  const planningStage = project?.planningStage ?? null
  const hasAcceptedFeatures = hasAcceptedArtifact ?? hasAcceptedFeatureHierarchy(project)
  const canRecover = Boolean(project?.techStackDraft && project.confirmedDiscovery)

  useEffect(() => {
    if (!enabled || !projectId || !canRecover) {
      return undefined
    }
    if (hasAcceptedFeatures) {
      pendingHandoffRef.current = null
      setError(null)
      setStatus('ready')
      return undefined
    }
    if (planningStage === 'workspace') {
      return undefined
    }

    let cancelled = false
    const controller = new AbortController()

    const accept = async (handoff: FeatureGenerationHandoff) => {
      const current = projectRef.current
      if (!current?.techStackDraft) return
      if (cancelled) return
      setStatus('accepting')
      try {
        await completeRef.current.mutateAsync({
          projectId: current.id,
          techStackDraft: current.techStackDraft,
          featureGenerationHandoff: handoff,
          expectedRevision: current.revision,
          expectedWriteRevision: current.techStackWriteRevision,
        })
        if (cancelled) return
        pendingHandoffRef.current = null
        setError(null)
        setStatus('ready')
      } catch (caught) {
        if (cancelled) return
        const message = caught instanceof Error ? caught.message : ''
        if (/changed in another tab|no longer valid/i.test(message)) {
          pendingHandoffRef.current = null
          setError({ category: 'prerequisite', message: "Couldn't generate features." })
        } else {
          // Keep the validated provider result so Retry saves it without
          // requesting the provider again.
          pendingHandoffRef.current = handoff
          setError({ category: 'save', message: "Couldn't save features." })
        }
        setStatus('failed')
      }
    }

    const poll = async (operationId: string) => {
      if (cancelled) return
      setStatus('active')
      const deadline = Date.now() + POLL_DEADLINE_MS
      while (!cancelled && Date.now() < deadline) {
        let result: GetAiOperationStatusResult
        try {
          result = await getAiOperationStatusFn({
            data: { operationId },
            signal: controller.signal,
          })
        } catch {
          if (cancelled || controller.signal.aborted) return
          setError({ category: 'reconnect', message: "Couldn't reconnect to generation." })
          setStatus('failed')
          return
        }
        if (cancelled || controller.signal.aborted) return
        if (!result.ok) {
          setError({ category: 'reconnect', message: "Couldn't reconnect to generation." })
          setStatus('failed')
          return
        }
        const operation = result.operation
        if (
          operation.status === 'queued' ||
          operation.status === 'running' ||
          operation.status === 'cancellation_requested'
        ) {
          await waitWithSignal(POLL_INTERVAL_MS, controller.signal)
          continue
        }
        if (
          operation.status === 'succeeded' &&
          operation.result?.operationType === 'tech-stack.generate-features'
        ) {
          await accept(operation.result.result)
          return
        }
        const prerequisite =
          operation.errorCode === 'stale' ||
          operation.errorCode === 'invalid' ||
          operation.errorCode === 'conflict'
        setError({
          category: prerequisite ? 'prerequisite' : 'generation',
          message: "Couldn't generate features.",
        })
        setStatus('failed')
        return
      }
      if (!cancelled) {
        setError({ category: 'reconnect', message: "Couldn't reconnect to generation." })
        setStatus('failed')
      }
    }

    const run = async () => {
      if (pendingHandoffRef.current) {
        await accept(pendingHandoffRef.current)
        return
      }
      setError(null)
      setStatus('recovering')
      let recoveredOperationId: string | null = null
      try {
        const recovered = await recoverFeatureGenerationFn({
          data: { projectId },
          signal: controller.signal,
        })
        if (cancelled || controller.signal.aborted) return
        if (!recovered.ok) {
          setError({ category: 'reconnect', message: "Couldn't reconnect to generation." })
          setStatus('failed')
          return
        }
        recoveredOperationId = recovered.operationId
      } catch {
        if (cancelled || controller.signal.aborted) return
        setError({ category: 'reconnect', message: "Couldn't reconnect to generation." })
        setStatus('failed')
        return
      }

      if (recoveredOperationId) {
        await poll(recoveredOperationId)
        return
      }

      if (attempt === 0) {
        // Direct entry with neither an artifact nor a recoverable operation.
        setError({ category: 'generation', message: "Couldn't generate features." })
        setStatus('failed')
        return
      }

      const current = projectRef.current
      if (!current?.techStackDraft) return
      setStatus('recovering')
      try {
        const started = await startFeatureGenerationFn({
          data: {
            projectId,
            operationId: globalThis.crypto.randomUUID(),
            expectedStackWriteRevision: current.techStackWriteRevision ?? 0,
          },
          signal: controller.signal,
        })
        if (cancelled || controller.signal.aborted) return
        if (!started.ok) {
          setError({
            category:
              started.reason === 'stale' ||
              started.reason === 'invalid' ||
              started.reason === 'conflict'
                ? 'prerequisite'
                : 'generation',
            message: "Couldn't generate features.",
          })
          setStatus('failed')
          return
        }
        if (started.reused) {
          setStatus('ready')
          return
        }
        await poll(started.operationId)
      } catch {
        if (cancelled || controller.signal.aborted) return
        setError({ category: 'generation', message: "Couldn't generate features." })
        setStatus('failed')
      }
    }

    void run()
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [attempt, canRecover, enabled, hasAcceptedFeatures, planningStage, projectId])

  const retry = () => {
    setError(null)
    setStatus('recovering')
    setAttempt((value) => value + 1)
  }

  const presentation: ScopeCanvasPresentation = hasAcceptedFeatures
    ? 'ready'
    : status === 'failed'
      ? 'error'
      : 'skeleton'

  return {
    status,
    error,
    presentation,
    hasAcceptedFeatures,
    retry,
  }
}
