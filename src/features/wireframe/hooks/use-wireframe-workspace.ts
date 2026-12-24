import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ProjectRecord } from '@/schemas/project'
import type { ProjectFeatureCanvasState } from '@/features/feature-canvas/domain/hierarchy-schema'
import type {
  CanvasSaveStatus,
  CanvasToolMode,
} from '@/features/feature-canvas/store/feature-canvas-store'
import {
  useSaveWireframeMutation,
  useUpdateWireframeCanvasMutation,
} from '@/features/projects/hooks/use-projects'
import type { ProjectService } from '@/services/projects'
import {
  serverWireframeGenerationService,
  type WireframeGenerationService,
} from '@/services/wireframe-generation-client'
import {
  commandSetWireframeDevice,
  commandSetWireframeViewport,
  resolveWireframeSelectedPage,
} from '../domain/wireframe-commands'
import {
  resolveProjectWireframe,
  type ProjectWireframeResolution,
} from '../domain/wireframe-migration'
import {
  buildWireframeSourceSnapshot,
  type WireframeSourceSnapshot,
} from '../domain/wireframe-source'
import { createDeferred } from '@/lib/deferred'
import { getAiOperationStatusFn } from '@/services/ai-functions'
import type {
  ProjectWireframeState,
  WireframeDevice,
  WireframeViewportState,
} from '../domain/wireframe-schema'

export type WireframeGenerationStatus = 'idle' | 'skeleton' | 'ready' | 'error' | 'dependency'

export interface WireframeWorkspaceInput {
  project: ProjectRecord | null
  canvasState?: ProjectFeatureCanvasState | null
  ownerId: string
  projectService: ProjectService
  referenceMode: boolean
  initialize?: boolean
  /** Whether this surface may start/recover provider execution. */
  generationEnabled?: boolean
  /** Accepted Feature Canvas dependency for Wireframe structure. */
  featureDependency?: 'pending' | 'ready' | 'failed'
  wireframeGenerationService?: WireframeGenerationService
}

export interface WireframeWorkspace {
  snapshot: WireframeSourceSnapshot | null
  state: ProjectWireframeState | null
  insufficientReason: string | null
  generationStatus: WireframeGenerationStatus
  generationError: string | null
  retryGeneration: () => void
  saveStatus: CanvasSaveStatus
  saveErrorMessage: string | null
  selectedPageId: string | null
  selectedSectionId: string | null
  toolMode: CanvasToolMode
  fitViewNonce: number
  setToolMode: (mode: CanvasToolMode) => void
  selectPage: (pageId: string | null) => void
  selectSection: (pageId: string, sectionId: string) => void
  clearSectionSelection: () => void
  setViewport: (viewport: WireframeViewportState) => void
  persistNow: () => Promise<boolean>
  setPageDevice: (pageId: string, device: WireframeDevice) => string | undefined
  fitAllFrames: () => void
}

const CONTENT_SAVE_DEBOUNCE_MS = 550
const CANVAS_SAVE_DEBOUNCE_MS = 350

export function useWireframeWorkspace(input: WireframeWorkspaceInput): WireframeWorkspace {
  const {
    project,
    canvasState,
    ownerId,
    projectService,
    referenceMode,
    initialize = true,
    generationEnabled,
    featureDependency = 'ready',
    wireframeGenerationService = serverWireframeGenerationService,
  } = input
  const effectiveGenerationEnabled = generationEnabled ?? initialize
  const projectId = project?.id ?? null
  const saveMutation = useSaveWireframeMutation(ownerId, projectService)
  const canvasMutation = useUpdateWireframeCanvasMutation(ownerId, projectService)

  const [state, setState] = useState<ProjectWireframeState | null>(null)
  const [insufficientReason, setInsufficientReason] = useState<string | null>(null)
  const [saveStatus, setSaveStatus] = useState<CanvasSaveStatus>('saved')
  const [saveErrorMessage, setSaveErrorMessage] = useState<string | null>(null)
  const [selectedPageId, setSelectedPageIdState] = useState<string | null>(null)
  const [selectedSectionId, setSelectedSectionIdState] = useState<string | null>(null)
  const [toolMode, setToolMode] = useState<CanvasToolMode>('select')
  const [fitViewNonce, setFitViewNonce] = useState(0)
  const [generationStatus, setGenerationStatus] = useState<WireframeGenerationStatus>('idle')
  const [generationError, setGenerationError] = useState<string | null>(null)
  const [generationAttempt, setGenerationAttempt] = useState(0)

  const projectRef = useRef<ProjectRecord | null>(project)
  const canvasStateRef = useRef<ProjectFeatureCanvasState | null | undefined>(canvasState)
  const stateRef = useRef<ProjectWireframeState | null>(null)
  const initializedProjectRef = useRef<string | null>(null)
  const hasPersistedRef = useRef(false)
  const saveStatusRef = useRef<CanvasSaveStatus>('saved')
  const mountedRef = useRef(true)
  const contentTimerRef = useRef<number | null>(null)
  const canvasTimerRef = useRef<number | null>(null)
  const canvasDirtyRef = useRef(false)
  const lastPersistedCanvasRef = useRef<string | null>(null)
  const saveChainRef = useRef<Promise<void>>(Promise.resolve())
  const savedRevisionRef = useRef<number | undefined>(undefined)
  const scheduleCanvasSaveRef = useRef<() => void>(() => undefined)
  const saveMutationRef = useRef(saveMutation)
  const canvasMutationRef = useRef(canvasMutation)
  const generationControllerRef = useRef<AbortController | null>(null)
  const generationKeyRef = useRef<string | null>(null)

  projectRef.current = project
  canvasStateRef.current = canvasState
  saveMutationRef.current = saveMutation
  canvasMutationRef.current = canvasMutation

  const snapshot = useMemo<WireframeSourceSnapshot | null>(() => {
    if (!state || !project) return null
    const confirmedDiscovery =
      project.confirmedDiscovery ?? project.featureGenerationHandoff?.confirmedDiscovery ?? null
    const features = canvasState ?? project.featureCanvasState
    return buildWireframeSourceSnapshot(state, {
      confirmedDiscovery,
      featureNodes: features?.nodes ?? [],
      sourceHierarchyRevision: features?.hierarchyRevision,
    })
  }, [canvasState, project, state])
  const snapshotRef = useRef<WireframeSourceSnapshot | null>(snapshot)
  snapshotRef.current = snapshot

  const applySaveStatus = useCallback((next: CanvasSaveStatus, message: string | null = null) => {
    saveStatusRef.current = next
    if (mountedRef.current) {
      setSaveStatus(next)
      setSaveErrorMessage(message)
    }
  }, [])

  const updateLocalState = useCallback(
    (nextState: ProjectWireframeState, options?: { markDirty?: boolean }) => {
      stateRef.current = nextState
      setState(nextState)
      if ((options?.markDirty ?? true) && !referenceMode) {
        applySaveStatus('dirty', null)
      }
    },
    [applySaveStatus, referenceMode],
  )

  const persistState = useCallback(
    async (targetState: ProjectWireframeState): Promise<boolean> => {
      const currentProjectId = projectRef.current?.id
      if (!currentProjectId || referenceMode) return true
      const run = async (): Promise<boolean> => {
        if (stateRef.current === targetState) {
          applySaveStatus('saving', null)
        }
        try {
          const saved = await saveMutationRef.current.mutateAsync({
            projectId: currentProjectId,
            wireframeState: targetState,
            expectedWriteRevision: savedRevisionRef.current ?? 0,
          })
          if (!mountedRef.current || projectRef.current?.id !== currentProjectId) return false
          savedRevisionRef.current = saved.wireframeState?.writeRevision
          hasPersistedRef.current = true
          if (stateRef.current === targetState) {
            if (saved.wireframeState) {
              stateRef.current = saved.wireframeState
              setState(saved.wireframeState)
            }
            lastPersistedCanvasRef.current = JSON.stringify(
              (saved.wireframeState ?? targetState).canvasState,
            )
            canvasDirtyRef.current = false
            applySaveStatus('saved', null)
          } else if (saveStatusRef.current === 'saving') {
            applySaveStatus('saved', null)
            if (canvasDirtyRef.current) scheduleCanvasSaveRef.current()
          }
          return true
        } catch (error) {
          applySaveStatus(
            'error',
            error instanceof Error ? error.message : "Couldn't save wireframe changes.",
          )
          return false
        }
      }
      const task = saveChainRef.current.catch(() => undefined).then(run)
      saveChainRef.current = task.then(() => undefined)
      return task
    },
    [applySaveStatus, referenceMode],
  )

  const persistCanvasOnly = useCallback(async (): Promise<boolean> => {
    const currentProjectId = projectRef.current?.id
    const currentState = stateRef.current
    if (!currentProjectId || referenceMode || !currentState || !hasPersistedRef.current) {
      return true
    }
    const canvasJson = JSON.stringify(currentState.canvasState)
    if (canvasJson === lastPersistedCanvasRef.current) {
      canvasDirtyRef.current = false
      return true
    }
    const run = async (): Promise<boolean> => {
      try {
        const saved = await canvasMutationRef.current.mutateAsync({
          projectId: currentProjectId,
          canvasState: currentState.canvasState,
          expectedWriteRevision: savedRevisionRef.current ?? 0,
        })
        if (!mountedRef.current || projectRef.current?.id !== currentProjectId) return false
        savedRevisionRef.current = saved.wireframeState?.writeRevision
        lastPersistedCanvasRef.current = canvasJson
        const latestCanvas = stateRef.current?.canvasState
        if (latestCanvas && JSON.stringify(latestCanvas) === canvasJson) {
          canvasDirtyRef.current = false
        } else if (mountedRef.current) {
          scheduleCanvasSaveRef.current()
        }
        return true
      } catch (error) {
        applySaveStatus(
          'error',
          error instanceof Error ? error.message : "Couldn't save wireframe viewport.",
        )
        return false
      }
    }
    const task = saveChainRef.current.catch(() => undefined).then(run)
    saveChainRef.current = task.then(() => undefined)
    return task
  }, [applySaveStatus, referenceMode])

  const scheduleCanvasSave = useCallback(() => {
    if (referenceMode || !hasPersistedRef.current || saveStatusRef.current !== 'saved') return
    window.clearTimeout(canvasTimerRef.current ?? undefined)
    canvasTimerRef.current = window.setTimeout(() => {
      canvasTimerRef.current = null
      if (saveStatusRef.current !== 'saved') return
      void persistCanvasOnly()
    }, CANVAS_SAVE_DEBOUNCE_MS)
  }, [persistCanvasOnly, referenceMode])
  scheduleCanvasSaveRef.current = scheduleCanvasSave

  // Hydrate the persisted canonical wireframe once per project without
  // contacting the provider. When no artifact exists, generation follows the
  // accepted Feature Canvas dependency and recovers any existing operation
  // before starting a new one.
  useEffect(() => {
    if (!projectId) return
    const currentProject = projectRef.current
    if (!currentProject) return

    if (initializedProjectRef.current !== projectId) {
      initializedProjectRef.current = projectId
      savedRevisionRef.current = currentProject.wireframeState?.writeRevision
      hasPersistedRef.current = Boolean(currentProject.wireframeState)
      lastPersistedCanvasRef.current = currentProject.wireframeState
        ? JSON.stringify(currentProject.wireframeState.canvasState)
        : null
      if (currentProject.wireframeState) {
        const resolution: ProjectWireframeResolution = resolveProjectWireframe({
          project: currentProject,
          canvasState: canvasStateRef.current,
        })
        stateRef.current = resolution.state
        setState(resolution.state)
        setInsufficientReason(resolution.insufficientReason)
        setGenerationStatus('ready')
        setGenerationError(null)
        if (referenceMode) {
          applySaveStatus('saved', null)
        } else {
          applySaveStatus(resolution.needsPersistence ? 'dirty' : 'saved', null)
        }
        return
      }
    }

    if (stateRef.current) {
      setGenerationStatus('ready')
      return
    }
    if (featureDependency === 'failed') {
      setGenerationStatus('dependency')
      return
    }
    if (featureDependency !== 'ready') {
      setGenerationStatus('skeleton')
      return
    }
    if (!effectiveGenerationEnabled) {
      setGenerationStatus('skeleton')
      return
    }
    if (!canvasStateRef.current && !currentProject.featureCanvasState) {
      // Wait for the accepted Scope canvas to hydrate.
      setGenerationStatus('skeleton')
      return
    }

    const hierarchyRevision =
      (canvasStateRef.current ?? currentProject.featureCanvasState)?.hierarchyRevision ?? 'none'
    const generationKey = `${projectId}:${hierarchyRevision}:${generationAttempt}`
    if (generationKeyRef.current === generationKey) return
    generationKeyRef.current = generationKey

    const controller = new AbortController()
    generationControllerRef.current = controller
    setInsufficientReason(null)
    setGenerationError(null)
    setGenerationStatus('skeleton')

    const adoptGenerated = (generated: ProjectWireframeState) => {
      if (controller.signal.aborted || !mountedRef.current) return
      if (projectRef.current?.id !== projectId) return
      stateRef.current = generated
      setState(generated)
      setInsufficientReason(null)
      setGenerationStatus('ready')
      setGenerationError(null)
      if (referenceMode) {
        applySaveStatus('saved', null)
      } else {
        applySaveStatus('dirty', null)
        void persistState(generated)
      }
    }

    const failGeneration = (error: unknown) => {
      if (controller.signal.aborted || !mountedRef.current) return
      if (projectRef.current?.id !== projectId) return
      const code =
        error instanceof Error && 'code' in error && typeof error.code === 'string'
          ? error.code
          : null
      setGenerationStatus('error')
      setGenerationError(
        code === 'offline' || code === 'network'
          ? "Couldn't reconnect to generation."
          : "Couldn't generate wireframe.",
      )
    }

    const pollExistingOperation = async (
      operationId: string,
    ): Promise<ProjectWireframeState | null> => {
      const deadline = Date.now() + 5 * 60_000
      while (!controller.signal.aborted && Date.now() < deadline) {
        const status = await getAiOperationStatusFn({
          data: { operationId },
          signal: controller.signal,
        })
        if (controller.signal.aborted) return null
        if (!status.ok) throw new Error('reconnect')
        const operation = status.operation
        if (
          operation.status === 'queued' ||
          operation.status === 'running' ||
          operation.status === 'cancellation_requested'
        ) {
          const { promise, resolve } = createDeferred<void>()
          const timer = setTimeout(resolve, 1000)
          controller.signal.addEventListener(
            'abort',
            () => {
              clearTimeout(timer)
              resolve()
            },
            { once: true },
          )
          await promise
          continue
        }
        if (
          operation.status === 'succeeded' &&
          operation.result?.operationType === 'wireframe.generate-structure'
        ) {
          return operation.result.result
        }
        throw new Error('failed')
      }
      return null
    }

    const run = async () => {
      try {
        const recovery = wireframeGenerationService.recoverWireframe
          ? await wireframeGenerationService.recoverWireframe({
              projectId,
              signal: controller.signal,
            })
          : null
        if (controller.signal.aborted) return
        if (recovery?.result) {
          adoptGenerated(recovery.result)
          return
        }
        if (
          recovery?.operationId &&
          (recovery.status === 'queued' ||
            recovery.status === 'running' ||
            recovery.status === 'cancellation_requested')
        ) {
          const recovered = await pollExistingOperation(recovery.operationId)
          if (recovered) {
            adoptGenerated(recovered)
            return
          }
          if (controller.signal.aborted) return
          throw new Error('failed')
        }
        if (
          recovery?.operationId &&
          recovery.status !== null &&
          recovery.status !== 'succeeded' &&
          generationAttempt === 0
        ) {
          // A previous terminal failure is surfaced instead of silently
          // spending another provider request on refresh/reconnect. An explicit
          // Retry starts a new operation.
          throw new Error('failed')
        }
        if (recovery?.operationId && recovery.status === 'succeeded' && !recovery.result) {
          throw new Error('failed')
        }
        const generated = await wireframeGenerationService.generateWireframe({
          projectId,
          signal: controller.signal,
        })
        adoptGenerated(generated)
      } catch (error) {
        failGeneration(error)
      } finally {
        if (generationControllerRef.current === controller) {
          generationControllerRef.current = null
        }
      }
    }
    void run()
  }, [
    applySaveStatus,
    canvasState,
    effectiveGenerationEnabled,
    featureDependency,
    generationAttempt,
    persistState,
    projectId,
    referenceMode,
    wireframeGenerationService,
  ])

  const retryGeneration = useCallback(() => {
    generationKeyRef.current = null
    setGenerationError(null)
    setGenerationStatus('skeleton')
    setGenerationAttempt((value) => value + 1)
  }, [])

  // Keep selection valid as pages/sections are removed.
  useEffect(() => {
    if (!state) {
      if (selectedPageId !== null) setSelectedPageIdState(null)
      if (selectedSectionId !== null) setSelectedSectionIdState(null)
      return
    }
    if (selectedPageId && !state.pages.some((page) => page.pageId === selectedPageId)) {
      setSelectedPageIdState(null)
      setSelectedSectionIdState(null)
      return
    }
    if (selectedSectionId && selectedPageId) {
      const page = state.pages.find((candidate) => candidate.pageId === selectedPageId)
      if (!page?.sectionLayouts.some((section) => section.sectionId === selectedSectionId)) {
        setSelectedSectionIdState(null)
      }
    }
  }, [selectedPageId, selectedSectionId, state])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      window.clearTimeout(contentTimerRef.current ?? undefined)
      window.clearTimeout(canvasTimerRef.current ?? undefined)
      contentTimerRef.current = null
      canvasTimerRef.current = null
    }
  }, [])

  useEffect(() => {
    return () => {
      generationControllerRef.current?.abort()
      generationControllerRef.current = null
      generationKeyRef.current = null
      initializedProjectRef.current = null
      stateRef.current = null
      hasPersistedRef.current = false
      lastPersistedCanvasRef.current = null
      canvasDirtyRef.current = false
    }
  }, [projectId])

  // Debounced autosave for content/layout edits.
  useEffect(() => {
    if (referenceMode || saveStatus !== 'dirty' || !state) return undefined
    window.clearTimeout(contentTimerRef.current ?? undefined)
    contentTimerRef.current = window.setTimeout(() => {
      contentTimerRef.current = null
      void persistState(state)
    }, CONTENT_SAVE_DEBOUNCE_MS)
    return () => {
      window.clearTimeout(contentTimerRef.current ?? undefined)
      contentTimerRef.current = null
    }
  }, [persistState, referenceMode, saveStatus, state])

  const persistNow = useCallback(async (): Promise<boolean> => {
    if (referenceMode) return true
    window.clearTimeout(contentTimerRef.current ?? undefined)
    window.clearTimeout(canvasTimerRef.current ?? undefined)
    contentTimerRef.current = null
    canvasTimerRef.current = null
    const current = stateRef.current
    if (!current) return true
    if (hasPersistedRef.current && saveStatusRef.current === 'saved' && !canvasDirtyRef.current) {
      return true
    }
    return persistState(current)
  }, [persistState, referenceMode])

  const selectPage = useCallback((pageId: string | null) => {
    if (!pageId) {
      setSelectedPageIdState(null)
      setSelectedSectionIdState(null)
      return
    }
    if (!stateRef.current?.pages.some((page) => page.pageId === pageId)) return
    setSelectedPageIdState(pageId)
    setSelectedSectionIdState(null)
  }, [])

  const selectSection = useCallback((pageId: string, sectionId: string) => {
    const page = stateRef.current?.pages.find((candidate) => candidate.pageId === pageId)
    if (!page?.sectionLayouts.some((section) => section.sectionId === sectionId)) return
    setSelectedPageIdState(pageId)
    setSelectedSectionIdState(sectionId)
  }, [])

  const clearSectionSelection = useCallback(() => {
    setSelectedSectionIdState(null)
  }, [])

  const setViewport = useCallback(
    (viewport: WireframeViewportState) => {
      const current = stateRef.current
      if (!current) return
      const existing = current.canvasState.viewport
      if (
        existing &&
        existing.x === viewport.x &&
        existing.y === viewport.y &&
        existing.zoom === viewport.zoom &&
        existing.canvasWidth === viewport.canvasWidth &&
        existing.canvasHeight === viewport.canvasHeight
      ) {
        return
      }
      const next = commandSetWireframeViewport(current, viewport)
      stateRef.current = next
      setState(next)
      if (referenceMode) return
      canvasDirtyRef.current = true
      if (hasPersistedRef.current && saveStatusRef.current === 'saved') {
        scheduleCanvasSave()
      }
    },
    [referenceMode, scheduleCanvasSave],
  )

  const applyContentCommand = useCallback(
    (result: {
      ok: boolean
      error?: string
      nextState?: ProjectWireframeState
    }): string | undefined => {
      if (!result.ok || !result.nextState) {
        return result.error ?? 'Could not complete this wireframe change.'
      }
      updateLocalState(result.nextState)
      return undefined
    },
    [updateLocalState],
  )

  const setPageDevice = useCallback(
    (pageId: string, device: WireframeDevice): string | undefined => {
      if (referenceMode) return 'This wireframe is read-only.'
      const current = stateRef.current
      if (!current) return 'Wireframe is not ready.'
      return applyContentCommand(commandSetWireframeDevice(current, { pageId, device }))
    },
    [applyContentCommand, referenceMode],
  )

  const fitAllFrames = useCallback(() => {
    setFitViewNonce((nonce) => nonce + 1)
  }, [])

  const resolvedSelectedPageId = resolveWireframeSelectedPage(state ?? null, selectedPageId)

  return {
    snapshot,
    state,
    insufficientReason,
    generationStatus,
    generationError,
    retryGeneration,
    saveStatus,
    saveErrorMessage,
    selectedPageId: resolvedSelectedPageId,
    selectedSectionId,
    toolMode,
    fitViewNonce,
    setToolMode,
    selectPage,
    selectSection,
    clearSectionSelection,
    setViewport,
    persistNow,
    setPageDevice,
    fitAllFrames,
  }
}
