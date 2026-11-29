import { useNavigate } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { PreWorkspaceLayout } from '@/components/layout/pre-workspace/pre-workspace-layout'
import { clearPendingIdeaDraft, readPendingIdeaDraft } from '@/features/landing/lib/idea-draft'
import type { PlanId } from '@/features/pricing/pricing-content'
import { useCreateDraftProjectMutation } from '@/features/projects/hooks/use-projects'
import type { DiscoveryDraft } from '@/schemas/discovery'
import type { ProjectRecord } from '@/schemas/project'
import { DiscoveryAnalysisError, type DiscoveryService } from '@/services/discovery'
import { mockDiscoveryService } from '@/services/mock/discovery'
import { mockProjectService } from '@/services/mock/projects'
import type { ProjectService } from '@/services/projects'
import { useMockSessionStore } from '@/stores/mock-session'
import { AnalysisState, type AnalysisViewState } from './components/analysis-state'
import { ExitConfirmationDialog } from './components/exit-confirmation-dialog'
import { IdeaComposer } from './components/idea-composer'

export interface IdeaComposerPageProps {
  projectService?: ProjectService
  discoveryService?: DiscoveryService
  planTier?: PlanId
  cancelSettleMs?: number
  onExitNavigate?: () => void
  onInitializedProject?: (project: ProjectRecord) => void
}

type ComposerPhase = 'composer' | AnalysisViewState

export function IdeaComposerPage({
  projectService = mockProjectService,
  discoveryService = mockDiscoveryService,
  planTier = 'free',
  cancelSettleMs = 120,
  onExitNavigate,
  onInitializedProject,
}: IdeaComposerPageProps) {
  const navigate = useNavigate()
  const user = useMockSessionStore((state) => state.user)
  const ownerId = user?.id ?? 'user_demo'

  const [initialPending] = useState(() => readPendingIdeaDraft())
  const [ideaText, setIdeaText] = useState(() => initialPending?.idea ?? '')
  const [hasCarriedOverIdea, setHasCarriedOverIdea] = useState(() => Boolean(initialPending?.idea))
  const [phase, setPhase] = useState<ComposerPhase>('composer')
  const [exitConfirmOpen, setExitConfirmOpen] = useState(false)
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null)

  const createDraftMutation = useCreateDraftProjectMutation(ownerId, projectService)

  const abortControllerRef = useRef<AbortController | null>(null)
  const requestTokenRef = useRef(0)
  const cancelTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort()
      if (cancelTimerRef.current) {
        clearTimeout(cancelTimerRef.current)
      }
    }
  }, [])

  const navigateBackToLibrary = () => {
    if (onExitNavigate) {
      onExitNavigate()
      return
    }
    void navigate({ to: '/app' })
  }

  const handleExitClick = () => {
    if (ideaText.trim().length > 0 && phase === 'composer') {
      setExitConfirmOpen(true)
      return
    }
    if (phase === 'loading' || phase === 'cancelling') {
      setExitConfirmOpen(true)
      return
    }
    navigateBackToLibrary()
  }

  const handleSubmitIdea = async () => {
    const trimmed = ideaText.trim()
    if (trimmed.length === 0 || phase === 'loading' || phase === 'cancelling') {
      return
    }

    abortControllerRef.current?.abort()
    if (cancelTimerRef.current) {
      clearTimeout(cancelTimerRef.current)
      cancelTimerRef.current = null
    }

    const controller = new AbortController()
    abortControllerRef.current = controller
    const token = ++requestTokenRef.current

    setPhase('loading')

    try {
      const analysis = await discoveryService.analyzeIdea({
        ideaText: trimmed,
        signal: controller.signal,
      })

      if (requestTokenRef.current !== token || controller.signal.aborted) {
        return
      }

      const nowIso = new Date().toISOString()
      const discoveryDraft: DiscoveryDraft = {
        ideaText: trimmed,
        categoryKey: analysis.categoryKey,
        inferredName: analysis.inferredName,
        analysisSummary: analysis.analysisSummary,
        currentQuestionIndex: 0,
        viewMode: 'questions',
        questions: analysis.questions,
        answers: {},
        updatedAt: nowIso,
      }

      const created = await createDraftMutation.mutateAsync({
        projectId: activeProjectId ?? undefined,
        name: analysis.inferredName,
        description: trimmed,
        discoveryDraft,
      })

      if (requestTokenRef.current !== token) {
        return
      }

      setActiveProjectId(created.id)
      clearPendingIdeaDraft()
      setHasCarriedOverIdea(false)

      if (onInitializedProject) {
        onInitializedProject(created)
        return
      }

      void navigate({
        to: '/projects/$projectId/discovery',
        params: { projectId: created.id },
      })
    } catch (error) {
      if (requestTokenRef.current !== token || controller.signal.aborted) {
        return
      }

      if (error instanceof DiscoveryAnalysisError) {
        if (error.code === 'cancelled') {
          return
        }
        setPhase(error.code)
        return
      }

      setPhase('failed')
    }
  }

  const handleCancelAnalysis = () => {
    if (phase !== 'loading') {
      return
    }
    requestTokenRef.current += 1
    abortControllerRef.current?.abort()
    setPhase('cancelling')

    if (cancelSettleMs <= 0) {
      setPhase('composer')
      return
    }

    cancelTimerRef.current = setTimeout(() => {
      cancelTimerRef.current = null
      setPhase('composer')
    }, cancelSettleMs)
  }

  return (
    <PreWorkspaceLayout
      projectLabel="New project"
      mode="composer"
      activeStage="idea"
      completedStages={[]}
      onExit={handleExitClick}
      mainClassName={phase === 'composer' ? 'justify-start' : 'justify-center'}
    >
      {phase === 'composer' ? (
        <IdeaComposer
          value={ideaText}
          onChange={setIdeaText}
          onSubmit={() => {
            void handleSubmitIdea()
          }}
          hasCarriedOverIdea={hasCarriedOverIdea}
        />
      ) : (
        <AnalysisState
          status={phase}
          planTier={planTier}
          onCancel={handleCancelAnalysis}
          onRetry={() => {
            void handleSubmitIdea()
          }}
          onEditIdea={() => {
            requestTokenRef.current += 1
            abortControllerRef.current?.abort()
            setPhase('composer')
          }}
          onBackToProject={() => {
            requestTokenRef.current += 1
            abortControllerRef.current?.abort()
            setPhase('composer')
          }}
        />
      )}

      <ExitConfirmationDialog
        open={exitConfirmOpen}
        onOpenChange={setExitConfirmOpen}
        onLeaveWithoutSaving={() => {
          requestTokenRef.current += 1
          abortControllerRef.current?.abort()
          setExitConfirmOpen(false)
          navigateBackToLibrary()
        }}
      />
    </PreWorkspaceLayout>
  )
}
