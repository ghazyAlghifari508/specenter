import { useNavigate } from '@tanstack/react-router'
import { Loader2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import {
  PreWorkspaceLayout,
  type PersistenceStatus,
} from '@/components/layout/pre-workspace/pre-workspace-layout'
import { Button } from '@/components/ui/button'
import { classifyIdea } from '@/features/discovery/content/discovery-fixtures'
import type { PlanId } from '@/features/pricing/pricing-content'
import {
  useCompleteDiscoveryMutation,
  useProjectQuery,
  useSaveDiscoveryDraftMutation,
} from '@/features/projects/hooks/use-projects'
import {
  buildConfirmedDiscoveryContext,
  findFirstUnansweredQuestionIndex,
  isAnswerProvided,
  reconcileDiscoveryAnswers,
  type DiscoveryAnswer,
  type DiscoveryDraft,
} from '@/schemas/discovery'
import type { ProjectRecord } from '@/schemas/project'
import { DiscoveryAnalysisError, type DiscoveryService } from '@/services/discovery'
import { mockDiscoveryService } from '@/services/mock/discovery'
import { mockProjectService } from '@/services/mock/projects'
import type { ProjectService } from '@/services/projects'
import { useMockSessionStore } from '@/stores/mock-session'
import { AnalysisState } from './components/analysis-state'
import {
  FollowUpQuestionLoadingCard,
  MissingDraftRecoveryCard,
  NetworkInterruptionBanner,
  ResumedDraftBanner,
} from './components/discovery-recovery-state'
import { QuestionRenderer } from './components/question-renderer'
import { ReviewSection } from './components/review-section'
import { UpdateIdeaDialog } from './components/update-idea-dialog'

export interface DiscoveryPageProps {
  projectId: string
  projectService?: ProjectService
  discoveryService?: DiscoveryService
  planTier?: PlanId
  resumedFromLibrary?: boolean
  onSaveAndExitNavigate?: () => void
  onCompletedDiscovery?: (project: ProjectRecord) => void
}

type DiscoverySubPhase =
  | 'active'
  | 'followup-loading'
  | 'edit-idea'
  | 'reanalyzing'
  | 'reanalyze-cancelling'
  | 'reanalyze-failed'
  | 'reanalyze-network'
  | 'reanalyze-insufficient-usage'

function buildFallbackDraftFromProject(project: ProjectRecord): DiscoveryDraft {
  const analysis = classifyIdea(project.description || project.name)
  return {
    ideaText: project.description || project.name,
    categoryKey: analysis.categoryKey,
    inferredName: project.name || analysis.inferredName,
    analysisSummary: analysis.analysisSummary,
    currentQuestionIndex: 0,
    viewMode: 'questions',
    questions: analysis.questions,
    answers: {},
    updatedAt: project.updatedAt,
  }
}

function hasSavedProgress(draft: DiscoveryDraft): boolean {
  if (draft.viewMode === 'review' || draft.currentQuestionIndex > 0) {
    return true
  }
  return draft.questions.some((question) => isAnswerProvided(question, draft.answers[question.id]))
}

interface DiscoverySessionProps {
  project: ProjectRecord
  ownerId: string
  projectService: ProjectService
  discoveryService: DiscoveryService
  planTier: PlanId
  resumedFromLibrary: boolean
  onSaveAndExitNavigate?: () => void
  onCompletedDiscovery?: (project: ProjectRecord) => void
}

function DiscoveryWorkspaceSession({
  project,
  ownerId,
  projectService,
  discoveryService,
  planTier,
  resumedFromLibrary,
  onSaveAndExitNavigate,
  onCompletedDiscovery,
}: DiscoverySessionProps) {
  const navigate = useNavigate()
  const saveDraftMutation = useSaveDiscoveryDraftMutation(ownerId, projectService)
  const completeDiscoveryMutation = useCompleteDiscoveryMutation(ownerId, projectService)

  const [draft, setDraft] = useState<DiscoveryDraft>(() =>
    project.discoveryDraft
      ? {
          ...project.discoveryDraft,
          currentQuestionIndex: Math.min(
            Math.max(0, project.discoveryDraft.currentQuestionIndex),
            Math.max(0, project.discoveryDraft.questions.length - 1),
          ),
        }
      : buildFallbackDraftFromProject(project),
  )

  const [projectName, setProjectName] = useState(project.name)
  const [subPhase, setSubPhase] = useState<DiscoverySubPhase>('active')
  const [direction, setDirection] = useState<'idle' | 'forward' | 'backward'>('idle')
  const [editingFromReviewIndex, setEditingFromReviewIndex] = useState<number | null>(null)
  const [reconciledChangedIds, setReconciledChangedIds] = useState<string[]>([])
  const [showResumedBanner, setShowResumedBanner] = useState(
    () =>
      resumedFromLibrary ||
      (project.discoveryDraft ? hasSavedProgress(project.discoveryDraft) : false),
  )

  const [isOffline, setIsOffline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine === false : false,
  )
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [isSavingExit, setIsSavingExit] = useState(false)

  const [ideaEditBuffer, setIdeaEditBuffer] = useState(draft.ideaText)
  const [pendingIdeaUpdate, setPendingIdeaUpdate] = useState<string | null>(null)

  const draftRef = useRef(draft)

  useEffect(() => {
    draftRef.current = draft
  }, [draft])

  const commitDraftState = (
    updater: DiscoveryDraft | ((prev: DiscoveryDraft) => DiscoveryDraft),
  ) => {
    setDraft((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater
      draftRef.current = next
      return next
    })
  }

  const abortControllerRef = useRef<AbortController | null>(null)
  const requestTokenRef = useRef(0)

  useEffect(() => {
    const handleOffline = () => {
      setIsOffline(true)
    }
    const handleOnline = () => {
      setIsOffline(false)
    }

    window.addEventListener('offline', handleOffline)
    window.addEventListener('online', handleOnline)

    return () => {
      window.removeEventListener('offline', handleOffline)
      window.removeEventListener('online', handleOnline)
      abortControllerRef.current?.abort()
    }
  }, [])

  const persistenceStatus: PersistenceStatus = isOffline ? 'offline' : saveState

  const persistDraft = async (nextDraft: DiscoveryDraft, nextName?: string): Promise<boolean> => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setIsOffline(true)
      setSaveState('error')
      return false
    }

    setSaveState('saving')
    try {
      await saveDraftMutation.mutateAsync({
        projectId: project.id,
        name: nextName ?? projectName,
        description: nextDraft.ideaText,
        discoveryDraft: nextDraft,
        planningStage: 'discovery',
      })
      setSaveState('saved')
      return true
    } catch {
      setSaveState('error')
      return false
    }
  }

  const updateAnswerInDraft = (questionId: string, nextAnswer: DiscoveryAnswer) => {
    commitDraftState((prev) => ({
      ...prev,
      answers: {
        ...prev.answers,
        [questionId]: nextAnswer,
      },
      updatedAt: new Date().toISOString(),
    }))
    if (saveState === 'error') {
      setSaveState('idle')
    }
  }

  const handleNextQuestion = async () => {
    const current = draftRef.current
    const total = current.questions.length

    if (editingFromReviewIndex !== null) {
      const nextDraft: DiscoveryDraft = {
        ...current,
        viewMode: 'review',
        updatedAt: new Date().toISOString(),
      }
      const saved = await persistDraft(nextDraft)
      if (!saved) {
        return
      }
      setDraft(nextDraft)
      setEditingFromReviewIndex(null)
      return
    }

    const isLast = current.currentQuestionIndex >= total - 1
    const nextIndex = isLast ? current.currentQuestionIndex : current.currentQuestionIndex + 1
    const nextViewMode = isLast ? 'review' : 'questions'

    const nextDraft: DiscoveryDraft = {
      ...current,
      currentQuestionIndex: nextIndex,
      viewMode: nextViewMode,
      updatedAt: new Date().toISOString(),
    }

    if (!isLast && discoveryService.prepareFollowUp) {
      abortControllerRef.current?.abort()
      const controller = new AbortController()
      abortControllerRef.current = controller
      const token = ++requestTokenRef.current

      setSubPhase('followup-loading')
      try {
        await discoveryService.prepareFollowUp({
          projectId: project.id,
          questionIndex: nextIndex,
          signal: controller.signal,
        })
        if (requestTokenRef.current !== token || controller.signal.aborted) {
          return
        }
      } catch {
        if (requestTokenRef.current !== token || controller.signal.aborted) {
          return
        }
        setSubPhase('active')
        return
      }
      setSubPhase('active')
    }

    const saved = await persistDraft(nextDraft)
    if (!saved) {
      return
    }

    setDirection('forward')
    setDraft(nextDraft)
  }

  const handleBackQuestion = () => {
    const current = draftRef.current

    if (editingFromReviewIndex !== null) {
      setEditingFromReviewIndex(null)
      setDraft((prev) => ({ ...prev, viewMode: 'review' }))
      return
    }

    if (current.currentQuestionIndex === 0) {
      setIdeaEditBuffer(current.ideaText)
      setSubPhase('edit-idea')
      return
    }

    setDirection('backward')
    const prevIndex = Math.max(0, current.currentQuestionIndex - 1)
    const nextDraft: DiscoveryDraft = {
      ...current,
      currentQuestionIndex: prevIndex,
      viewMode: 'questions',
      updatedAt: new Date().toISOString(),
    }
    setDraft(nextDraft)
    void persistDraft(nextDraft)
  }

  const handleNotSureYet = async () => {
    const current = draftRef.current
    const activeQuestion = current.questions[current.currentQuestionIndex]
    if (!activeQuestion) {
      return
    }

    const updatedAnswer: DiscoveryAnswer = {
      questionId: activeQuestion.id,
      selectedIds: [],
      otherSelected: false,
      otherText: '',
      customItems: [],
      freeText: '',
      uncertain: true,
      optionalDeclined: false,
    }

    const nextDraft: DiscoveryDraft = {
      ...current,
      answers: {
        ...current.answers,
        [activeQuestion.id]: updatedAnswer,
      },
      updatedAt: new Date().toISOString(),
    }
    draftRef.current = nextDraft
    setDraft(nextDraft)
    await handleNextQuestion()
  }

  const handleNothingElse = async () => {
    const current = draftRef.current
    const activeQuestion = current.questions[current.currentQuestionIndex]
    if (!activeQuestion) {
      return
    }

    const existing = current.answers[activeQuestion.id]
    const updatedAnswer: DiscoveryAnswer = {
      questionId: activeQuestion.id,
      selectedIds: existing?.selectedIds ?? [],
      otherSelected: existing?.otherSelected ?? false,
      otherText: existing?.otherText ?? '',
      customItems: existing?.customItems ?? [],
      freeText: existing?.freeText ?? '',
      uncertain: false,
      optionalDeclined: true,
    }

    const nextDraft: DiscoveryDraft = {
      ...current,
      answers: {
        ...current.answers,
        [activeQuestion.id]: updatedAnswer,
      },
      updatedAt: new Date().toISOString(),
    }
    draftRef.current = nextDraft
    setDraft(nextDraft)
    await handleNextQuestion()
  }

  const handleSaveReviewAnswer = async (questionId: string, nextAnswer: DiscoveryAnswer) => {
    const nextDraft: DiscoveryDraft = {
      ...draftRef.current,
      answers: {
        ...draftRef.current.answers,
        [questionId]: nextAnswer,
      },
      updatedAt: new Date().toISOString(),
    }
    setDraft(nextDraft)
    setReconciledChangedIds((prev) => prev.filter((id) => id !== questionId))
    await persistDraft(nextDraft)
  }

  const runIdeaReanalysis = async (newIdeaText: string) => {
    const trimmed = newIdeaText.trim()
    if (trimmed.length === 0) {
      return
    }

    const committedSnapshot = draftRef.current
    abortControllerRef.current?.abort()
    const controller = new AbortController()
    abortControllerRef.current = controller
    const token = ++requestTokenRef.current

    setSubPhase('reanalyzing')

    try {
      const analysis = await discoveryService.analyzeIdea({
        ideaText: trimmed,
        signal: controller.signal,
      })

      if (requestTokenRef.current !== token || controller.signal.aborted) {
        return
      }

      const reconciliation = reconcileDiscoveryAnswers({
        previousQuestions: committedSnapshot.questions,
        previousAnswers: committedSnapshot.answers,
        nextQuestions: analysis.questions,
      })

      const nextIndex = findFirstUnansweredQuestionIndex(analysis.questions, reconciliation.answers)
      const nextDraft: DiscoveryDraft = {
        ideaText: trimmed,
        categoryKey: analysis.categoryKey,
        inferredName: analysis.inferredName,
        analysisSummary: analysis.analysisSummary,
        currentQuestionIndex: nextIndex,
        viewMode: 'review',
        questions: analysis.questions,
        answers: reconciliation.answers,
        updatedAt: new Date().toISOString(),
      }

      setProjectName(analysis.inferredName)
      setDraft(nextDraft)
      setReconciledChangedIds(reconciliation.resetQuestionIds)
      setPendingIdeaUpdate(null)
      setSubPhase('active')
      await persistDraft(nextDraft, analysis.inferredName)
    } catch (error) {
      if (requestTokenRef.current !== token || controller.signal.aborted) {
        return
      }
      if (error instanceof DiscoveryAnalysisError) {
        if (error.code === 'cancelled') {
          return
        }
        if (error.code === 'insufficient-usage') {
          setSubPhase('reanalyze-insufficient-usage')
          return
        }
        if (error.code === 'network-interrupted') {
          setSubPhase('reanalyze-network')
          return
        }
      }
      setSubPhase('reanalyze-failed')
    }
  }

  const handleSaveAndExit = async () => {
    setIsSavingExit(true)
    const saved = await persistDraft(draftRef.current)
    setIsSavingExit(false)
    if (!saved) {
      return
    }

    if (onSaveAndExitNavigate) {
      onSaveAndExitNavigate()
      return
    }

    void navigate({ to: '/app' })
  }

  const handleConfirmDiscovery = async () => {
    const current = draftRef.current
    const confirmedDiscovery = buildConfirmedDiscoveryContext({
      projectId: project.id,
      projectName,
      draft: current,
    })

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setIsOffline(true)
      setSaveState('error')
      return
    }

    try {
      const completed = await completeDiscoveryMutation.mutateAsync({
        projectId: project.id,
        draft: current,
        confirmedDiscovery,
      })

      if (onCompletedDiscovery) {
        onCompletedDiscovery(completed)
        return
      }

      void navigate({
        to: '/projects/$projectId/tech-stack',
        params: { projectId: project.id },
      })
    } catch {
      setSaveState('error')
    }
  }

  const activeQuestion = draft.questions[draft.currentQuestionIndex] ?? draft.questions[0]!

  return (
    <PreWorkspaceLayout
      projectLabel={projectName}
      mode="discovery"
      activeStage="discovery"
      completedStages={['idea']}
      persistenceStatus={persistenceStatus}
      onSaveAndExit={() => {
        void handleSaveAndExit()
      }}
      isSavingExit={isSavingExit}
      mainClassName={
        subPhase === 'followup-loading' ||
        subPhase === 'reanalyzing' ||
        subPhase === 'reanalyze-cancelling' ||
        subPhase === 'reanalyze-failed' ||
        subPhase === 'reanalyze-network' ||
        subPhase === 'reanalyze-insufficient-usage'
          ? 'justify-center'
          : 'justify-start'
      }
    >
      {showResumedBanner && subPhase === 'active' ? (
        <div className="w-full max-w-[700px]">
          <ResumedDraftBanner onDismiss={() => setShowResumedBanner(false)} />
        </div>
      ) : null}

      {isOffline && subPhase === 'active' ? (
        <div className="w-full max-w-[700px]">
          <NetworkInterruptionBanner
            onRetry={() => {
              if (typeof navigator === 'undefined' || navigator.onLine !== false) {
                setIsOffline(false)
                void persistDraft(draftRef.current)
              }
            }}
          />
        </div>
      ) : null}

      {subPhase === 'followup-loading' ? <FollowUpQuestionLoadingCard /> : null}

      {subPhase === 'reanalyzing' ||
      subPhase === 'reanalyze-cancelling' ||
      subPhase === 'reanalyze-failed' ||
      subPhase === 'reanalyze-network' ||
      subPhase === 'reanalyze-insufficient-usage' ? (
        <AnalysisState
          status={
            subPhase === 'reanalyzing'
              ? 'loading'
              : subPhase === 'reanalyze-cancelling'
                ? 'cancelling'
                : subPhase === 'reanalyze-network'
                  ? 'network-interrupted'
                  : subPhase === 'reanalyze-insufficient-usage'
                    ? 'insufficient-usage'
                    : 'failed'
          }
          planTier={planTier}
          onCancel={() => {
            requestTokenRef.current += 1
            abortControllerRef.current?.abort()
            setPendingIdeaUpdate(null)
            setSubPhase('active')
          }}
          onRetry={() => {
            void runIdeaReanalysis(pendingIdeaUpdate ?? draft.ideaText)
          }}
          onEditIdea={() => {
            setIdeaEditBuffer(pendingIdeaUpdate ?? draft.ideaText)
            setSubPhase('edit-idea')
          }}
          onBackToProject={() => {
            setPendingIdeaUpdate(null)
            setSubPhase('active')
          }}
        />
      ) : null}

      {subPhase === 'edit-idea' ? (
        <section className="w-full max-w-[640px] rounded-[12px] border border-border bg-surface p-5 dark:bg-[#1C1C1C]">
          <h1 className="text-[20px] font-medium tracking-[-0.02em] text-foreground">
            Update project idea
          </h1>
          <p className="mt-1 text-[14px] text-foreground-secondary">
            Refine your description. Existing compatible answers will be preserved.
          </p>
          <textarea
            rows={5}
            aria-label="Updated project idea description"
            value={ideaEditBuffer}
            onChange={(event) => setIdeaEditBuffer(event.target.value)}
            className="mt-4 w-full rounded-[8px] border border-border bg-background p-3 text-[14px] leading-[1.6] text-foreground focus:border-accent focus:outline-none"
          />
          <div className="mt-4 flex items-center justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setSubPhase('active')}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={ideaEditBuffer.trim().length === 0}
              onClick={() => {
                const trimmed = ideaEditBuffer.trim()
                if (trimmed === draft.ideaText.trim()) {
                  setSubPhase('active')
                  return
                }
                setPendingIdeaUpdate(trimmed)
              }}
            >
              Update idea
            </Button>
          </div>
        </section>
      ) : null}

      {subPhase === 'active' && draft.viewMode === 'questions' ? (
        <QuestionRenderer
          question={activeQuestion}
          questionIndex={draft.currentQuestionIndex}
          totalQuestions={draft.questions.length}
          answer={draft.answers[activeQuestion.id]}
          direction={direction}
          editingFromReview={editingFromReviewIndex !== null}
          hasSaveError={saveState === 'error' && !isOffline}
          isAdvancing={saveDraftMutation.isPending}
          onChangeAnswer={(nextAnswer) => updateAnswerInDraft(activeQuestion.id, nextAnswer)}
          onBack={handleBackQuestion}
          onNext={() => {
            void handleNextQuestion()
          }}
          onNotSureYet={
            activeQuestion.allowNotSureYet
              ? () => {
                  void handleNotSureYet()
                }
              : undefined
          }
          onNothingElse={
            activeQuestion.allowNothingElse
              ? () => {
                  void handleNothingElse()
                }
              : undefined
          }
          onRetrySave={() => {
            void handleNextQuestion()
          }}
        />
      ) : null}

      {subPhase === 'active' && draft.viewMode === 'review' ? (
        <ReviewSection
          draft={draft}
          reconciledChangedIds={reconciledChangedIds}
          isCompleting={completeDiscoveryMutation.isPending}
          onSaveAnswer={(questionId, nextAnswer) => {
            void handleSaveReviewAnswer(questionId, nextAnswer)
          }}
          onRequestUpdateIdea={(nextIdeaText) => {
            setPendingIdeaUpdate(nextIdeaText)
          }}
          onOpenQuestionPicker={(questionIndex) => {
            setEditingFromReviewIndex(questionIndex)
            setDirection('backward')
            setDraft((prev) => ({
              ...prev,
              currentQuestionIndex: questionIndex,
              viewMode: 'questions',
            }))
          }}
          onBackToQuestions={() => {
            setDirection('backward')
            setDraft((prev) => ({
              ...prev,
              currentQuestionIndex: Math.max(0, prev.questions.length - 1),
              viewMode: 'questions',
            }))
          }}
          onConfirmDiscovery={() => {
            void handleConfirmDiscovery()
          }}
        />
      ) : null}

      <UpdateIdeaDialog
        open={pendingIdeaUpdate !== null}
        onOpenChange={(open) => {
          if (!open) {
            setPendingIdeaUpdate(null)
          }
        }}
        onConfirmUpdate={() => {
          if (pendingIdeaUpdate) {
            const candidate = pendingIdeaUpdate
            void runIdeaReanalysis(candidate)
          }
        }}
      />
    </PreWorkspaceLayout>
  )
}

export function DiscoveryPage({
  projectId,
  projectService = mockProjectService,
  discoveryService = mockDiscoveryService,
  planTier = 'free',
  resumedFromLibrary = false,
  onSaveAndExitNavigate,
  onCompletedDiscovery,
}: DiscoveryPageProps) {
  const user = useMockSessionStore((state) => state.user)
  const ownerId = user?.id ?? 'user_demo'
  const projectQuery = useProjectQuery(ownerId, projectId, projectService)

  if (projectQuery.isLoading) {
    return (
      <PreWorkspaceLayout
        projectLabel="Loading..."
        mode="discovery"
        activeStage="discovery"
        completedStages={['idea']}
        mainClassName="justify-center"
      >
        <div className="flex items-center gap-2 text-[14px] text-foreground-secondary">
          <Loader2 className="size-4 animate-spin text-accent" aria-hidden="true" />
          <span>Loading discovery draft...</span>
        </div>
      </PreWorkspaceLayout>
    )
  }

  if (!projectQuery.data) {
    return (
      <PreWorkspaceLayout
        projectLabel="Project not found"
        mode="handoff"
        activeStage="discovery"
        completedStages={[]}
        hideStageIndicator
        mainClassName="justify-center"
      >
        <MissingDraftRecoveryCard projectId={projectId} />
      </PreWorkspaceLayout>
    )
  }

  return (
    <DiscoveryWorkspaceSession
      key={projectQuery.data.id}
      project={projectQuery.data}
      ownerId={ownerId}
      projectService={projectService}
      discoveryService={discoveryService}
      planTier={planTier}
      resumedFromLibrary={resumedFromLibrary}
      onSaveAndExitNavigate={onSaveAndExitNavigate}
      onCompletedDiscovery={onCompletedDiscovery}
    />
  )
}
