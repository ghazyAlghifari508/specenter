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
import { type ScopeProvisionalProgress } from '../domain/generation/provisional-scope'
import { computeHierarchyCounts, type HierarchyCounts } from '../domain/hierarchy-selectors'
import {
  createOperationEventGuard,
  type ProgressiveOperationPhase,
} from '../domain/progressive-graph'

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

export type ScopeCanvasPresentation = 'skeleton' | 'progressive' | 'ready' | 'error'

export interface ScopeGenerationInput {
  project: ProjectRecord | null
  ownerId: string
  projectService: ProjectService
  /** False for reference mode and non-server (mock) project services. */
  enabled: boolean
  /** Canonical artifact already present and current for the active planning stage. */
  hasAcceptedArtifact?: boolean
  /** Called with the canonical updated project record after acceptance saves. */
  onAccepted?: (project: ProjectRecord) => void
}

export interface ScopeGenerationState {
  status: ScopeGenerationStatus
  phase: ProgressiveOperationPhase
  operationId: string | null
  provisional: ScopeProvisionalProgress | null
  hasPartialDraft: boolean
  isGenerating: boolean
  isActive: boolean
  counts: HierarchyCounts & { unresolvedRefCount: number }
  statusLabel: string
  error: ScopeGenerationError | null
  presentation: ScopeCanvasPresentation
  /** True while the canonical feature artifact is accepted and current. */
  hasAcceptedFeatures: boolean
  retry: () => void
}

const POLL_INTERVAL_MS = 750
const POLL_DEADLINE_MS = 5 * 60_000

const EMPTY_COUNTS: HierarchyCounts & { unresolvedRefCount: number } = {
  moduleCount: 0,
  featureCount: 0,
  subfeatureCount: 0,
  unresolvedRefCount: 0,
}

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

function deriveStatusLabel(input: {
  phase: ProgressiveOperationPhase
  counts: HierarchyCounts
  hasPartialDraft: boolean
}): string {
  switch (input.phase) {
    case 'preparing':
      return 'Preparing your feature map'
    case 'generating':
      if (input.counts.moduleCount === 0) return 'Generating areas'
      if (input.counts.featureCount === 0) return 'Generating capabilities'
      if (input.counts.subfeatureCount === 0) return 'Generating behaviors'
      return 'Generating feature map'
    case 'validating':
      return 'Validating your feature map'
    case 'persisting':
      return 'Saving your scope'
    case 'completed':
      return 'Scope ready'
    case 'cancelled':
      return 'Scope generation cancelled'
    case 'failed':
      return input.hasPartialDraft ? 'Scope generation interrupted' : "Couldn't generate features"
    case 'idle':
      return ''
  }
}

/**
 * Single page-level authority for durable Scope generation recovery,
 * progressive polling, partial draft preservation, and canonical acceptance.
 *
 * Provisional nodes stay strictly separate from `useFeatureCanvasStore` so an
 * incomplete draft can never overwrite a previously confirmed Scope, be
 * autosaved as canonical data, or unlock downstream Spec generation.
 */
export function useScopeGeneration(input: ScopeGenerationInput): ScopeGenerationState {
  const { project, ownerId, projectService, enabled, hasAcceptedArtifact, onAccepted } = input
  const completeTechStack = useCompleteTechStackMutation(ownerId, projectService)
  const [status, setStatus] = useState<ScopeGenerationStatus>('idle')
  const [phase, setPhase] = useState<ProgressiveOperationPhase>('idle')
  const [operationId, setOperationId] = useState<string | null>(null)
  const [provisional, setProvisional] = useState<ScopeProvisionalProgress | null>(null)
  const [error, setError] = useState<ScopeGenerationError | null>(null)
  const [attempt, setAttempt] = useState(0)

  const projectRef = useRef(project)
  projectRef.current = project
  const completeRef = useRef(completeTechStack)
  completeRef.current = completeTechStack
  const onAcceptedRef = useRef(onAccepted)
  onAcceptedRef.current = onAccepted
  const pendingHandoffRef = useRef<FeatureGenerationHandoff | null>(null)
  const eventGuardRef = useRef(createOperationEventGuard())
  const provisionalRef = useRef<ScopeProvisionalProgress | null>(null)
  provisionalRef.current = provisional
  const lastProjectIdRef = useRef<string | null>(null)

  const projectId = project?.id ?? null
  const planningStage = project?.planningStage ?? null
  const hasAcceptedFeatures = hasAcceptedArtifact ?? hasAcceptedFeatureHierarchy(project)
  const canRecover = Boolean(project?.techStackDraft && project.confirmedDiscovery)

  // Reset transient state strictly when switching to a different project.
  useEffect(() => {
    if (lastProjectIdRef.current === projectId) return
    lastProjectIdRef.current = projectId
    pendingHandoffRef.current = null
    eventGuardRef.current.reset()
    setOperationId(null)
    setProvisional(null)
    setError(null)
    setPhase('idle')
    setStatus('idle')
  }, [projectId])

  useEffect(() => {
    if (!enabled || !projectId || !canRecover) {
      return undefined
    }
    if (hasAcceptedFeatures) {
      pendingHandoffRef.current = null
      eventGuardRef.current.reset()
      setProvisional(null)
      setOperationId(null)
      setError(null)
      setPhase('completed')
      setStatus('ready')
      return undefined
    }
    if (planningStage === 'workspace') {
      return undefined
    }

    let cancelled = false
    const controller = new AbortController()

    const applyProvisionalIfCurrent = (
      nextOperationId: string,
      snapshot: ScopeProvisionalProgress | undefined,
    ) => {
      if (!snapshot || cancelled) return
      if (snapshot.projectId !== projectId || snapshot.operationId !== nextOperationId) return
      if (!eventGuardRef.current.accept(nextOperationId, snapshot.sequence)) return
      setProvisional(snapshot)
      if (snapshot.stage === 'validating') {
        setPhase('validating')
      } else {
        setPhase('generating')
      }
    }

    const hasNodes = (snapshot: ScopeProvisionalProgress | null) =>
      Boolean(snapshot && snapshot.nodes.some((node) => node.kind !== 'project'))

    const accept = async (handoff: FeatureGenerationHandoff) => {
      const current = projectRef.current
      if (!current?.techStackDraft) return
      if (cancelled) return
      setPhase('persisting')
      setStatus('accepting')
      try {
        const updated = await completeRef.current.mutateAsync({
          projectId: current.id,
          techStackDraft: current.techStackDraft,
          featureGenerationHandoff: handoff,
          expectedRevision: current.revision,
          expectedWriteRevision: current.techStackWriteRevision,
        })
        if (cancelled) return
        pendingHandoffRef.current = null
        eventGuardRef.current.reset()
        setProvisional(null)
        setError(null)
        setPhase('completed')
        setStatus('ready')
        onAcceptedRef.current?.(updated)
      } catch (caught) {
        if (cancelled) return
        const message = caught instanceof Error ? caught.message : ''
        if (/changed in another tab|no longer valid/i.test(message)) {
          pendingHandoffRef.current = null
          setError({
            category: 'prerequisite',
            message: 'Requirements changed while saving your scope. Review Tech Stack to retry.',
          })
        } else {
          // Keep the validated provider result so Retry saves it without
          // requesting the provider again.
          pendingHandoffRef.current = handoff
          setError({
            category: 'save',
            message: hasNodes(provisionalRef.current)
              ? "Couldn't save your scope. Your generated features have been preserved."
              : "Couldn't save features.",
          })
        }
        setPhase('failed')
        setStatus('failed')
      }
    }

    const poll = async (activeOperationId: string) => {
      if (cancelled) return
      eventGuardRef.current.activate(activeOperationId)
      setOperationId(activeOperationId)
      setStatus('active')
      setPhase('generating')
      const deadline = Date.now() + POLL_DEADLINE_MS
      while (!cancelled && Date.now() < deadline) {
        let result: GetAiOperationStatusResult
        try {
          result = await getAiOperationStatusFn({
            data: { operationId: activeOperationId },
            signal: controller.signal,
          })
        } catch {
          if (cancelled || controller.signal.aborted) return
          setError({
            category: 'reconnect',
            message: hasNodes(provisionalRef.current)
              ? "Couldn't reconnect to generation. Your generated features have been preserved."
              : "Couldn't reconnect to generation.",
          })
          setPhase('failed')
          setStatus('failed')
          return
        }
        if (cancelled || controller.signal.aborted) return
        if (!result.ok) {
          setError({
            category: 'reconnect',
            message: hasNodes(provisionalRef.current)
              ? "Couldn't reconnect to generation. Your generated features have been preserved."
              : "Couldn't reconnect to generation.",
          })
          setPhase('failed')
          setStatus('failed')
          return
        }
        const operation = result.operation
        if (!eventGuardRef.current.isCurrent(operation.id)) {
          return
        }
        applyProvisionalIfCurrent(operation.id, operation.progress?.features)

        if (
          operation.status === 'queued' ||
          operation.status === 'running' ||
          operation.status === 'cancellation_requested'
        ) {
          if (operation.status === 'queued' && !hasNodes(provisionalRef.current)) {
            setPhase('preparing')
          }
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
        const isCancelledOp = operation.status === 'cancelled'
        const keptNodes =
          hasNodes(operation.progress?.features ?? null) || hasNodes(provisionalRef.current)
        setError({
          category: prerequisite ? 'prerequisite' : 'generation',
          message: keptNodes
            ? isCancelledOp
              ? 'Scope generation cancelled. Your generated features have been preserved.'
              : 'Scope generation interrupted. Your generated features have been preserved.'
            : isCancelledOp
              ? 'Scope generation cancelled.'
              : "Couldn't generate features.",
        })
        setPhase(isCancelledOp ? 'cancelled' : 'failed')
        setStatus('failed')
        return
      }
      if (!cancelled) {
        setError({
          category: 'reconnect',
          message: hasNodes(provisionalRef.current)
            ? "Couldn't reconnect to generation. Your generated features have been preserved."
            : "Couldn't reconnect to generation.",
        })
        setPhase('failed')
        setStatus('failed')
      }
    }

    const restorePartialOperation = async (partialOpId: string) => {
      eventGuardRef.current.activate(partialOpId)
      setOperationId(partialOpId)
      let result: GetAiOperationStatusResult
      try {
        result = await getAiOperationStatusFn({
          data: { operationId: partialOpId },
          signal: controller.signal,
        })
      } catch {
        if (cancelled || controller.signal.aborted) return
        setError({ category: 'reconnect', message: "Couldn't reconnect to generation." })
        setPhase('failed')
        setStatus('failed')
        return
      }
      if (cancelled || controller.signal.aborted) return
      if (!result.ok || !eventGuardRef.current.isCurrent(result.operation.id)) {
        setError({ category: 'generation', message: "Couldn't generate features." })
        setPhase('failed')
        setStatus('failed')
        return
      }
      const snapshot = result.operation.progress?.features
      if (snapshot) {
        applyProvisionalIfCurrent(result.operation.id, snapshot)
      }
      const isCancelledOp = result.operation.status === 'cancelled'
      setError({
        category: 'generation',
        message: hasNodes(snapshot ?? null)
          ? isCancelledOp
            ? 'Scope generation cancelled. Your generated features have been preserved.'
            : 'Scope generation interrupted. Your generated features have been preserved.'
          : "Couldn't generate features.",
      })
      setPhase(isCancelledOp ? 'cancelled' : 'failed')
      setStatus('failed')
    }

    const run = async () => {
      if (pendingHandoffRef.current) {
        await accept(pendingHandoffRef.current)
        return
      }
      setError(null)
      setStatus('recovering')
      setPhase('preparing')
      let recoveredOperationId: string | null = null
      let partialOperationId: string | null = null
      try {
        const recovered = await recoverFeatureGenerationFn({
          data: { projectId },
          signal: controller.signal,
        })
        if (cancelled || controller.signal.aborted) return
        if (!recovered.ok) {
          setError({ category: 'reconnect', message: "Couldn't reconnect to generation." })
          setPhase('failed')
          setStatus('failed')
          return
        }
        recoveredOperationId = recovered.operationId
        partialOperationId =
          'partialOperationId' in recovered && typeof recovered.partialOperationId === 'string'
            ? recovered.partialOperationId
            : null
      } catch {
        if (cancelled || controller.signal.aborted) return
        setError({ category: 'reconnect', message: "Couldn't reconnect to generation." })
        setPhase('failed')
        setStatus('failed')
        return
      }

      if (recoveredOperationId) {
        await poll(recoveredOperationId)
        return
      }

      if (attempt === 0) {
        if (partialOperationId) {
          await restorePartialOperation(partialOperationId)
          return
        }
        // Direct entry with neither an artifact nor a recoverable operation.
        setError({ category: 'generation', message: "Couldn't generate features." })
        setPhase('failed')
        setStatus('failed')
        return
      }

      const current = projectRef.current
      if (!current?.techStackDraft) return
      setStatus('recovering')
      setPhase('preparing')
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
            message: hasNodes(provisionalRef.current)
              ? "Couldn't restart scope generation. Your generated features have been preserved."
              : "Couldn't generate features.",
          })
          setPhase('failed')
          setStatus('failed')
          return
        }
        if (started.reused) {
          setPhase('completed')
          setStatus('ready')
          return
        }
        await poll(started.operationId)
      } catch {
        if (cancelled || controller.signal.aborted) return
        setError({
          category: 'generation',
          message: hasNodes(provisionalRef.current)
            ? "Couldn't restart scope generation. Your generated features have been preserved."
            : "Couldn't generate features.",
        })
        setPhase('failed')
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
    setPhase('preparing')
    setStatus('recovering')
    setAttempt((value) => value + 1)
  }

  const hasPartialDraft = Boolean(
    provisional && provisional.nodes.some((node) => node.kind !== 'project'),
  )
  const counts = provisional
    ? {
        ...computeHierarchyCounts(provisional.nodes),
        unresolvedRefCount: provisional.unresolvedRefCount,
      }
    : EMPTY_COUNTS
  const isGenerating = status === 'recovering' || status === 'active'
  const isActive = isGenerating || status === 'accepting'
  const presentation: ScopeCanvasPresentation = hasAcceptedFeatures
    ? 'ready'
    : status === 'failed'
      ? 'error'
      : 'progressive'
  const statusLabel = deriveStatusLabel({ phase, counts, hasPartialDraft })

  return {
    status,
    phase,
    operationId,
    provisional,
    hasPartialDraft,
    isGenerating,
    isActive,
    counts,
    statusLabel,
    error,
    presentation,
    hasAcceptedFeatures,
    retry,
  }
}
