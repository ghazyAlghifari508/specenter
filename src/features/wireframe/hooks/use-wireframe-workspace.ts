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
  commandAddWireframeSection,
  commandDeleteWireframePage,
  commandDeleteWireframeSection,
  commandRenameWireframeSection,
  commandReorderWireframePage,
  commandReorderWireframeSection,
  commandReparentWireframePage,
  commandResetWireframeSectionToDefault,
  commandSetWireframeDevice,
  commandSetWireframeViewport,
  commandUpdateWireframePageMeta,
  commandUpdateWireframeSectionContent,
  commandUpdateWireframeSectionLayout,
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
import type {
  ProjectWireframeState,
  WireframeDevice,
  WireframeLayoutType,
  WireframeSectionContent,
  WireframeViewportState,
} from '../domain/wireframe-schema'

export interface WireframeWorkspaceInput {
  project: ProjectRecord | null
  canvasState?: ProjectFeatureCanvasState | null
  ownerId: string
  projectService: ProjectService
  referenceMode: boolean
  initialize?: boolean
}

export interface WireframeWorkspace {
  snapshot: WireframeSourceSnapshot | null
  state: ProjectWireframeState | null
  insufficientReason: string | null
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
  updatePageMeta: (
    pageId: string,
    patch: { name?: string; slug?: string; title?: string; description?: string },
  ) => string | undefined
  updateSectionLayout: (
    pageId: string,
    sectionId: string,
    layoutType: WireframeLayoutType,
  ) => string | undefined
  updateSectionContent: (
    pageId: string,
    sectionId: string,
    content: Partial<WireframeSectionContent>,
  ) => string | undefined
  resetSectionToDefault: (pageId: string, sectionId: string) => string | undefined
  setPageDevice: (pageId: string, device: WireframeDevice) => string | undefined
  renameSection: (pageId: string, sectionId: string, title: string) => string | undefined
  reorderSection: (pageId: string, sectionId: string, direction: 'up' | 'down') => void
  addSection: (pageId: string, title?: string) => string | undefined
  deleteSection: (pageId: string, sectionId: string) => string | undefined
  deletePage: (pageId: string) => string | undefined
  reparentPage: (pageId: string, targetParentPageId: string | null) => string | undefined
  reorderPage: (pageId: string, direction: 'up' | 'down') => void
  fitAllFrames: () => void
}

const CONTENT_SAVE_DEBOUNCE_MS = 550
const CANVAS_SAVE_DEBOUNCE_MS = 350

export function useWireframeWorkspace(input: WireframeWorkspaceInput): WireframeWorkspace {
  const { project, canvasState, ownerId, projectService, referenceMode, initialize = true } = input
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

  // Hydrate or deterministically migrate the canonical wireframe structure once
  // per project. Wireframe owns screens and sections after this normalization.
  useEffect(() => {
    if (!projectId) return
    if (initializedProjectRef.current === projectId) return
    const currentProject = projectRef.current
    if (!currentProject || (!initialize && !currentProject.wireframeState)) return
    // Wait for a Scope-derived canvas that is still hydrating from the
    // feature generation handoff before deriving screens from it.
    if (
      !canvasStateRef.current &&
      !currentProject.featureCanvasState &&
      !currentProject.wireframeState
    ) {
      return
    }
    initializedProjectRef.current = projectId
    savedRevisionRef.current = currentProject.wireframeState?.writeRevision
    const resolution: ProjectWireframeResolution = resolveProjectWireframe({
      project: currentProject,
      canvasState: canvasStateRef.current,
    })
    hasPersistedRef.current = Boolean(currentProject.wireframeState)
    lastPersistedCanvasRef.current = currentProject.wireframeState
      ? JSON.stringify(currentProject.wireframeState.canvasState)
      : null
    stateRef.current = resolution.state
    setState(resolution.state)
    setInsufficientReason(resolution.insufficientReason)
    if (referenceMode) {
      applySaveStatus('saved', null)
    } else {
      applySaveStatus(resolution.needsPersistence ? 'dirty' : 'saved', null)
    }
  }, [applySaveStatus, canvasState, initialize, projectId, referenceMode])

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

  const updatePageMeta = useCallback(
    (
      pageId: string,
      patch: { name?: string; slug?: string; title?: string; description?: string },
    ): string | undefined => {
      if (referenceMode) return 'This wireframe is read-only.'
      const current = stateRef.current
      if (!current) return 'Wireframe is not ready.'
      return applyContentCommand(commandUpdateWireframePageMeta(current, { pageId, ...patch }))
    },
    [applyContentCommand, referenceMode],
  )

  const updateSectionLayout = useCallback(
    (pageId: string, sectionId: string, layoutType: WireframeLayoutType): string | undefined => {
      if (referenceMode) return 'This wireframe is read-only.'
      const current = stateRef.current
      if (!current) return 'Wireframe is not ready.'
      return applyContentCommand(
        commandUpdateWireframeSectionLayout(current, { pageId, sectionId, layoutType }),
      )
    },
    [applyContentCommand, referenceMode],
  )

  const updateSectionContent = useCallback(
    (
      pageId: string,
      sectionId: string,
      content: Partial<WireframeSectionContent>,
    ): string | undefined => {
      if (referenceMode) return 'This wireframe is read-only.'
      const current = stateRef.current
      if (!current) return 'Wireframe is not ready.'
      return applyContentCommand(
        commandUpdateWireframeSectionContent(current, { pageId, sectionId, content }),
      )
    },
    [applyContentCommand, referenceMode],
  )

  const resetSectionToDefault = useCallback(
    (pageId: string, sectionId: string): string | undefined => {
      if (referenceMode) return 'This wireframe is read-only.'
      const current = stateRef.current
      const currentSnapshot = snapshotRef.current
      if (!current || !currentSnapshot) return 'Wireframe is not ready.'
      return applyContentCommand(
        commandResetWireframeSectionToDefault(current, currentSnapshot, { pageId, sectionId }),
      )
    },
    [applyContentCommand, referenceMode],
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

  const renameSection = useCallback(
    (pageId: string, sectionId: string, title: string): string | undefined => {
      if (referenceMode) return 'This wireframe is read-only.'
      const current = stateRef.current
      if (!current) return 'Wireframe is not ready.'
      return applyContentCommand(
        commandRenameWireframeSection(current, { pageId, sectionId, title }),
      )
    },
    [applyContentCommand, referenceMode],
  )

  const reorderSection = useCallback(
    (pageId: string, sectionId: string, direction: 'up' | 'down') => {
      if (referenceMode) return
      const current = stateRef.current
      if (!current) return
      const result = commandReorderWireframeSection(current, { pageId, sectionId, direction })
      if (!result.ok) return
      applyContentCommand(result)
    },
    [applyContentCommand, referenceMode],
  )

  const addSection = useCallback(
    (pageId: string, title?: string): string | undefined => {
      if (referenceMode) return 'This wireframe is read-only.'
      const current = stateRef.current
      if (!current) return 'Wireframe is not ready.'
      const result = commandAddWireframeSection(current, snapshotRef.current, { pageId, title })
      const error = applyContentCommand(result)
      if (!error && result.createdSectionId) {
        setSelectedPageIdState(pageId)
        setSelectedSectionIdState(result.createdSectionId)
      }
      return error
    },
    [applyContentCommand, referenceMode],
  )

  const deleteSection = useCallback(
    (pageId: string, sectionId: string): string | undefined => {
      if (referenceMode) return 'This wireframe is read-only.'
      const current = stateRef.current
      if (!current) return 'Wireframe is not ready.'
      const error = applyContentCommand(
        commandDeleteWireframeSection(current, { pageId, sectionId }),
      )
      if (!error) {
        setSelectedSectionIdState((selected) => (selected === sectionId ? null : selected))
      }
      return error
    },
    [applyContentCommand, referenceMode],
  )

  const deletePage = useCallback(
    (pageId: string): string | undefined => {
      if (referenceMode) return 'This wireframe is read-only.'
      const current = stateRef.current
      if (!current) return 'Wireframe is not ready.'
      const error = applyContentCommand(commandDeleteWireframePage(current, pageId))
      if (!error) {
        setSelectedPageIdState((selected) => (selected === pageId ? null : selected))
        setSelectedSectionIdState(null)
      }
      return error
    },
    [applyContentCommand, referenceMode],
  )

  const reparentPage = useCallback(
    (pageId: string, targetParentPageId: string | null): string | undefined => {
      if (referenceMode) return 'This wireframe is read-only.'
      const current = stateRef.current
      if (!current) return 'Wireframe is not ready.'
      return applyContentCommand(
        commandReparentWireframePage(current, { pageId, targetParentPageId }),
      )
    },
    [applyContentCommand, referenceMode],
  )

  const reorderPage = useCallback(
    (pageId: string, direction: 'up' | 'down') => {
      if (referenceMode) return
      const current = stateRef.current
      if (!current) return
      const result = commandReorderWireframePage(current, { pageId, direction })
      if (result.ok) applyContentCommand(result)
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
    updatePageMeta,
    updateSectionLayout,
    updateSectionContent,
    resetSectionToDefault,
    setPageDevice,
    renameSection,
    reorderSection,
    addSection,
    deleteSection,
    deletePage,
    reparentPage,
    reorderPage,
    fitAllFrames,
  }
}
