import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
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
  computeSitemapRevision,
  commandAddPage,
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
import { reconcileSitemapWithScope } from '../domain/sitemap-reconcile'
import { getSitemapSourceStatus, type SitemapSourceStatus } from '../domain/sitemap-selectors'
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
  sourceStatus: SitemapSourceStatus
  setSelectedPageId: (pageId: string | null) => void
  setToolMode: (mode: CanvasToolMode) => void
  setSettingsPageId: (pageId: string | null) => void
  persistNow: () => Promise<boolean>
  renamePage: (pageId: string, name: string) => string | undefined
  renameSection: (pageId: string, sectionId: string, title: string) => string | undefined
  updatePageMeta: (
    pageId: string,
    patch: { name?: string; slug?: string; title?: string; description?: string },
  ) => string | undefined
  addPage: (parentPageId: string | null) => string | undefined
  addSection: (pageId: string) => { sectionId?: string; error?: string }
  reorderPage: (pageId: string, direction: 'up' | 'down') => void
  reorderSection: (pageId: string, sectionId: string, direction: 'up' | 'down') => void
  reparentPage: (pageId: string, targetParentId: string) => string | undefined
  deletePage: (pageId: string) => string | undefined
  deleteSection: (pageId: string, sectionId: string) => string | undefined
  movePagePosition: (positions: Record<string, SitemapNodePosition>) => void
  setViewport: (viewport: SitemapViewportState) => void
  arrange: () => void
  reconcile: () => string | undefined
  createFirstPage: () => string | undefined
}

function getConfirmedDiscovery(project: ProjectRecord | null): ConfirmedDiscoveryContext | null {
  return (
    project?.confirmedDiscovery ?? project?.featureGenerationHandoff?.confirmedDiscovery ?? null
  )
}

export function useSitemapWorkspace(input: SitemapWorkspaceInput): SitemapWorkspace {
  const { project, canvasState, ownerId, projectService, referenceMode } = input
  const saveMutation = useSaveSitemapMutation(ownerId, projectService)
  const [state, setState] = useState<ProjectSitemapState | null>(null)
  const [insufficientReason, setInsufficientReason] = useState<string | null>(null)
  const [saveStatus, setSaveStatus] = useState<CanvasSaveStatus>('saved')
  const [saveErrorMessage, setSaveErrorMessage] = useState<string | null>(null)
  const [selectedPageId, setSelectedPageIdState] = useState<string | null>(null)
  const [toolMode, setToolMode] = useState<CanvasToolMode>('select')
  const [fitViewNonce, setFitViewNonce] = useState(0)
  const [settingsPageId, setSettingsPageId] = useState<string | null>(null)
  const initializedProjectRef = useRef<string | null>(null)
  const latestStateRef = useRef<ProjectSitemapState | null>(null)
  const stateRef = useRef<ProjectSitemapState | null>(null)
  const canvasRef = useRef<ProjectFeatureCanvasState | null>(canvasState)
  const discoveryRef = useRef<ConfirmedDiscoveryContext | null>(getConfirmedDiscovery(project))
  const saveTimerRef = useRef<number | null>(null)
  const mountedRef = useRef(true)

  useEffect(() => {
    canvasRef.current = canvasState
    discoveryRef.current = getConfirmedDiscovery(project)
  }, [canvasState, project])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      window.clearTimeout(saveTimerRef.current ?? undefined)
    }
  }, [])

  const persistState = useCallback(
    async (nextState: ProjectSitemapState): Promise<boolean> => {
      if (!project || referenceMode) {
        return true
      }
      latestStateRef.current = nextState
      setSaveStatus('saving')
      setSaveErrorMessage(null)
      try {
        await saveMutation.mutateAsync({
          projectId: project.id,
          sitemapState: nextState,
        })
        if (mountedRef.current && latestStateRef.current === nextState) {
          setSaveStatus('saved')
        }
        return true
      } catch (err) {
        if (mountedRef.current && latestStateRef.current === nextState) {
          setSaveStatus('error')
          setSaveErrorMessage(err instanceof Error ? err.message : "Couldn't save sitemap")
        }
        return false
      }
    },
    [project, referenceMode, saveMutation],
  )

  const updateState = useCallback(
    (nextState: ProjectSitemapState, options?: { markDirty?: boolean }) => {
      const markDirty = options?.markDirty ?? true
      stateRef.current = nextState
      latestStateRef.current = nextState
      setState(nextState)
      setInsufficientReason(null)
      if (markDirty && !referenceMode) {
        setSaveStatus('dirty')
        setSaveErrorMessage(null)
      }
    },
    [referenceMode],
  )

  // One-time hydration: persisted sitemap wins; legacy projects without one
  // derive from confirmed Scope once and persist the canonical result.
  useEffect(() => {
    if (!project || initializedProjectRef.current === project.id) {
      return
    }
    if (project.sitemapState && !isLegacyGeneratedSitemap(project.sitemapState)) {
      initializedProjectRef.current = project.id
      stateRef.current = project.sitemapState
      latestStateRef.current = project.sitemapState
      setState(project.sitemapState)
      setSaveStatus('saved')
      return
    }
    if (!canvasState) {
      if (project.sitemapState) {
        initializedProjectRef.current = project.id
        stateRef.current = project.sitemapState
        latestStateRef.current = project.sitemapState
        setState(project.sitemapState)
        setSaveStatus('saved')
      }
      return
    }
    const confirmed = getConfirmedDiscovery(project)
    if (!confirmed) {
      if (project.sitemapState) {
        initializedProjectRef.current = project.id
        stateRef.current = project.sitemapState
        latestStateRef.current = project.sitemapState
        setState(project.sitemapState)
        setSaveStatus('saved')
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
      setSaveStatus(referenceMode ? 'saved' : 'dirty')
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
        setSaveStatus('saved')
      } else {
        setSaveStatus('dirty')
        void persistState(nextState)
      }
      return
    }
    setInsufficientReason(generated.reason)
  }, [canvasState, persistState, project, referenceMode])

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
    saveTimerRef.current = null
    return persistState(current)
  }, [persistState, referenceMode])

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

  const addPage = useCallback(
    (parentPageId: string | null): string | undefined => {
      const current = stateRef.current
      if (!current) return 'Sitemap is not ready.'
      const result = commandAddPage(current, {
        name: 'New page',
        parentPageId,
      })
      const error = applyCommand(result, { relayout: true })
      if (error) return error
      if (result.createdPageId) {
        setSelectedPageIdState(result.createdPageId)
      }
      return undefined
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
      updateState(commandCommitSitemapLayout(current, positions))
    },
    [referenceMode, updateState],
  )

  const setViewport = useCallback(
    (viewport: SitemapViewportState) => {
      const current = stateRef.current
      if (!current) return
      if (
        current.viewport &&
        current.viewport.x === viewport.x &&
        current.viewport.y === viewport.y &&
        current.viewport.zoom === viewport.zoom
      ) {
        return
      }
      updateState(commandSetSitemapViewport(current, viewport))
    },
    [updateState],
  )

  const arrange = useCallback(() => {
    if (referenceMode) return
    const current = stateRef.current
    if (!current) return
    updateState(
      commandApplySitemapAutoLayout(current, computeSitemapLayoutPositions(current.pages)),
    )
    setFitViewNonce((nonce) => nonce + 1)
  }, [referenceMode, updateState])

  const createFirstPage = useCallback((): string | undefined => {
    if (referenceMode) return 'This sitemap is read-only.'
    const current = stateRef.current
    const canvas = canvasRef.current
    const projectId = project?.id
    if (!canvas || !projectId) {
      return 'Confirmed Scope is required before creating a page.'
    }
    const base: ProjectSitemapState = current ?? {
      projectId,
      revision: computeSitemapRevision([]),
      sourceHierarchyRevision: canvas.hierarchyRevision,
      applicability: 'applicable',
      notApplicableReason: '',
      pages: [],
      positions: {},
      hasInitialLayout: true,
      viewport: null,
      updatedAt: new Date().toISOString(),
    }
    const result = commandAddPage(base, { name: 'New page', parentPageId: null })
    if (!result.ok || !result.nextState) {
      return result.error ?? 'Could not create a page.'
    }
    updateState(result.nextState)
    if (result.createdPageId) {
      setSelectedPageIdState(result.createdPageId)
    }
    return undefined
  }, [project?.id, referenceMode, updateState])

  const reconcile = useCallback((): string | undefined => {
    if (referenceMode) return 'This sitemap is read-only.'
    const current = stateRef.current
    const canvas = canvasRef.current
    const confirmed = discoveryRef.current
    if (!project || !canvas || !confirmed) {
      return 'Confirmed Scope and Discovery are required to reconcile the sitemap.'
    }
    const result = reconcileSitemapWithScope({
      projectId: project.id,
      confirmedDiscovery: confirmed,
      featureCanvas: canvas,
      existing:
        current ??
        buildNotApplicableSitemapState({
          projectId: project.id,
          reason: '',
          sourceHierarchyRevision: canvas.hierarchyRevision,
        }),
    })
    if (result.status === 'not-applicable') {
      updateState(
        buildNotApplicableSitemapState({
          projectId: project.id,
          reason: result.reason,
          sourceHierarchyRevision: canvas.hierarchyRevision,
          existing: current,
        }),
      )
      setSelectedPageIdState(null)
      return undefined
    }
    if (result.status === 'insufficient') {
      return result.reason
    }
    updateState(result.state)
    return undefined
  }, [project, referenceMode, updateState])

  const sourceStatus = useMemo(
    () =>
      getSitemapSourceStatus(
        state,
        canvasState?.nodes ?? [],
        canvasState?.hierarchyRevision ?? null,
      ),
    [canvasState?.hierarchyRevision, canvasState?.nodes, state],
  )

  return {
    state,
    insufficientReason,
    saveStatus,
    saveErrorMessage,
    selectedPageId,
    toolMode,
    fitViewNonce,
    settingsPageId,
    sourceStatus,
    setSelectedPageId,
    setToolMode,
    setSettingsPageId,
    persistNow,
    renamePage,
    renameSection,
    updatePageMeta,
    addPage,
    addSection,
    reorderPage,
    reorderSection,
    reparentPage,
    deletePage,
    deleteSection,
    movePagePosition,
    setViewport,
    arrange,
    reconcile,
    createFirstPage,
  }
}
