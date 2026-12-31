import { Link, useNavigate } from '@tanstack/react-router'
import { AlertCircle, ArrowLeft, ArrowRight, Loader2, Plus } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { GENERATION_STATE_VISIBILITY_DELAY_MS, GenerationState } from '@/components/brand'
import {
  PreWorkspaceLayout,
  type PersistenceStatus,
  type PreWorkspaceStage,
} from '@/components/layout/pre-workspace/pre-workspace-layout'
import { Button, getButtonClassName } from '@/components/ui/button'
import { MissingDraftRecoveryCard } from '@/features/discovery/components/discovery-recovery-state'
import type { PlanId } from '@/features/pricing/pricing-content'
import {
  useCompleteTechStackMutation,
  useProjectQuery,
  useSaveTechStackDraftMutation,
} from '@/features/projects/hooks/use-projects'
import { stableJson } from '@/lib/stable-json'
import type { ConfirmedDiscoveryContext } from '@/schemas/discovery'
import type { ProjectRecord } from '@/schemas/project'
import {
  computeDiscoveryRevision,
  computeStackRevision,
  deriveModifiedCount,
  findMissingRequiredCategoryIds,
  type ProjectTechStackDraft,
  type StackCategoryDefinition,
  type TechnologyDefinition,
} from '@/schemas/tech-stack'
import { recoverFeatureGenerationFn, startFeatureGenerationFn } from '@/services/ai-functions'
import { serverProjectService } from '@/services/project-client'
import type { ProjectService } from '@/services/projects'
import { TechStackOperationError, type TechStackService } from '@/services/tech-stack'
import { serverTechStackService } from '@/services/tech-stack-client'
import { useSessionStore } from '@/stores/session'
import { evaluateStackCompatibility, collectActiveEcosystems } from './compatibility-rules'
import { AddCategoryDialog } from './components/add-category-dialog'
import { ArchitectureSelector } from './components/architecture-selector'
import { CompatibilityPanel } from './components/compatibility-panel'
import { CompatibilityResolutionDialog } from './components/compatibility-resolution'
import {
  FeatureGenerationFailureCard,
  RecommendationFailureCard,
  TechStackRecoveryBanner,
} from './components/generation-state'
import { RecommendationOverview } from './components/recommendation-overview'
import { TechnologyCard } from './components/technology-card'
import { TechnologySelectionDialog } from './components/technology-selection-dialog'
import {
  applyResetToRecommended,
  buildManualOnlyDraft,
  createDraftFromBaseline,
  mergeStackAfterRequirementsRefresh,
} from './content/recommendation-fixtures'
import {
  CORE_CATEGORY_DEFINITIONS,
  CATALOG_BY_ID,
  CATALOG_LEGACY_ALIASES,
  MOBILE_COMPANION_NOTES,
  resolveTechnology,
  supportsCategory,
  type SearchCatalogOptions,
} from './content/technology-catalog'
import {
  getCoreCategoryIdsForArchitecture,
  isMobileArchitectureMode,
  isSimpleInformationalProject,
  resolveArchitectureMode,
  resolvePlatformForArchitecture,
  switchArchitectureMode,
} from './domain/architecture'
import {
  isFrontendImpliedByFramework,
  resolveCategoryRequirementStatus,
} from './domain/stack-capabilities'
import type { ArchitectureMode } from '@/schemas/tech-stack'

export interface TechStackPageProps {
  projectId: string
  projectService?: ProjectService
  techStackService?: TechStackService
  planTier?: PlanId
  /** Planning keeps the editable selection page; reference reuses the same UI read-only. */
  mode?: 'planning' | 'reference'
  onReferenceBack?: () => void
  onExitNavigate?: () => void
  onCompletedGeneration?: (project: ProjectRecord) => void
}

type TechStackPhase =
  | 'preparing'
  | 'recommend-failed'
  | 'workspace'
  | 'generating-features'
  | 'feature-gen-failed'

interface WorkspaceSessionProps {
  project: ProjectRecord
  confirmedDiscovery: ConfirmedDiscoveryContext
  ownerId: string
  projectService: ProjectService
  techStackService: TechStackService
  planTier: PlanId
  mode?: 'planning' | 'reference'
  onReferenceBack?: () => void
  onExitNavigate?: () => void
  onCompletedGeneration?: (project: ProjectRecord) => void
}

function TechStackWorkspaceSession({
  project,
  confirmedDiscovery,
  ownerId,
  projectService,
  techStackService,
  planTier,
  mode = 'planning',
  onReferenceBack,
  onExitNavigate,
  onCompletedGeneration,
}: WorkspaceSessionProps) {
  const navigate = useNavigate()
  const isReference = mode === 'reference'
  const saveDraftMutation = useSaveTechStackDraftMutation(ownerId, projectService)
  const completeTechStackMutation = useCompleteTechStackMutation(ownerId, projectService)

  const currentDiscoveryRevision = useMemo(
    () => computeDiscoveryRevision(confirmedDiscovery),
    [confirmedDiscovery],
  )

  const [draft, setDraft] = useState<ProjectTechStackDraft | null>(() => {
    const stored = project.techStackDraft
    if (!stored || isReference) return stored ?? null
    // The saved result can predate the current compatibility rules.
    return { ...stored, compatibility: evaluateStackCompatibility(stored) }
  })
  const [phase, setPhase] = useState<TechStackPhase>(() =>
    project.techStackDraft || isReference ? 'workspace' : 'preparing',
  )
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>(() =>
    project.techStackDraft ? 'saved' : 'idle',
  )
  const [isOffline, setIsOffline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine === false : false,
  )
  const [isSavingExit, setIsSavingExit] = useState(false)
  const [usageErrorVisible, setUsageErrorVisible] = useState(false)
  const [networkErrorVisible, setNetworkErrorVisible] = useState(false)
  const [validationMessage, setValidationMessage] = useState<string | null>(null)
  const [featureGenerationError, setFeatureGenerationError] = useState<string>()
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [retryingCategoryId, setRetryingCategoryId] = useState<string | null>(null)
  const [isGenerationStateVisible, setIsGenerationStateVisible] = useState(false)
  const [architectureNotice, setArchitectureNotice] = useState<string | null>(null)

  const [activeSelectorCategoryId, setActiveSelectorCategoryId] = useState<string | null>(null)
  const [addCategoryOpen, setAddCategoryOpen] = useState(false)
  const [resolutionOpen, setResolutionOpen] = useState(false)

  const recommendAbortRef = useRef<AbortController | null>(null)
  const recommendTokenRef = useRef(0)
  const generateAbortRef = useRef<AbortController | null>(null)
  const generateTokenRef = useRef(0)
  const generationVisibilityTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const startDelayedGenerationVisibility = () => {
    if (generationVisibilityTimerRef.current) {
      clearTimeout(generationVisibilityTimerRef.current)
    }
    setIsGenerationStateVisible(false)
    generationVisibilityTimerRef.current = setTimeout(() => {
      generationVisibilityTimerRef.current = null
      setIsGenerationStateVisible(true)
    }, GENERATION_STATE_VISIBILITY_DELAY_MS)
  }

  const clearDelayedGenerationVisibility = () => {
    if (generationVisibilityTimerRef.current) {
      clearTimeout(generationVisibilityTimerRef.current)
      generationVisibilityTimerRef.current = null
    }
    setIsGenerationStateVisible(false)
  }

  const savedDraftRef = useRef(project.techStackDraft)
  const draftRef = useRef(draft)
  useEffect(() => {
    draftRef.current = draft
  }, [draft])

  const projectRevisionRef = useRef(project.revision ?? 0)
  const techStackWriteRevisionRef = useRef(project.techStackWriteRevision ?? 0)
  const persistQueueRef = useRef<ProjectTechStackDraft | null>(null)
  const persistFlushRef = useRef<Promise<boolean> | null>(null)

  useEffect(() => {
    const onOffline = () => setIsOffline(true)
    const onOnline = () => setIsOffline(false)
    window.addEventListener('offline', onOffline)
    window.addEventListener('online', onOnline)

    return () => {
      window.removeEventListener('offline', onOffline)
      window.removeEventListener('online', onOnline)
      recommendAbortRef.current?.abort()
      generateAbortRef.current?.abort()
      if (generationVisibilityTimerRef.current) {
        clearTimeout(generationVisibilityTimerRef.current)
      }
    }
  }, [])

  const startPersistFlush = (): Promise<boolean> => {
    if (persistFlushRef.current) {
      return persistFlushRef.current
    }
    const run = async (): Promise<boolean> => {
      while (true) {
        const snapshot = persistQueueRef.current
        if (!snapshot) {
          break
        }
        persistQueueRef.current = null
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          persistQueueRef.current = snapshot
          setIsOffline(true)
          setNetworkErrorVisible(true)
          setSaveState('error')
          persistFlushRef.current = null
          return false
        }
        try {
          const saved = await saveDraftMutation.mutateAsync({
            projectId: project.id,
            techStackDraft: snapshot,
            expectedRevision: projectRevisionRef.current,
            expectedWriteRevision: techStackWriteRevisionRef.current,
          })
          savedDraftRef.current = saved.techStackDraft ?? snapshot
          if (typeof saved.revision === 'number') {
            projectRevisionRef.current = saved.revision
          }
          if (typeof saved.techStackWriteRevision === 'number') {
            techStackWriteRevisionRef.current = saved.techStackWriteRevision
          }
        } catch {
          persistQueueRef.current = persistQueueRef.current ?? snapshot
          setSaveState('error')
          persistFlushRef.current = null
          return false
        }
      }
      setSaveState('saved')
      setNetworkErrorVisible(false)
      persistFlushRef.current = null
      return true
    }
    const promise = run()
    persistFlushRef.current = promise
    return promise
  }

  const persistDraft = (nextDraft: ProjectTechStackDraft): Promise<boolean> => {
    if (isReference) {
      return Promise.resolve(true)
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      persistQueueRef.current = nextDraft
      setIsOffline(true)
      setNetworkErrorVisible(true)
      setSaveState('error')
      return Promise.resolve(false)
    }

    persistQueueRef.current = nextDraft
    setSaveState('saving')
    const drain = (): Promise<boolean> => {
      const active = persistFlushRef.current ?? startPersistFlush()
      return active.then((ok) => {
        if (!ok) {
          return false
        }
        if (persistQueueRef.current) {
          return drain()
        }
        return true
      })
    }
    return drain()
  }

  const executeRecommendationAsync = async () => {
    startDelayedGenerationVisibility()
    recommendAbortRef.current?.abort()
    const controller = new AbortController()
    recommendAbortRef.current = controller
    const token = ++recommendTokenRef.current

    try {
      const baseline = await techStackService.recommendStack({
        projectId: project.id,
        projectName: project.name,
        confirmedDiscovery,
        ...(project.platform ? { platform: project.platform } : {}),
        signal: controller.signal,
      })

      if (recommendTokenRef.current !== token || controller.signal.aborted) {
        return
      }
      // Guard against overwriting an existing manual draft created meanwhile
      if (draftRef.current) {
        return
      }

      const initialDraft = createDraftFromBaseline({
        projectId: project.id,
        baseline,
      })
      draftRef.current = initialDraft
      setDraft(initialDraft)
      setPhase('workspace')
      void persistDraft(initialDraft)
    } catch (error) {
      if (recommendTokenRef.current !== token || controller.signal.aborted) {
        return
      }
      if (error instanceof TechStackOperationError) {
        if (error.code === 'cancelled') {
          setPhase('workspace')
          return
        }
        if (error.code === 'insufficient-usage') {
          setUsageErrorVisible(true)
          const manualFallback = buildManualOnlyDraft({
            projectId: project.id,
            projectName: project.name,
            confirmedDiscovery,
            ...(project.platform ? { platform: project.platform } : {}),
          })
          draftRef.current = manualFallback
          setDraft(manualFallback)
          setPhase('workspace')
          void persistDraft(manualFallback)
          return
        }
        if (error.code === 'network-interrupted') {
          setNetworkErrorVisible(true)
          setPhase('recommend-failed')
          return
        }
      }
      setPhase('recommend-failed')
    } finally {
      clearDelayedGenerationVisibility()
    }
  }

  const runInitialRecommendation = () => {
    if (isReference) {
      return
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setIsOffline(true)
      setNetworkErrorVisible(true)
      setPhase('recommend-failed')
      return
    }
    setPhase('preparing')
    startDelayedGenerationVisibility()
    setUsageErrorVisible(false)
    setNetworkErrorVisible(false)
    void executeRecommendationAsync()
  }

  // Run initial recommendation cleanly on first visit when no saved stack draft exists
  useEffect(() => {
    if (isReference) {
      return
    }
    if (project.techStackDraft) {
      return
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return
    }
    let disposed = false
    queueMicrotask(() => {
      if (!disposed) {
        void executeRecommendationAsync()
      }
    })
    return () => {
      disposed = true
      recommendAbortRef.current?.abort()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.id])

  const goBackToLibrary = () => {
    if (onExitNavigate) {
      onExitNavigate()
      return
    }
    void navigate({ to: '/app' })
  }

  const goBackToDiscovery = () => {
    void navigate({
      to: '/projects/$projectId/discovery',
      params: { projectId: project.id },
    })
  }

  const handleChooseManuallyFromFailure = () => {
    if (isReference) {
      return
    }
    recommendTokenRef.current += 1
    recommendAbortRef.current?.abort()
    const manualDraft = buildManualOnlyDraft({
      projectId: project.id,
      projectName: project.name,
      confirmedDiscovery,
      ...(project.platform ? { platform: project.platform } : {}),
    })
    draftRef.current = manualDraft
    setDraft(manualDraft)
    setPhase('workspace')
    void persistDraft(manualDraft)
  }

  const commitDraftUpdate = (nextDraft: ProjectTechStackDraft) => {
    if (isReference) {
      return
    }
    setValidationMessage(null)
    const evaluatedDraft: ProjectTechStackDraft = {
      ...nextDraft,
      compatibility: evaluateStackCompatibility(nextDraft),
    }
    draftRef.current = evaluatedDraft
    setDraft(evaluatedDraft)
    void persistDraft(evaluatedDraft)
  }

  const handleApplySelection = ({
    categoryId,
    technologyId,
    customTechnology,
  }: {
    categoryId: string
    technologyId: string | null
    customTechnology?: TechnologyDefinition
  }) => {
    if (isReference) {
      return
    }
    const current = draftRef.current
    if (!current) {
      return
    }

    const nextCustomMap = customTechnology
      ? { ...current.customTechnologies, [customTechnology.id]: customTechnology }
      : { ...current.customTechnologies }

    const resolvedTech = resolveTechnology(technologyId, nextCustomMap)
    let nextCategories = current.categories
    let nextSelections = current.selections.map((sel) => {
      if (sel.categoryId !== categoryId) {
        return sel
      }
      const baseItem = current.baseline?.items.find((item) => item.categoryId === categoryId)
      const matchingOriginal =
        baseItem?.recommendationStatus === 'recommended' && baseItem.technologyId === technologyId
      return {
        ...sel,
        technologyId,
        customContext: customTechnology?.customContext,
        rationale: customTechnology
          ? customTechnology.customContext || 'Custom technology selected.'
          : matchingOriginal
            ? baseItem!.rationale
            : resolvedTech?.shortDescription || sel.rationale,
      }
    })

    // Expose optional companion web UI slot when Capacitor is chosen on mobile.
    if (categoryId === 'mobile-framework' && technologyId === 'capacitor') {
      if (!nextCategories.some((cat) => cat.id === 'frontend')) {
        const feDef = CORE_CATEGORY_DEFINITIONS.frontend!
        nextCategories = [...nextCategories, { ...feDef, required: false }]
        nextSelections = [
          ...nextSelections,
          {
            categoryId: 'frontend',
            technologyId: null,
            recommendationStatus: 'manual',
            rationale: 'Optional web UI framework packaged inside Capacitor.',
          },
        ]
      }
    }

    const nextRevision = computeStackRevision({
      categories: nextCategories,
      selections: nextSelections,
      customTechnologies: nextCustomMap,
    })

    const nextDraft: ProjectTechStackDraft = {
      ...current,
      categories: nextCategories,
      stackRevision: nextRevision,
      selections: nextSelections,
      customTechnologies: nextCustomMap,
      compatibility: {
        stackRevision: nextRevision,
        status: 'not-checked',
        issues: [],
      },
      updatedAt: new Date().toISOString(),
    }

    setArchitectureNotice(null)
    setActiveSelectorCategoryId(null)
    commitDraftUpdate(nextDraft)
  }

  const handleClearSelection = (categoryId: string) => {
    if (isReference) return
    const current = draftRef.current
    if (!current) return
    const category = current.categories.find((c) => c.id === categoryId)
    const allowImpliedClear =
      categoryId === 'frontend' && Boolean(isFrontendImpliedByFramework(current))
    if (!category || (category.required && !allowImpliedClear)) return
    handleApplySelection({ categoryId, technologyId: null })
  }

  const handleSwitchArchitecture = (nextMode: ArchitectureMode) => {
    if (isReference) return
    const current = draftRef.current
    if (!current) return
    const result = switchArchitectureMode({
      draft: current,
      nextMode,
      categoryCatalog: CORE_CATEGORY_DEFINITIONS,
      resolveTechSupportsCategory: (technologyId, categoryId) => {
        const direct = CATALOG_BY_ID[technologyId]
        const mapped = CATALOG_LEGACY_ALIASES[technologyId]
        const tech = direct ?? (mapped ? CATALOG_BY_ID[mapped] : undefined)
        return tech ? supportsCategory(tech, categoryId) : false
      },
      resolveTechImpliedRuntime: (technologyId) => {
        const direct = CATALOG_BY_ID[technologyId]
        const mapped = CATALOG_LEGACY_ALIASES[technologyId]
        return (direct ?? (mapped ? CATALOG_BY_ID[mapped] : undefined))?.impliedRuntime
      },
      evaluateCompatibility: evaluateStackCompatibility,
      isSimpleProject: isSimpleInformationalProject(confirmedDiscovery),
    })

    const parts: string[] = []
    if (result.migratedCategoryNames.length > 0) {
      parts.push(`Migrated: ${result.migratedCategoryNames.join(', ')}.`)
    }
    if (result.removedCategoryNames.length > 0) {
      parts.push(`Removed incompatible selections: ${result.removedCategoryNames.join(', ')}.`)
    }
    if (parts.length > 0) {
      setArchitectureNotice(
        `Switched architecture. ${parts.join(' ')} Compatible selections were preserved.`,
      )
    } else {
      setArchitectureNotice(null)
    }

    commitDraftUpdate(result.draft)
  }

  const handleAddCategory = (category: StackCategoryDefinition) => {
    if (isReference) {
      return
    }
    const current = draftRef.current
    if (!current) {
      return
    }
    if (current.categories.some((c) => c.id === category.id)) {
      setActiveSelectorCategoryId(category.id)
      return
    }

    const nextCategories = [...current.categories, category]
    const nextSelections = [
      ...current.selections,
      {
        categoryId: category.id,
        technologyId: null,
        recommendationStatus: 'manual' as const,
        rationale: category.description,
      },
    ]

    const nextRevision = computeStackRevision({
      architectureMode: current.architectureMode,
      categories: nextCategories,
      selections: nextSelections,
      customTechnologies: current.customTechnologies,
    })

    const nextDraft: ProjectTechStackDraft = {
      ...current,
      categories: nextCategories,
      selections: nextSelections,
      stackRevision: nextRevision,
      compatibility: {
        stackRevision: nextRevision,
        status: 'not-checked',
        issues: [],
      },
      updatedAt: new Date().toISOString(),
    }

    commitDraftUpdate(nextDraft)
    setActiveSelectorCategoryId(category.id)
  }

  const handleResetToRecommended = () => {
    if (isReference) {
      return
    }
    const current = draftRef.current
    if (!current) {
      return
    }
    const resetDraft = applyResetToRecommended(current)
    commitDraftUpdate(resetDraft)
  }

  const handleApplyResolutionChanges = (
    changes: { categoryId: string; technologyId: string | null }[],
  ) => {
    if (isReference) {
      return
    }
    const current = draftRef.current
    if (!current) {
      return
    }
    const changeMap = new Map(changes.map((c) => [c.categoryId, c.technologyId]))
    const nextSelections = current.selections.map((sel) => {
      if (!changeMap.has(sel.categoryId)) {
        return sel
      }
      const nextTechId = changeMap.get(sel.categoryId) ?? null
      if (nextTechId === null) {
        const cat = current.categories.find((c) => c.id === sel.categoryId)
        return {
          ...sel,
          technologyId: null,
          customContext: undefined,
          rationale: cat?.description ?? sel.rationale,
        }
      }
      const baseItem = current.baseline?.items.find((b) => b.categoryId === sel.categoryId)
      const resolved = resolveTechnology(nextTechId, current.customTechnologies)
      return {
        ...sel,
        technologyId: nextTechId,
        rationale:
          baseItem?.technologyId === nextTechId
            ? baseItem.rationale
            : resolved?.shortDescription || sel.rationale,
      }
    })

    const nextRevision = computeStackRevision({
      architectureMode: current.architectureMode,
      categories: current.categories,
      selections: nextSelections,
      customTechnologies: current.customTechnologies,
    })

    const provisional: ProjectTechStackDraft = {
      ...current,
      stackRevision: nextRevision,
      selections: nextSelections,
      compatibility: {
        stackRevision: nextRevision,
        status: 'not-checked',
        issues: [],
      },
      updatedAt: new Date().toISOString(),
    }

    const evaluated = evaluateStackCompatibility(provisional)
    commitDraftUpdate({
      ...provisional,
      compatibility: evaluated,
    })
  }

  const handleRetryCategory = async (categoryId: string) => {
    if (isReference) {
      return
    }
    const current = draftRef.current
    if (!current) {
      return
    }
    setRetryingCategoryId(categoryId)
    try {
      const recovered = await techStackService.retryCategoryRecommendation({
        projectId: project.id,
        projectName: project.name,
        confirmedDiscovery,
        categoryId,
        ...(project.platform ? { platform: project.platform } : {}),
        architectureMode: resolveArchitectureMode(current, project.platform),
      })

      const latest = draftRef.current
      if (!latest) {
        return
      }
      const nextSelections = latest.selections.map((sel) =>
        sel.categoryId === categoryId ? recovered : sel,
      )
      const nextBaseline = latest.baseline
        ? {
            ...latest.baseline,
            items: latest.baseline.items.map((item) =>
              item.categoryId === categoryId ? recovered : item,
            ),
          }
        : null
      const nextRevision = computeStackRevision({
        architectureMode: latest.architectureMode,
        categories: latest.categories,
        selections: nextSelections,
        customTechnologies: latest.customTechnologies,
      })

      commitDraftUpdate({
        ...latest,
        baseline: nextBaseline,
        selections: nextSelections,
        stackRevision: nextRevision,
        compatibility: {
          stackRevision: nextRevision,
          status: 'not-checked',
          issues: [],
        },
        updatedAt: new Date().toISOString(),
      })
    } catch {
      setValidationMessage(`Couldn't retry ${categoryId}. Choose manually or try again.`)
    } finally {
      setRetryingCategoryId(null)
    }
  }

  const handleRefreshRecommendations = async () => {
    if (isReference) {
      return
    }
    const current = draftRef.current
    if (!current) {
      return
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setIsOffline(true)
      setNetworkErrorVisible(true)
      return
    }

    recommendAbortRef.current?.abort()
    const controller = new AbortController()
    recommendAbortRef.current = controller
    const token = ++recommendTokenRef.current

    setIsRefreshing(true)
    setUsageErrorVisible(false)
    setNetworkErrorVisible(false)

    try {
      const nextBaseline = await techStackService.recommendStack({
        projectId: project.id,
        projectName: project.name,
        confirmedDiscovery,
        ...(project.platform ? { platform: project.platform } : {}),
        architectureMode: resolveArchitectureMode(current, project.platform),
        existingSelections: current.selections,
        signal: controller.signal,
      })

      if (recommendTokenRef.current !== token || controller.signal.aborted) {
        return
      }

      const merged = mergeStackAfterRequirementsRefresh({
        previousDraft: draftRef.current ?? current,
        nextBaseline,
      })
      setIsRefreshing(false)
      commitDraftUpdate(merged)
    } catch (error) {
      if (recommendTokenRef.current !== token || controller.signal.aborted) {
        return
      }
      setIsRefreshing(false)
      if (error instanceof TechStackOperationError) {
        if (error.code === 'insufficient-usage') {
          setUsageErrorVisible(true)
          return
        }
        if (error.code === 'network-interrupted') {
          setNetworkErrorVisible(true)
          return
        }
      }
      setValidationMessage(
        "Couldn't refresh recommendations right now. Your saved stack is intact.",
      )
    }
  }

  const handleSaveAndExit = async () => {
    if (isReference) {
      return
    }
    const current = draftRef.current
    if (!current) {
      goBackToLibrary()
      return
    }
    setIsSavingExit(true)
    const saved = await persistDraft(current)
    setIsSavingExit(false)
    if (!saved) {
      return
    }
    goBackToLibrary()
  }

  const handleGenerateFeatures = async () => {
    if (isReference) {
      return
    }
    if (phase === 'generating-features') {
      return
    }
    const current = draftRef.current
    if (!current) {
      return
    }

    if (current.discoveryRevision !== currentDiscoveryRevision) {
      setValidationMessage(
        'Project requirements changed. Refresh recommendations before generating features.',
      )
      return
    }

    const frontendImplied = Boolean(isFrontendImpliedByFramework(current))
    const missingIds = findMissingRequiredCategoryIds(
      current.categories,
      current.selections,
    ).filter((catId) => !(catId === 'frontend' && frontendImplied))
    if (missingIds.length > 0) {
      const firstCategory = current.categories.find((c) => c.id === missingIds[0])
      setValidationMessage(
        `Select a technology for ${firstCategory?.name ?? 'all required categories'} before generating features.`,
      )
      return
    }

    const evaluatedDraft: ProjectTechStackDraft = {
      ...current,
      compatibility: evaluateStackCompatibility(current),
    }

    if (evaluatedDraft.compatibility.status === 'conflict') {
      setValidationMessage('Resolve the compatibility issue before generating features.')
      return
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setIsOffline(true)
      setNetworkErrorVisible(true)
      return
    }

    if (generateAbortRef.current) return

    const controller = new AbortController()
    generateAbortRef.current = controller
    const token = ++generateTokenRef.current

    setFeatureGenerationError(undefined)
    setUsageErrorVisible(false)
    setNetworkErrorVisible(false)

    try {
      // Flush every pending Tech Stack decision before the server captures the
      // canonical source revisions for the generation operation.
      const saved = savedDraftRef.current
      const needsSave =
        Boolean(persistQueueRef.current || persistFlushRef.current) ||
        stableJson(evaluatedDraft) !==
          stableJson(saved ? { ...saved, updatedAt: evaluatedDraft.updatedAt } : null)
      if ((needsSave && !(await persistDraft(evaluatedDraft))) || controller.signal.aborted) {
        if (!controller.signal.aborted) setValidationMessage("Couldn't save your tech stack.")
        return
      }

      if (techStackService === serverTechStackService) {
        // Register (or recover) the durable operation, then enter the Scope
        // Workspace immediately. The workspace owns skeletons, polling, and
        // canonical acceptance; no full-page generation screen exists here.
        const started = await startFeatureGenerationFn({
          data: {
            projectId: project.id,
            operationId: globalThis.crypto.randomUUID(),
            expectedStackWriteRevision: techStackWriteRevisionRef.current,
          },
          signal: controller.signal,
        })
        if (controller.signal.aborted || generateTokenRef.current !== token) return
        if (!started.ok) {
          if (started.reason === 'usage-limit') {
            setUsageErrorVisible(true)
            return
          }
          if (started.reason === 'network') {
            setNetworkErrorVisible(true)
            return
          }
          setFeatureGenerationError(started.message)
          setPhase('feature-gen-failed')
          return
        }
        if (onCompletedGeneration) {
          const refreshed = await projectService.getProject({
            ownerId,
            projectId: project.id,
          })
          if (refreshed) onCompletedGeneration(refreshed)
          return
        }
        await navigate({
          to: '/projects/$projectId/features',
          params: { projectId: project.id },
        })
        return
      }

      // Injected/non-server services still resolve synchronously, then the same
      // workspace route presents the accepted artifact.
      setPhase('generating-features')
      const handoff = await techStackService.generateFeatures({
        projectId: project.id,
        projectName: project.name,
        confirmedDiscovery,
        draft: evaluatedDraft,
        operationId: globalThis.crypto.randomUUID(),
        ...(project.platform ? { platform: project.platform } : {}),
        expectedStackWriteRevision: techStackWriteRevisionRef.current,
        signal: controller.signal,
      })

      if (
        generateTokenRef.current !== token ||
        controller.signal.aborted ||
        draftRef.current?.stackRevision !== evaluatedDraft.stackRevision ||
        draftRef.current?.discoveryRevision !== evaluatedDraft.discoveryRevision
      ) {
        return
      }

      const updatedProject = await completeTechStackMutation.mutateAsync({
        projectId: project.id,
        techStackDraft: evaluatedDraft,
        featureGenerationHandoff: handoff,
        expectedRevision: projectRevisionRef.current,
        expectedWriteRevision: techStackWriteRevisionRef.current,
      })
      if (typeof updatedProject.revision === 'number') {
        projectRevisionRef.current = updatedProject.revision
      }
      if (typeof updatedProject.techStackWriteRevision === 'number') {
        techStackWriteRevisionRef.current = updatedProject.techStackWriteRevision
      }

      if (generateTokenRef.current !== token) {
        return
      }

      if (onCompletedGeneration) {
        onCompletedGeneration(updatedProject)
        return
      }

      void navigate({
        to: '/projects/$projectId/features',
        params: { projectId: project.id },
      })
    } catch (error) {
      if (generateTokenRef.current !== token || controller.signal.aborted) {
        return
      }
      if (error instanceof TechStackOperationError) {
        if (error.code === 'cancelled') {
          setPhase('workspace')
          return
        }
        if (error.code === 'insufficient-usage') {
          setUsageErrorVisible(true)
          setPhase('workspace')
          return
        }
        if (error.code === 'network-interrupted') {
          setNetworkErrorVisible(true)
          setPhase('workspace')
          return
        }
      }
      setFeatureGenerationError(
        error instanceof Error && error.message ? error.message : "Couldn't generate scope.",
      )
      setPhase('feature-gen-failed')
    } finally {
      if (generateAbortRef.current === controller) {
        generateAbortRef.current = null
      }
    }
  }

  // Refresh/re-entry during Feature Generation restores the Scope Workspace and
  // lets it recover the existing durable operation instead of resuming a
  // full-page generation screen here.
  const needsFeatureRecovery =
    project.planningStage === 'tech-stack' && Boolean(project.techStackDraft)
  useEffect(() => {
    if (isReference || !needsFeatureRecovery || techStackService !== serverTechStackService) return
    const controller = new AbortController()
    void recoverFeatureGenerationFn({ data: { projectId: project.id }, signal: controller.signal })
      .then((result) => {
        if (controller.signal.aborted || !result.ok || !result.operationId) return
        void navigate({
          to: '/projects/$projectId/features',
          params: { projectId: project.id },
          replace: true,
        })
      })
      .catch(() => undefined)
    return () => controller.abort()
  }, [isReference, needsFeatureRecovery, navigate, project.id, techStackService])

  const persistenceStatus: PersistenceStatus = isOffline ? 'offline' : saveState

  const isShowingGenerationState = isGenerationStateVisible && phase === 'preparing'
  const isHoldingWorkspaceDuringGeneration =
    Boolean(draft) && (phase === 'preparing' || phase === 'generating-features')
  const layoutMode =
    phase === 'recommend-failed' ||
    phase === 'feature-gen-failed' ||
    isShowingGenerationState ||
    (phase === 'preparing' && !draft)
      ? 'generation'
      : 'tech-stack'

  const activeStage: PreWorkspaceStage =
    phase === 'generating-features' || phase === 'feature-gen-failed' ? 'features' : 'tech-stack'

  const completedStages: PreWorkspaceStage[] =
    activeStage === 'features' ? ['idea', 'discovery', 'tech-stack'] : ['idea', 'discovery']

  const isCenteredPhase = layoutMode === 'generation'
  const activeSelectorCategory =
    draft?.categories.find((c) => c.id === activeSelectorCategoryId) ?? null
  const activeSelectorSelection = activeSelectorCategory
    ? draft?.selections.find((s) => s.categoryId === activeSelectorCategory.id)
    : undefined
  const activeRecommendedId = activeSelectorCategory
    ? (draft?.baseline?.items.find((item) => item.categoryId === activeSelectorCategory.id)
        ?.technologyId ?? null)
    : null

  const { modifiedCount, modifiedCategoryIds } = draft
    ? deriveModifiedCount(draft)
    : { modifiedCount: 0, modifiedCategoryIds: new Set<string>() }

  const requirementsChanged = Boolean(draft && draft.discoveryRevision !== currentDiscoveryRevision)

  const conflictMap = new Map<
    string,
    NonNullable<typeof draft>['compatibility']['issues'][number]
  >()
  if (draft && draft.compatibility.status === 'conflict') {
    for (const issue of draft.compatibility.issues) {
      for (const catId of issue.affectedCategoryIds) {
        conflictMap.set(catId, issue)
      }
    }
  }

  const isFintrackProject = draft?.baseline?.templateKey === 'fintrack-web'
  const effectiveArchitectureMode = draft
    ? resolveArchitectureMode(draft, project.platform)
    : 'full-stack-framework'
  const effectivePlatform = resolvePlatformForArchitecture(
    effectiveArchitectureMode,
    project.platform ?? 'web',
  )
  const coreCategoryIdSet = new Set(getCoreCategoryIdsForArchitecture(effectiveArchitectureMode))
  const coreCategories = draft
    ? draft.categories.filter((cat) => cat.required || coreCategoryIdSet.has(cat.id))
    : []
  const optionalCategories = draft
    ? draft.categories.filter((cat) => !cat.required && !coreCategoryIdSet.has(cat.id))
    : []

  const selectorCatalogContext: SearchCatalogOptions | undefined = draft
    ? (() => {
        const dbSel = draft.selections.find((sel) => sel.categoryId === 'database')?.technologyId
        const dbTech = dbSel ? resolveTechnology(dbSel, draft.customTechnologies) : null
        const activeFrameworkIds = new Set(
          draft.selections
            .filter(
              (sel) =>
                sel.technologyId !== null &&
                (sel.categoryId === 'frontend' ||
                  sel.categoryId === 'framework' ||
                  sel.categoryId === 'backend-framework' ||
                  sel.categoryId === 'mobile-framework'),
            )
            .map((sel) => sel.technologyId!),
        )
        // A dedicated backend runs the server side of auth, so the UI language
        // must not widen the authentication choices.
        const authFollowsUi =
          activeSelectorCategoryId === 'authentication' &&
          !draft.selections.some(
            (sel) => sel.categoryId === 'backend-framework' && sel.technologyId !== null,
          )
        return {
          platform:
            effectiveArchitectureMode === 'backend-only'
              ? 'backend'
              : activeSelectorCategoryId === 'frontend' &&
                  isMobileArchitectureMode(effectiveArchitectureMode)
                ? 'web'
                : effectivePlatform,
          activeEcosystems: collectActiveEcosystems(draft, {
            includeUi:
              activeSelectorCategoryId === 'ui-library' ||
              activeSelectorCategoryId === 'styling' ||
              activeSelectorCategoryId === 'package-manager' ||
              authFollowsUi,
            includeBackend:
              activeSelectorCategoryId === 'orm' ||
              activeSelectorCategoryId === 'package-manager' ||
              activeSelectorCategoryId === 'authentication',
          }),
          databaseKind: dbTech?.databaseKind ?? null,
          activeFrameworkIds,
        }
      })()
    : undefined

  const renderCategoryCard = (category: StackCategoryDefinition) => {
    if (!draft) return null
    const selection = draft.selections.find((item) => item.categoryId === category.id) ?? {
      categoryId: category.id,
      technologyId: null,
      recommendationStatus: 'manual' as const,
      rationale: category.description,
    }
    const technology = resolveTechnology(selection.technologyId, draft.customTechnologies)
    const requirementInfo = resolveCategoryRequirementStatus(category, draft)

    return (
      <TechnologyCard
        key={category.id}
        category={category}
        selection={selection}
        technology={technology}
        isModified={modifiedCategoryIds.has(category.id)}
        requirementStatus={requirementInfo.status}
        providerName={requirementInfo.providerName}
        allowClearOverride={
          category.id === 'frontend' && Boolean(isFrontendImpliedByFramework(draft))
        }
        companionNote={technology ? MOBILE_COMPANION_NOTES[technology.id] : undefined}
        conflictIssue={conflictMap.get(category.id)}
        isRetryingCategory={retryingCategoryId === category.id}
        disabled={isReference}
        onChooseTechnology={() => setActiveSelectorCategoryId(category.id)}
        onClearSelection={() => handleClearSelection(category.id)}
        onRetryCategory={() => {
          void handleRetryCategory(category.id)
        }}
      />
    )
  }

  return (
    <PreWorkspaceLayout
      projectLabel={project.name}
      mode={layoutMode}
      activeStage={activeStage}
      completedStages={completedStages}
      persistenceStatus={isReference ? 'idle' : persistenceStatus}
      referenceNavigation={isReference ? { onBack: () => onReferenceBack?.() } : undefined}
      onExit={
        isReference
          ? undefined
          : () => {
              recommendTokenRef.current += 1
              recommendAbortRef.current?.abort()
              generateTokenRef.current += 1
              generateAbortRef.current?.abort()
              goBackToLibrary()
            }
      }
      onSaveAndExit={
        isReference
          ? undefined
          : () => {
              void handleSaveAndExit()
            }
      }
      isSavingExit={isSavingExit}
      mainClassName={isCenteredPhase ? 'justify-center' : 'justify-start'}
    >
      {phase === 'preparing' && isGenerationStateVisible ? (
        <GenerationState operation="tech-stack" />
      ) : null}

      {phase === 'recommend-failed' ? (
        <RecommendationFailureCard
          onBack={goBackToDiscovery}
          onChooseManually={handleChooseManuallyFromFailure}
          onTryAgain={() => {
            void runInitialRecommendation()
          }}
        />
      ) : null}

      {phase === 'feature-gen-failed' ? (
        <FeatureGenerationFailureCard
          message={featureGenerationError}
          onBackToTechStack={() => setPhase('workspace')}
          onTryAgain={() => {
            void handleGenerateFeatures()
          }}
        />
      ) : null}

      {(phase === 'workspace' || isHoldingWorkspaceDuringGeneration) && draft ? (
        <div className="w-full max-w-[1060px] space-y-5">
          {/* Page title */}
          <div>
            <h1 className="text-[24px] font-medium tracking-[-0.025em] text-foreground sm:text-[28px]">
              Choose your tech stack
            </h1>
            <p className="mt-1.5 text-[14px] text-foreground-secondary sm:text-[15px]">
              {draft.baseline?.subtitle ?? `Choose technologies for each layer of ${project.name}.`}
            </p>
          </div>

          {/* Recovery & status banners */}
          {saveState === 'error' && !isOffline ? (
            <TechStackRecoveryBanner
              kind="save-failed"
              isActionPending={saveDraftMutation.isPending}
              onAction={() => {
                const retryTarget = persistQueueRef.current ?? draft
                void persistDraft(retryTarget)
              }}
            />
          ) : null}

          {isOffline || networkErrorVisible ? (
            <TechStackRecoveryBanner
              kind="network-interrupted"
              onAction={() => {
                if (typeof navigator === 'undefined' || navigator.onLine !== false) {
                  setIsOffline(false)
                  setNetworkErrorVisible(false)
                  if (persistQueueRef.current) {
                    void persistDraft(persistQueueRef.current)
                  }
                }
              }}
            />
          ) : null}

          {requirementsChanged ? (
            <TechStackRecoveryBanner
              kind="requirements-changed"
              isActionPending={isRefreshing}
              onAction={() => {
                void handleRefreshRecommendations()
              }}
            />
          ) : null}

          {usageErrorVisible ? (
            <TechStackRecoveryBanner kind="insufficient-usage" planTier={planTier} />
          ) : null}

          {/* Compact architecture selection control */}
          <ArchitectureSelector
            platform={effectivePlatform}
            value={effectiveArchitectureMode}
            disabled={isReference || isRefreshing}
            notice={architectureNotice}
            onDismissNotice={() => setArchitectureNotice(null)}
            onChange={handleSwitchArchitecture}
          />

          {/* Recommendation overview (omitted cleanly in manual-only mode) */}
          <RecommendationOverview
            draft={draft}
            modifiedCount={modifiedCount}
            onResetToRecommended={handleResetToRecommended}
            isResetDisabled={isReference}
          />

          {/* Core stack grid */}
          <section aria-label="Core stack" className="space-y-3">
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              {coreCategories.map(renderCategoryCard)}
            </div>
          </section>

          {/* First-class optional capabilities (BaaS, Auth, UI, Package Manager, Deployment) */}
          {optionalCategories.length > 0 ? (
            <section aria-label="Optional capabilities" className="space-y-3 pt-1">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-[13px] font-medium text-foreground-secondary">
                  Optional capabilities
                </h2>
                <span className="text-[12px] text-foreground-muted">
                  Leave unselected when unnecessary
                </span>
              </div>
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                {optionalCategories.map(renderCategoryCard)}
              </div>
            </section>
          ) : null}

          {/* Add technology action */}
          <div>
            <button
              type="button"
              disabled={isReference}
              onClick={() => setAddCategoryOpen(true)}
              className="inline-flex items-center gap-1.5 text-[13px] font-medium text-accent-text hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:no-underline"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              <span>Add technology</span>
            </button>
          </div>

          {/* Compatibility panel */}
          {draft.baseline?.mode !== 'manual-only' ||
          draft.selections.some((sel) => sel.technologyId !== null) ? (
            <CompatibilityPanel
              compatibility={draft.compatibility}
              disabled={isReference}
              onReviewChoices={() => setResolutionOpen(true)}
            />
          ) : null}

          {validationMessage ? (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-[10px] border border-red-500/35 bg-red-500/10 px-3.5 py-2.5 text-[13px] text-red-700 dark:text-red-300"
            >
              <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
              <span>{validationMessage}</span>
            </div>
          ) : null}

          {/* Bottom navigation */}
          <div className="flex items-center justify-between gap-3 border-t border-border pt-5">
            <Button
              type="button"
              variant="secondary"
              disabled={isReference}
              onClick={goBackToDiscovery}
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              <span>Back</span>
            </Button>

            <Button
              type="button"
              variant="primary"
              onClick={() => {
                void handleGenerateFeatures()
              }}
              disabled={isReference || completeTechStackMutation.isPending}
            >
              <span>Generate scope</span>
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Button>
          </div>

          <TechnologySelectionDialog
            open={activeSelectorCategory !== null}
            category={activeSelectorCategory}
            committedTechId={activeSelectorSelection?.technologyId ?? null}
            recommendedTechId={activeRecommendedId}
            customTechnologies={draft.customTechnologies}
            catalogContext={selectorCatalogContext}
            isFintrackProject={Boolean(isFintrackProject)}
            isSaving={saveDraftMutation.isPending}
            onOpenChange={(open) => {
              if (!open) setActiveSelectorCategoryId(null)
            }}
            onApply={handleApplySelection}
          />

          <AddCategoryDialog
            open={addCategoryOpen}
            existingCategories={draft.categories}
            onOpenChange={setAddCategoryOpen}
            onSelectCategory={handleAddCategory}
          />

          <CompatibilityResolutionDialog
            open={resolutionOpen}
            selections={draft.selections}
            customTechnologies={draft.customTechnologies}
            issues={draft.compatibility.issues}
            onOpenChange={setResolutionOpen}
            onApplyChanges={handleApplyResolutionChanges}
            onChooseCategory={(categoryId) => {
              if (draft.categories.some((c) => c.id === categoryId)) {
                setActiveSelectorCategoryId(categoryId)
              }
            }}
          />
        </div>
      ) : null}
    </PreWorkspaceLayout>
  )
}

export function TechStackPage({
  projectId,
  projectService = serverProjectService,
  techStackService = serverTechStackService,
  planTier = 'free',
  mode = 'planning',
  onReferenceBack,
  onExitNavigate,
  onCompletedGeneration,
}: TechStackPageProps) {
  const user = useSessionStore((state) => state.user)
  const ownerId = user?.id ?? 'user_demo'
  const projectQuery = useProjectQuery(ownerId, projectId, projectService)
  const referenceNavigation =
    mode === 'reference' ? { onBack: () => onReferenceBack?.() } : undefined

  if (projectQuery.isLoading) {
    return (
      <PreWorkspaceLayout
        projectLabel="Loading..."
        mode="tech-stack"
        activeStage="tech-stack"
        completedStages={['idea', 'discovery']}
        mainClassName="justify-center"
        referenceNavigation={referenceNavigation}
      >
        <div className="flex items-center gap-2 text-[14px] text-foreground-secondary">
          <Loader2 className="size-4 animate-spin text-accent" aria-hidden="true" />
          <span>Loading tech stack...</span>
        </div>
      </PreWorkspaceLayout>
    )
  }

  const project = projectQuery.data
  if (!project) {
    return (
      <PreWorkspaceLayout
        projectLabel="Project not found"
        mode="handoff"
        activeStage="tech-stack"
        completedStages={[]}
        hideStageIndicator
        mainClassName="justify-center"
      >
        <MissingDraftRecoveryCard projectId={projectId} />
      </PreWorkspaceLayout>
    )
  }

  if (project.lifecycle === 'archived') {
    return (
      <PreWorkspaceLayout
        projectLabel={project.name}
        mode="handoff"
        activeStage="tech-stack"
        completedStages={[]}
        hideStageIndicator
        mainClassName="justify-center"
      >
        <section className="flex w-full max-w-[480px] flex-col items-center rounded-[12px] border border-border bg-surface px-6 py-8 text-center dark:bg-[#1C1C1C]">
          <AlertCircle className="size-6 text-foreground-muted" aria-hidden="true" />
          <h1 className="mt-3 text-[20px] font-medium tracking-[-0.02em] text-foreground">
            Project is archived
          </h1>
          <p className="mt-1.5 text-[14px] text-foreground-secondary">
            Restore {project.name} from Archived projects before modifying its tech stack.
          </p>
          <div className="mt-6">
            <Link to="/app/archived" className={getButtonClassName({ variant: 'primary' })}>
              Go to Archived projects
            </Link>
          </div>
        </section>
      </PreWorkspaceLayout>
    )
  }

  if (!project.confirmedDiscovery) {
    return (
      <PreWorkspaceLayout
        projectLabel={project.name}
        mode="handoff"
        activeStage="tech-stack"
        completedStages={['idea']}
        mainClassName="justify-center"
      >
        <section className="flex w-full max-w-[480px] flex-col items-center rounded-[12px] border border-border bg-surface px-6 py-8 text-center dark:bg-[#1C1C1C]">
          <AlertCircle className="size-6 text-foreground-muted" aria-hidden="true" />
          <h1 className="mt-3 text-[20px] font-medium tracking-[-0.02em] text-foreground">
            Discovery confirmation required
          </h1>
          <p className="mt-1.5 text-[14px] text-foreground-secondary">
            Complete and review discovery questions for {project.name} before selecting a tech
            stack.
          </p>
          <div className="mt-6 flex items-center gap-2.5">
            <Link
              to="/projects/$projectId/discovery"
              params={{ projectId: project.id }}
              className={getButtonClassName({ variant: 'primary' })}
            >
              Return to Discovery
            </Link>
          </div>
        </section>
      </PreWorkspaceLayout>
    )
  }

  return (
    <TechStackWorkspaceSession
      key={project.id}
      project={project}
      confirmedDiscovery={project.confirmedDiscovery}
      ownerId={ownerId}
      projectService={projectService}
      techStackService={techStackService}
      planTier={planTier}
      mode={mode}
      onReferenceBack={onReferenceBack}
      onExitNavigate={onExitNavigate}
      onCompletedGeneration={onCompletedGeneration}
    />
  )
}
