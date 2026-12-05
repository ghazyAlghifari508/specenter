import { useNavigate } from '@tanstack/react-router'
import { Info } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { PreWorkspaceLayout } from '@/components/layout/pre-workspace/pre-workspace-layout'
import { IdeaComposer } from '@/features/landing/components/idea-composer'
import { HERO_SUGGESTIONS, HERO_TYPING_EXAMPLES } from '@/features/landing/data/landing-content'
import { clearPendingIdeaDraft, readPendingIdeaDraft } from '@/lib/pending-idea'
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
import { ProjectIdeaIllustration } from './components/project-idea-illustration'
import { cn } from '@/lib/cn'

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
  const [isAnalysisPending, setIsAnalysisPending] = useState(false)
  const [exitConfirmOpen, setExitConfirmOpen] = useState(false)
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null)

  const createDraftMutation = useCreateDraftProjectMutation(ownerId, projectService)

  const abortControllerRef = useRef<AbortController | null>(null)
  const requestTokenRef = useRef(0)
  const cancelTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const loadingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const analysisPendingRef = useRef(false)
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort()
      if (loadingTimerRef.current) {
        clearTimeout(loadingTimerRef.current)
      }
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
    if (
      trimmed.length === 0 ||
      analysisPendingRef.current ||
      phase === 'loading' ||
      phase === 'cancelling'
    ) {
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
    analysisPendingRef.current = true
    setIsAnalysisPending(true)
    setPhase('composer')
    loadingTimerRef.current = setTimeout(() => {
      loadingTimerRef.current = null
      if (!controller.signal.aborted && requestTokenRef.current === token) {
        setPhase('loading')
      }
    }, 400)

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
    } finally {
      if (loadingTimerRef.current) {
        clearTimeout(loadingTimerRef.current)
        loadingTimerRef.current = null
      }
      analysisPendingRef.current = false
      setIsAnalysisPending(false)
    }
  }

  const handleCancelAnalysis = () => {
    if (phase !== 'loading') {
      return
    }
    requestTokenRef.current += 1
    abortControllerRef.current?.abort()
    if (loadingTimerRef.current) {
      clearTimeout(loadingTimerRef.current)
      loadingTimerRef.current = null
    }
    analysisPendingRef.current = false
    setIsAnalysisPending(false)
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
  const handleSelectSuggestion = (suggestionId: string) => {
    const suggestion = HERO_SUGGESTIONS.find((item) => item.id === suggestionId)
    if (!suggestion) {
      return
    }
    setIdeaText(suggestion.prompt)
    textareaRef.current?.focus()
  }

  return (
    <PreWorkspaceLayout
      projectLabel="New project"
      mode="composer"
      activeStage="idea"
      completedStages={[]}
      onExit={handleExitClick}
      mainClassName="justify-center"
    >
      {phase === 'composer' ? (
        <section className="my-auto flex w-full max-w-[780px] flex-col items-center">
          {hasCarriedOverIdea ? (
            <div className="mb-4 inline-flex items-center gap-1.5 rounded-full border border-accent/30 bg-accent-subtle px-3 py-1 text-[12px] font-medium text-accent-foreground dark:bg-[#0D2C36] dark:text-[#67D8F7]">
              <Info className="size-3.5" aria-hidden="true" />
              <span>Idea carried over from landing page</span>
            </div>
          ) : null}

          <ProjectIdeaIllustration />

          <h1
            id="project-idea-heading"
            className="text-center text-[24px] font-medium tracking-[-0.025em] text-foreground sm:text-[28px]"
          >
            What are you building?
          </h1>
          <p className="mt-1.5 text-center text-[14px] text-foreground-secondary sm:text-[15px]">
            Describe your app, its users, and what it should do.
          </p>

          <div className="mt-6 w-full">
            <IdeaComposer
              value={ideaText}
              onValueChange={setIdeaText}
              onSubmit={() => {
                void handleSubmitIdea()
              }}
              submitDisabled={isAnalysisPending}
              textareaRef={textareaRef}
              typingExamples={HERO_TYPING_EXAMPLES}
              entrance
              testId="project-idea-composer"
              ariaLabel="Describe your project idea"
            />
          </div>

          {/* Landing-style prompt shortcuts */}
          <div
            role="group"
            aria-label="Example app ideas"
            className="mt-3 grid w-full max-w-[780px] grid-cols-1 gap-2.5 sm:grid-cols-2"
          >
            {HERO_SUGGESTIONS.map((suggestion) => {
              const Icon = suggestion.icon
              const isSelected = ideaText.trim() === suggestion.prompt
              return (
                <button
                  key={suggestion.id}
                  type="button"
                  onClick={() => handleSelectSuggestion(suggestion.id)}
                  aria-pressed={isSelected}
                  className={cn(
                    'flex h-full w-full cursor-pointer items-start gap-3 rounded-[12px] border bg-surface px-4 py-3.5 text-left transition-colors duration-150',
                    'hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-background',
                    isSelected
                      ? 'border-[var(--accent)]'
                      : 'border-border hover:border-border-strong',
                  )}
                >
                  <Icon
                    className="mt-[3px] size-[18px] shrink-0 text-foreground-secondary"
                    aria-hidden="true"
                  />
                  <span className="min-w-0">
                    <span className="block text-[14px] font-medium leading-5 text-foreground">
                      {suggestion.title}
                    </span>
                    <span className="mt-0.5 block text-[13px] leading-[1.4] text-foreground-secondary">
                      {suggestion.description}
                    </span>
                  </span>
                </button>
              )
            })}
          </div>
        </section>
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
