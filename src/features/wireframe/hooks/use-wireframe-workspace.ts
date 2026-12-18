import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ProjectRecord } from '@/schemas/project'
import type { ProjectSitemapState } from '@/features/sitemap/domain/sitemap-schema'
import {
  buildWireframeSourceSnapshot,
  type WireframeSourceSnapshot,
} from '@/features/sitemap/domain/wireframe-source'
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
  commandClearWireframeConflicts,
  commandResetWireframeSectionToDefault,
  commandSetWireframeDevice,
  commandSetWireframeViewport,
  commandUpdateWireframeSectionContent,
  commandUpdateWireframeSectionLayout,
  reconcileWireframeWithSitemap,
  resolveWireframeSelectedPage,
  wireframeNeedsPersistence,
  wireframeNeedsReconcile,
} from '../domain/wireframe-commands'
import type {
  ProjectWireframeState,
  WireframeDevice,
  WireframeLayoutType,
  WireframeSectionContent,
  WireframeViewportState,
} from '../domain/wireframe-schema'

export interface WireframeSitemapSectionActions {
  renameSection: (pageId: string, sectionId: string, title: string) => string | undefined
  reorderSection: (pageId: string, sectionId: string, direction: 'up' | 'down') => void
  addSection: (pageId: string) => { sectionId?: string; error?: string }
  deleteSection: (pageId: string, sectionId: string) => string | undefined
}

export interface WireframeWorkspaceInput {
  project: ProjectRecord | null
  sitemapState: ProjectSitemapState | null
  ownerId: string
  projectService: ProjectService
  referenceMode: boolean
  /** Persists pending Sitemap edits before a wireframe write is attempted. */
  ensureSitemapPersisted?: () => Promise<boolean>
  /** Sitemap actions whose local state is exposed before React re-renders. */
  readSitemapState?: () => ProjectSitemapState | null
  sitemapActions?: WireframeSitemapSectionActions
}

export interface WireframeWorkspace {
  snapshot: WireframeSourceSnapshot | null
  state: ProjectWireframeState | null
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
  addSection: (pageId: string) => string | undefined
  deleteSection: (pageId: string, sectionId: string) => string | undefined
  fitAllFrames: () => void
  dismissConflicts: () => void
  resyncWithSitemap: () => void
}

const CONTENT_SAVE_DEBOUNCE_MS = 550
const CANVAS_SAVE_DEBOUNCE_MS = 350

export function useWireframeWorkspace(input: WireframeWorkspaceInput): WireframeWorkspace {
  const {
    project,
    sitemapState,
    ownerId,
    projectService,
    referenceMode,
    ensureSitemapPersisted,
    readSitemapState,
    sitemapActions,
  } = input
  const projectId = project?.id ?? null
  const saveMutation = useSaveWireframeMutation(ownerId, projectService)
  const canvasMutation = useUpdateWireframeCanvasMutation(ownerId, projectService)

  const [state, setState] = useState<ProjectWireframeState | null>(null)
  const [saveStatus, setSaveStatus] = useState<CanvasSaveStatus>('saved')
  const [saveErrorMessage, setSaveErrorMessage] = useState<string | null>(null)
  const [selectedPageId, setSelectedPageIdState] = useState<string | null>(null)
  const [selectedSectionId, setSelectedSectionIdState] = useState<string | null>(null)
  const [toolMode, setToolMode] = useState<CanvasToolMode>('select')
  const [fitViewNonce, setFitViewNonce] = useState(0)

  const projectRef = useRef<ProjectRecord | null>(project)
  const snapshotRef = useRef<WireframeSourceSnapshot | null>(null)
  const stateRef = useRef<ProjectWireframeState | null>(null)
  const initializedProjectRef = useRef<string | null>(null)
  const hasPersistedRef = useRef(false)
  const saveStatusRef = useRef<CanvasSaveStatus>('saved')
  const saveErrorMessageRef = useRef<string | null>(null)
  const mountedRef = useRef(true)
  const contentTimerRef = useRef<number | null>(null)
  const canvasTimerRef = useRef<number | null>(null)
  const canvasDirtyRef = useRef(false)
  const lastPersistedCanvasRef = useRef<string | null>(null)
  const saveChainRef = useRef<Promise<void>>(Promise.resolve())
  const canvasChainRef = useRef<Promise<void>>(Promise.resolve())
  const scheduleCanvasSaveRef = useRef<() => void>(() => undefined)
  const ensureSitemapRef = useRef(ensureSitemapPersisted)
  const readSitemapStateRef = useRef(readSitemapState)
  const sitemapActionsRef = useRef(sitemapActions)
  const pendingSectionSelectionRef = useRef<{ pageId: string; sectionId: string } | null>(null)
  const saveMutationRef = useRef(saveMutation)
  const canvasMutationRef = useRef(canvasMutation)

  projectRef.current = project
  ensureSitemapRef.current = ensureSitemapPersisted
  readSitemapStateRef.current = readSitemapState
  sitemapActionsRef.current = sitemapActions
  saveMutationRef.current = saveMutation
  canvasMutationRef.current = canvasMutation

  const snapshot = useMemo<WireframeSourceSnapshot | null>(() => {
    if (!project || !sitemapState) {
      return null
    }
    const confirmedDiscovery =
      project.confirmedDiscovery ?? project.featureGenerationHandoff?.confirmedDiscovery ?? null
    return buildWireframeSourceSnapshot(sitemapState, {
      confirmedDiscovery,
      featureNodes: project.featureCanvasState?.nodes ?? [],
    })
  }, [project, sitemapState])
  snapshotRef.current = snapshot
  const snapshotKey = snapshot
    ? `${snapshot.projectId}:${snapshot.sourceSitemapRevision}:${snapshot.applicability}:${snapshot.pages
        .map((page) => `${page.pageId}[${page.sections.map((section) => section.id).join(',')}]`)
        .join('|')}`
    : null

  const applySaveStatus = useCallback((next: CanvasSaveStatus, message: string | null = null) => {
    saveStatusRef.current = next
    saveErrorMessageRef.current = message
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
      if (!currentProjectId || referenceMode) {
        return true
      }
      const run = async (): Promise<boolean> => {
        const ensure = ensureSitemapRef.current
        if (ensure) {
          const sitemapSaved = await ensure()
          if (!sitemapSaved) {
            applySaveStatus(
              'error',
              "Couldn't save Sitemap changes required by this wireframe edit. Retry to keep them in sync.",
            )
            return false
          }
        }
        if (stateRef.current === targetState) {
          applySaveStatus('saving', null)
        }
        try {
          await saveMutationRef.current.mutateAsync({
            projectId: currentProjectId,
            wireframeState: targetState,
          })
          hasPersistedRef.current = true
          if (stateRef.current === targetState) {
            lastPersistedCanvasRef.current = JSON.stringify(targetState.canvasState)
            canvasDirtyRef.current = false
            applySaveStatus('saved', null)
          } else if (saveStatusRef.current === 'saving') {
            applySaveStatus('saved', null)
            if (canvasDirtyRef.current) {
              scheduleCanvasSaveRef.current()
            }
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
        await canvasMutationRef.current.mutateAsync({
          projectId: currentProjectId,
          canvasState: currentState.canvasState,
        })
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
    const task = canvasChainRef.current.catch(() => undefined).then(run)
    canvasChainRef.current = task.then(() => undefined)
    return task
  }, [applySaveStatus, referenceMode])

  const scheduleCanvasSave = useCallback(() => {
    if (referenceMode || !hasPersistedRef.current || saveStatusRef.current !== 'saved') {
      return
    }
    window.clearTimeout(canvasTimerRef.current ?? undefined)
    canvasTimerRef.current = window.setTimeout(() => {
      canvasTimerRef.current = null
      if (saveStatusRef.current !== 'saved') return
      void persistCanvasOnly()
    }, CANVAS_SAVE_DEBOUNCE_MS)
  }, [persistCanvasOnly, referenceMode])
  scheduleCanvasSaveRef.current = scheduleCanvasSave

  // Hydrate once (or adopt Sitemap structural changes) without copying Sitemap
  // into a second independent hierarchy.
  useEffect(() => {
    if (!projectId) return
    const currentProject = projectRef.current
    const currentSnapshot = snapshotRef.current
    if (!currentProject || !currentSnapshot) return

    if (initializedProjectRef.current !== projectId) {
      initializedProjectRef.current = projectId
      const persisted =
        currentProject.wireframeState?.projectId === projectId
          ? currentProject.wireframeState
          : null
      const base = wireframeNeedsReconcile(persisted, currentSnapshot)
        ? reconcileWireframeWithSitemap(persisted, currentSnapshot)
        : persisted
      const nextState = base ?? reconcileWireframeWithSitemap(null, currentSnapshot)
      hasPersistedRef.current = Boolean(persisted)
      lastPersistedCanvasRef.current = persisted ? JSON.stringify(persisted.canvasState) : null
      stateRef.current = nextState
      setState(nextState)
      if (referenceMode) {
        applySaveStatus('saved', null)
      } else {
        const needsSave = !persisted || wireframeNeedsPersistence(persisted, nextState)
        applySaveStatus(needsSave ? 'dirty' : 'saved', null)
      }
      return
    }

    const currentState = stateRef.current
    if (!currentState) {
      const reconciled = reconcileWireframeWithSitemap(null, currentSnapshot)
      updateLocalState(reconciled)
      return
    }
    if (!wireframeNeedsReconcile(currentState, currentSnapshot)) {
      return
    }
    const reconciled = reconcileWireframeWithSitemap(currentState, currentSnapshot)
    if (referenceMode) {
      stateRef.current = reconciled
      setState(reconciled)
      applySaveStatus('saved', null)
    } else {
      updateLocalState(reconciled)
    }
  }, [applySaveStatus, projectId, referenceMode, snapshotKey, updateLocalState])

  // Keep selection valid as pages/sections are removed or Sitemap changes.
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
    const pending = pendingSectionSelectionRef.current
    if (
      pending &&
      state.pages
        .find((page) => page.pageId === pending.pageId)
        ?.sectionLayouts.some((section) => section.sectionId === pending.sectionId)
    ) {
      pendingSectionSelectionRef.current = null
      setSelectedPageIdState(pending.pageId)
      setSelectedSectionIdState(pending.sectionId)
    }
  }, [selectedPageId, selectedSectionId, state])

  // Cleanup timers and prevent late saves from mutating UI state.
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

  // Reset local state when the owning project changes underneath this hook.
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
    if (referenceMode || saveStatus !== 'dirty' || !state) {
      return undefined
    }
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
    if (!stateRef.current?.pages.some((page) => page.pageId === pageId)) {
      return
    }
    setSelectedPageIdState(pageId)
    setSelectedSectionIdState(null)
  }, [])

  const selectSection = useCallback((pageId: string, sectionId: string) => {
    const page = stateRef.current?.pages.find((candidate) => candidate.pageId === pageId)
    if (!page?.sectionLayouts.some((section) => section.sectionId === sectionId)) {
      return
    }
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

  const updateSectionLayout = useCallback(
    (pageId: string, sectionId: string, layoutType: WireframeLayoutType): string | undefined => {
      if (referenceMode) return 'This wireframe is read-only.'
      const current = stateRef.current
      const currentSnapshot = snapshotRef.current
      if (!current || !currentSnapshot) return 'Wireframe is not ready.'
      return applyContentCommand(
        commandUpdateWireframeSectionLayout(current, currentSnapshot, {
          pageId,
          sectionId,
          layoutType,
        }),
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
      const currentSnapshot = snapshotRef.current
      if (!current || !currentSnapshot) return 'Wireframe is not ready.'
      return applyContentCommand(
        commandUpdateWireframeSectionContent(current, currentSnapshot, {
          pageId,
          sectionId,
          content,
        }),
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
        commandResetWireframeSectionToDefault(current, currentSnapshot, {
          pageId,
          sectionId,
        }),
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

  const reconcileFromLatestSitemap = useCallback(() => {
    const current = stateRef.current
    const latestSitemap = readSitemapStateRef.current?.()
    const currentProject = projectRef.current
    if (!current || !latestSitemap || !currentProject) {
      return null
    }
    if (latestSitemap.revision === current.sourceSitemapRevision) {
      return null
    }
    const confirmedDiscovery =
      currentProject.confirmedDiscovery ??
      currentProject.featureGenerationHandoff?.confirmedDiscovery ??
      null
    const nextSnapshot = buildWireframeSourceSnapshot(latestSitemap, {
      confirmedDiscovery,
      featureNodes: currentProject.featureCanvasState?.nodes ?? [],
    })
    const reconciled = reconcileWireframeWithSitemap(current, nextSnapshot)
    const currentPending = pendingSectionSelectionRef.current
    if (referenceMode) {
      stateRef.current = reconciled
      setState(reconciled)
      applySaveStatus('saved', null)
    } else {
      updateLocalState(reconciled)
    }
    if (
      currentPending &&
      reconciled.pages
        .find((page) => page.pageId === currentPending.pageId)
        ?.sectionLayouts.some((section) => section.sectionId === currentPending.sectionId)
    ) {
      pendingSectionSelectionRef.current = null
      setSelectedPageIdState(currentPending.pageId)
      setSelectedSectionIdState(currentPending.sectionId)
    }
    return reconciled
  }, [applySaveStatus, referenceMode, updateLocalState])

  const renameSection = useCallback(
    (pageId: string, sectionId: string, title: string): string | undefined => {
      if (referenceMode) return 'This wireframe is read-only.'
      const actions = sitemapActionsRef.current
      if (!actions) return 'Sitemap editing is unavailable.'
      const error = actions.renameSection(pageId, sectionId, title)
      if (error) return error
      reconcileFromLatestSitemap()
      return undefined
    },
    [reconcileFromLatestSitemap, referenceMode],
  )

  const reorderSection = useCallback(
    (pageId: string, sectionId: string, direction: 'up' | 'down') => {
      if (referenceMode) return
      sitemapActionsRef.current?.reorderSection(pageId, sectionId, direction)
      reconcileFromLatestSitemap()
    },
    [reconcileFromLatestSitemap, referenceMode],
  )

  const addSection = useCallback(
    (pageId: string): string | undefined => {
      if (referenceMode) return 'This wireframe is read-only.'
      const actions = sitemapActionsRef.current
      if (!actions) return 'Sitemap editing is unavailable.'
      const result = actions.addSection(pageId)
      if (result.error) return result.error
      if (result.sectionId) {
        pendingSectionSelectionRef.current = { pageId, sectionId: result.sectionId }
      }
      reconcileFromLatestSitemap()
      return undefined
    },
    [reconcileFromLatestSitemap, referenceMode],
  )

  const deleteSection = useCallback(
    (pageId: string, sectionId: string): string | undefined => {
      if (referenceMode) return 'This wireframe is read-only.'
      const actions = sitemapActionsRef.current
      if (!actions) return 'Sitemap editing is unavailable.'
      const error = actions.deleteSection(pageId, sectionId)
      if (error) return error
      setSelectedSectionIdState((current) => (current === sectionId ? null : current))
      reconcileFromLatestSitemap()
      return undefined
    },
    [reconcileFromLatestSitemap, referenceMode],
  )

  const fitAllFrames = useCallback(() => {
    const current = stateRef.current
    if (!current) return
    setFitViewNonce((nonce) => nonce + 1)
  }, [])

  const dismissConflicts = useCallback(() => {
    if (referenceMode) return
    const current = stateRef.current
    if (!current || current.conflicts.length === 0) return
    updateLocalState(commandClearWireframeConflicts(current))
  }, [referenceMode, updateLocalState])

  const resyncWithSitemap = useCallback(() => {
    const current = stateRef.current
    const currentSnapshot = snapshotRef.current
    if (!current || !currentSnapshot) return
    const reconciled = reconcileWireframeWithSitemap(current, currentSnapshot)
    if (referenceMode) {
      stateRef.current = reconciled
      setState(reconciled)
      applySaveStatus('saved', null)
      return
    }
    updateLocalState(reconciled)
  }, [applySaveStatus, referenceMode, updateLocalState])

  const resolvedSelectedPageId = resolveWireframeSelectedPage(state ?? null, selectedPageId)

  return {
    snapshot,
    state,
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
    updateSectionLayout,
    updateSectionContent,
    resetSectionToDefault,
    setPageDevice,
    renameSection,
    reorderSection,
    addSection,
    deleteSection,
    fitAllFrames,
    dismissConflicts,
    resyncWithSitemap,
  }
}
