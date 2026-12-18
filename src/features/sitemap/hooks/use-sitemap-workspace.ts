import { useCallback, useEffect, useRef, useState } from 'react'
import type { ConfirmedDiscoveryContext } from '@/schemas/discovery'
import type { ProjectRecord } from '@/schemas/project'
import type { ProjectFeatureCanvasState } from '@/features/feature-canvas/domain/hierarchy-schema'
import type {
  CanvasSaveStatus,
  CanvasToolMode,
} from '@/features/feature-canvas/store/feature-canvas-store'
import { useSaveSitemapMutation } from '@/features/projects/hooks/use-projects'
import type { ProjectService } from '@/services/projects'
import {
  commandAddSection,
  commandApplySitemapAutoLayout,
  commandCommitSitemapLayout,
  commandDeletePage,
  commandDeleteSection,
  commandReorderPage,
  commandReorderSection,
  commandRenameSection,
  commandReparentPage,
  commandSetSitemapViewport,
  commandUpdatePageMeta,
  type SitemapCommandResult,
} from '../domain/sitemap-commands'
import {
  buildNotApplicableSitemapState,
  generateSitemapFromScope,
  isLegacyGeneratedSitemap,
} from '../domain/sitemap-generator'
import type {
  ProjectSitemapState,
  SitemapNodePosition,
  SitemapViewportState,
} from '../domain/sitemap-schema'
import { computeSitemapLayoutPositions } from '../layout/sitemap-layout'

export interface SitemapWorkspaceInput {
  project: ProjectRecord | null
  canvasState: ProjectFeatureCanvasState | null
  ownerId: string
  projectService: ProjectService
  referenceMode: boolean
}

export interface SitemapWorkspace {
  state: ProjectSitemapState | null
  insufficientReason: string | null
  saveStatus: CanvasSaveStatus
  saveErrorMessage: string | null
  selectedPageId: string | null
  toolMode: CanvasToolMode
  fitViewNonce: number
  settingsPageId: string | null
  setSelectedPageId: (pageId: string | null) => void
  setToolMode: (mode: CanvasToolMode) => void
  setSettingsPageId: (pageId: string | null) => void
  getState: () => ProjectSitemapState | null
  persistNow: () => Promise<boolean>
  renamePage: (pageId: string, name: string) => string | undefined
  renameSection: (pageId: string, sectionId: string, title: string) => string | undefined
  updatePageMeta: (
    pageId: string,
    patch: { name?: string; slug?: string; title?: string; description?: string },
  ) => string | undefined
  addSection: (pageId: string) => { sectionId?: string; error?: string }
  reorderPage: (pageId: string, direction: 'up' | 'down') => void
  reorderSection: (pageId: string, sectionId: string, direction: 'up' | 'down') => void
  reparentPage: (pageId: string, targetParentId: string) => string | undefined
  deletePage: (pageId: string) => string | undefined
  deleteSection: (pageId: string, sectionId: string) => string | undefined
  movePagePosition: (positions: Record<string, SitemapNodePosition>) => void
  setViewport: (viewport: SitemapViewportState) => void
  arrange: () => void
}

function getConfirmedDiscovery(project: ProjectRecord | null): ConfirmedDiscoveryContext | null {
  return (
    project?.confirmedDiscovery ?? project?.featureGenerationHandoff?.confirmedDiscovery ?? null
  )
}

const LAYOUT_SAVE_DEBOUNCE_MS = 350

function getSitemapLayoutSnapshot(state: ProjectSitemapState | null): string | null {
  if (!state) return null
  return JSON.stringify({
    viewport: state.viewport ?? null,
    positions: state.positions,
    hasInitialLayout: state.hasInitialLayout,
  })
}

export function useSitemapWorkspace(input: SitemapWorkspaceInput): SitemapWorkspace {
  const { project, canvasState, ownerId, projectService, referenceMode } = input
  const saveMutation = useSaveSitemapMutation(ownerId, projectService)
  const [state, setState] = useState<ProjectSitemapState | null>(null)
  const [insufficientReason, setInsufficientReason] = useState<string | null>(null)
  const [saveStatus, setSaveStatus] = useState<CanvasSaveStatus>('saved')
  const saveStatusRef = useRef<CanvasSaveStatus>('saved')
  const [saveErrorMessage, setSaveErrorMessage] = useState<string | null>(null)
  const [selectedPageId, setSelectedPageIdState] = useState<string | null>(null)
  const [toolMode, setToolMode] = useState<CanvasToolMode>('select')
  const [fitViewNonce, setFitViewNonce] = useState(0)
  const [settingsPageId, setSettingsPageId] = useState<string | null>(null)
  const initializedProjectRef = useRef<string | null>(null)
  const latestStateRef = useRef<ProjectSitemapState | null>(null)
  const stateRef = useRef<ProjectSitemapState | null>(null)
  const saveTimerRef = useRef<number | null>(null)
  const layoutTimerRef = useRef<number | null>(null)
  const lastPersistedLayoutRef = useRef<string | null>(null)
  const saveChainRef = useRef<Promise<void>>(Promise.resolve())
  const scheduleLayoutSaveRef = useRef<() => void>(() => undefined)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      window.clearTimeout(saveTimerRef.current ?? undefined)
      window.clearTimeout(layoutTimerRef.current ?? undefined)
    }
  }, [])

  const applySaveStatus = useCallback(
    (nextStatus: CanvasSaveStatus, message: string | null = null) => {
      saveStatusRef.current = nextStatus
      setSaveStatus(nextStatus)
      setSaveErrorMessage(message)
    },
    [],
  )

  const persistState = useCallback(
    async (nextState: ProjectSitemapState): Promise<boolean> => {
      if (!project || referenceMode) {
        return true
      }
      const run = async (): Promise<boolean> => {
        latestStateRef.current = nextState
        applySaveStatus('saving', null)
        try {
          await saveMutation.mutateAsync({
            projectId: project.id,
            sitemapState: nextState,
          })
          if (mountedRef.current) {
            const savedLayout = getSitemapLayoutSnapshot(nextState)
            lastPersistedLayoutRef.current = savedLayout
            if (latestStateRef.current === nextState) {
              applySaveStatus('saved', null)
            }
            const latestLayout = getSitemapLayoutSnapshot(stateRef.current)
            if (latestLayout !== savedLayout && saveStatusRef.current === 'saved') {
              scheduleLayoutSaveRef.current()
            }
          }
          return true
        } catch (err) {
          if (mountedRef.current && latestStateRef.current === nextState) {
            applySaveStatus('error', err instanceof Error ? err.message : "Couldn't save sitemap")
          }
          return false
        }
      }
      const task = saveChainRef.current.catch(() => undefined).then(run)
      saveChainRef.current = task.then(() => undefined)
      return task
    },
    [applySaveStatus, project, referenceMode, saveMutation],
  )

  const updateState = useCallback(
    (nextState: ProjectSitemapState, options?: { markDirty?: boolean }) => {
      const markDirty = options?.markDirty ?? true
      stateRef.current = nextState
      if (markDirty) {
        latestStateRef.current = nextState
      }
      setState(nextState)
      setInsufficientReason(null)
      if (markDirty && !referenceMode) {
        applySaveStatus('dirty', null)
      }
    },
    [applySaveStatus, referenceMode],
  )

  // One-time hydration: persisted sitemap wins; legacy projects without one
  // derive from confirmed Scope once and persist the canonical result.
  useEffect(() => {
    if (!project || initializedProjectRef.current === project.id) {
      return
    }
    const adoptPersistedSitemap = (persisted: ProjectSitemapState) => {
      stateRef.current = persisted
      latestStateRef.current = persisted
      lastPersistedLayoutRef.current = getSitemapLayoutSnapshot(persisted)
      setState(persisted)
      applySaveStatus('saved', null)
    }
    if (project.sitemapState && !isLegacyGeneratedSitemap(project.sitemapState)) {
      initializedProjectRef.current = project.id
      adoptPersistedSitemap(project.sitemapState)
      return
    }
    if (!canvasState) {
      if (project.sitemapState) {
        initializedProjectRef.current = project.id
        adoptPersistedSitemap(project.sitemapState)
      }
      return
    }
    const confirmed = getConfirmedDiscovery(project)
    if (!confirmed) {
      if (project.sitemapState) {
        initializedProjectRef.current = project.id
        adoptPersistedSitemap(project.sitemapState)
        return
      }
      initializedProjectRef.current = project.id
      setInsufficientReason(
        'Confirmed Discovery is not available for this project, so no pages could be derived.',
      )
      return
    }
    const generated = generateSitemapFromScope({
      projectId: project.id,
      confirmedDiscovery: confirmed,
      featureCanvas: canvasState,
      existing: project.sitemapState ?? null,
    })
    initializedProjectRef.current = project.id
    if (generated.status === 'ready') {
      stateRef.current = generated.state
      latestStateRef.current = generated.state
      setState(generated.state)
      setInsufficientReason(null)
      applySaveStatus(referenceMode ? 'saved' : 'dirty', null)
      if (!referenceMode) {
        void persistState(generated.state)
      }
      return
    }
    if (generated.status === 'not-applicable') {
      const nextState = buildNotApplicableSitemapState({
        projectId: project.id,
        reason: generated.reason,
        sourceHierarchyRevision: canvasState.hierarchyRevision,
      })
      stateRef.current = nextState
      latestStateRef.current = nextState
      setState(nextState)
      setInsufficientReason(null)
      if (referenceMode) {
        applySaveStatus('saved', null)
      } else {
        applySaveStatus('dirty', null)
        void persistState(nextState)
      }
      return
    }
    setInsufficientReason(generated.reason)
  }, [applySaveStatus, canvasState, persistState, project, referenceMode])

  // Debounced autosave for content and layout edits.
  useEffect(() => {
    if (referenceMode || saveStatus !== 'dirty' || !state) {
      return undefined
    }
    window.clearTimeout(saveTimerRef.current ?? undefined)
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null
      void persistState(state)
    }, 550)
    return () => {
      window.clearTimeout(saveTimerRef.current ?? undefined)
      saveTimerRef.current = null
    }
  }, [persistState, referenceMode, saveStatus, state])

  // Keep selection/settings valid as pages change.
  useEffect(() => {
    if (!state) {
      if (selectedPageId !== null) setSelectedPageIdState(null)
      if (settingsPageId !== null) setSettingsPageId(null)
      return
    }
    if (selectedPageId && !state.pages.some((page) => page.id === selectedPageId)) {
      setSelectedPageIdState(null)
    }
    if (settingsPageId && !state.pages.some((page) => page.id === settingsPageId)) {
      setSettingsPageId(null)
    }
  }, [selectedPageId, settingsPageId, state])

  const persistNow = useCallback(async (): Promise<boolean> => {
    const current = stateRef.current
    if (!current) {
      return true
    }
    if (referenceMode) {
      return true
    }
    window.clearTimeout(saveTimerRef.current ?? undefined)
    window.clearTimeout(layoutTimerRef.current ?? undefined)
    saveTimerRef.current = null
    layoutTimerRef.current = null
    return persistState(current)
  }, [persistState, referenceMode])

  const persistLayoutOnly = useCallback(async (): Promise<boolean> => {
    if (!project || referenceMode) {
      return true
    }
    const run = async (): Promise<boolean> => {
      if (saveStatusRef.current !== 'saved') {
        return true
      }
      const current = stateRef.current
      if (!current) {
        return true
      }
      const snapshot = getSitemapLayoutSnapshot(current)
      if (snapshot === lastPersistedLayoutRef.current) {
        return true
      }
      try {
        await saveMutation.mutateAsync({
          projectId: project.id,
          sitemapState: current,
        })
        if (mountedRef.current) {
          lastPersistedLayoutRef.current = snapshot
          const latestSnapshot = getSitemapLayoutSnapshot(stateRef.current)
          if (latestSnapshot !== snapshot && saveStatusRef.current === 'saved') {
            scheduleLayoutSaveRef.current()
          }
        }
        return true
      } catch (err) {
        if (mountedRef.current) {
          applySaveStatus('error', err instanceof Error ? err.message : "Couldn't save sitemap")
        }
        return false
      }
    }
    const task = saveChainRef.current.catch(() => undefined).then(run)
    saveChainRef.current = task.then(() => undefined)
    return task
  }, [applySaveStatus, project, referenceMode, saveMutation])

  const scheduleLayoutSave = useCallback(() => {
    if (referenceMode) return
    window.clearTimeout(layoutTimerRef.current ?? undefined)
    layoutTimerRef.current = window.setTimeout(() => {
      layoutTimerRef.current = null
      void persistLayoutOnly()
    }, LAYOUT_SAVE_DEBOUNCE_MS)
  }, [persistLayoutOnly, referenceMode])
  scheduleLayoutSaveRef.current = scheduleLayoutSave

  const updateLayoutState = useCallback(
    (nextState: ProjectSitemapState) => {
      updateState(nextState, { markDirty: false })
      if (referenceMode) return
      if (saveStatusRef.current === 'saved') {
        scheduleLayoutSave()
      }
    },
    [referenceMode, scheduleLayoutSave, updateState],
  )

  const applyCommand = useCallback(
    (result: SitemapCommandResult, options?: { relayout?: boolean }): string | undefined => {
      if (referenceMode) {
        return 'This sitemap is read-only.'
      }
      if (!result.ok || !result.nextState) {
        return result.error ?? 'Could not complete this change.'
      }
      let nextState = result.nextState
      if (options?.relayout) {
        nextState = commandApplySitemapAutoLayout(
          nextState,
          computeSitemapLayoutPositions(nextState.pages),
        )
      }
      updateState(nextState)
      return undefined
    },
    [referenceMode, updateState],
  )

  const setSelectedPageId = useCallback((pageId: string | null) => {
    setSelectedPageIdState(pageId)
    setSettingsPageId(null)
  }, [])

  const renamePage = useCallback(
    (pageId: string, name: string): string | undefined => {
      if (!stateRef.current) return 'Sitemap is not ready.'
      return applyCommand(commandUpdatePageMeta(stateRef.current, { pageId, name }))
    },
    [applyCommand],
  )

  const renameSection = useCallback(
    (pageId: string, sectionId: string, title: string): string | undefined => {
      if (!stateRef.current) return 'Sitemap is not ready.'
      return applyCommand(commandRenameSection(stateRef.current, { pageId, sectionId, title }))
    },
    [applyCommand],
  )

  const updatePageMeta = useCallback(
    (
      pageId: string,
      patch: { name?: string; slug?: string; title?: string; description?: string },
    ): string | undefined => {
      if (!stateRef.current) return 'Sitemap is not ready.'
      return applyCommand(commandUpdatePageMeta(stateRef.current, { pageId, ...patch }))
    },
    [applyCommand],
  )

  const addSection = useCallback(
    (pageId: string): { sectionId?: string; error?: string } => {
      if (referenceMode) return { error: 'This sitemap is read-only.' }
      const current = stateRef.current
      if (!current) return { error: 'Sitemap is not ready.' }
      const result = commandAddSection(current, { pageId, title: 'New section' })
      if (!result.ok || !result.nextState) {
        return { error: result.error ?? 'Could not add section.' }
      }
      updateState(result.nextState)
      return { sectionId: result.createdSectionId }
    },
    [referenceMode, updateState],
  )

  const reorderPage = useCallback(
    (pageId: string, direction: 'up' | 'down') => {
      if (!stateRef.current) return
      applyCommand(commandReorderPage(stateRef.current, pageId, direction), { relayout: true })
    },
    [applyCommand],
  )

  const reorderSection = useCallback(
    (pageId: string, sectionId: string, direction: 'up' | 'down') => {
      if (!stateRef.current) return
      applyCommand(commandReorderSection(stateRef.current, { pageId, sectionId, direction }))
    },
    [applyCommand],
  )

  const reparentPage = useCallback(
    (pageId: string, targetParentId: string): string | undefined => {
      if (!stateRef.current) return 'Sitemap is not ready.'
      return applyCommand(commandReparentPage(stateRef.current, pageId, targetParentId), {
        relayout: true,
      })
    },
    [applyCommand],
  )

  const deletePage = useCallback(
    (pageId: string): string | undefined => {
      if (!stateRef.current) return 'Sitemap is not ready.'
      const error = applyCommand(commandDeletePage(stateRef.current, pageId))
      if (!error) {
        setSelectedPageIdState((current) => (current === pageId ? null : current))
        setSettingsPageId((current) => (current === pageId ? null : current))
      }
      return error
    },
    [applyCommand],
  )

  const deleteSection = useCallback(
    (pageId: string, sectionId: string): string | undefined => {
      if (!stateRef.current) return 'Sitemap is not ready.'
      return applyCommand(commandDeleteSection(stateRef.current, { pageId, sectionId }))
    },
    [applyCommand],
  )

  const movePagePosition = useCallback(
    (positions: Record<string, SitemapNodePosition>) => {
      if (referenceMode) return
      const current = stateRef.current
      if (!current) return
      updateLayoutState(commandCommitSitemapLayout(current, positions))
    },
    [referenceMode, updateLayoutState],
  )

  const setViewport = useCallback(
    (viewport: SitemapViewportState) => {
      const current = stateRef.current
      if (!current) return
      if (
        current.viewport &&
        current.viewport.x === viewport.x &&
        current.viewport.y === viewport.y &&
        current.viewport.zoom === viewport.zoom &&
        current.viewport.canvasWidth === viewport.canvasWidth &&
        current.viewport.canvasHeight === viewport.canvasHeight
      ) {
        return
      }
      updateLayoutState(commandSetSitemapViewport(current, viewport))
    },
    [updateLayoutState],
  )

  const arrange = useCallback(() => {
    if (referenceMode) return
    const current = stateRef.current
    if (!current) return
    updateLayoutState(
      commandApplySitemapAutoLayout(current, computeSitemapLayoutPositions(current.pages)),
    )
    setFitViewNonce((nonce) => nonce + 1)
  }, [referenceMode, updateLayoutState])

  return {
    state,
    insufficientReason,
    saveStatus,
    saveErrorMessage,
    selectedPageId,
    toolMode,
    fitViewNonce,
    settingsPageId,
    setSelectedPageId,
    setToolMode,
    setSettingsPageId,
    getState: () => stateRef.current,
    persistNow,
    renamePage,
    renameSection,
    updatePageMeta,
    addSection,
    reorderPage,
    reorderSection,
    reparentPage,
    deletePage,
    deleteSection,
    movePagePosition,
    setViewport,
    arrange,
  }
}
