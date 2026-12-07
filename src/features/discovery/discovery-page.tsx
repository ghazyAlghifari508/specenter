import { useNavigate } from '@tanstack/react-router'
import { Loader2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { GENERATION_STATE_VISIBILITY_DELAY_MS, GenerationState } from '@/components/brand'
import {
  PreWorkspaceLayout,
  type PersistenceStatus,
} from '@/components/layout/pre-workspace/pre-workspace-layout'
import { Button } from '@/components/ui/button'
import { IdeaComposer } from '@/features/landing/components/idea-composer'
import {
  buildAdaptiveFollowUpQuestionFixtures,
  buildAdaptiveQuestionFixtures,
  buildContextualDefaultQuestions,
  buildDiscoveryRecommendation,
  classifyIdea,
} from '@/features/discovery/content/discovery-fixtures'
import { normalizeDiscoveryDraft } from '@/features/discovery/domain/discovery-draft'
import type { PlanId } from '@/features/pricing/pricing-content'
import {
  useCompleteDiscoveryMutation,
  useProjectQuery,
  useSaveDiscoveryDraftMutation,
} from '@/features/projects/hooks/use-projects'
import {
  buildConfirmedDiscoveryContext,
  canAdvanceQuestion,
  DEFAULT_DISCOVERY_QUESTIONS,
  DiscoveryAnswerSchema,
  createEmptyAnswer,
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
  /** Planning keeps the editable workflow; reference reuses the same UI read-only. */
  mode?: 'planning' | 'reference'
  onReferenceBack?: () => void
  onSaveAndExitNavigate?: () => void
  onCompletedDiscovery?: (project: ProjectRecord) => void
}

type DiscoverySubPhase =
  | 'active'
  | 'followup-loading'
  | 'edit-idea'
  | 'reanalyzing'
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
    currentSection: 'basics',
    viewMode: 'questions',
    questions: analysis.questions,
    answers: {},
    updatedAt: project.updatedAt,
  }
}

function hasSavedProgress(draft: DiscoveryDraft): boolean {
  if (
    draft.viewMode === 'review' ||
    draft.currentQuestionIndex > 0 ||
    draft.currentSection === 'details'
  ) {
    return true
  }
  return [...DEFAULT_DISCOVERY_QUESTIONS, ...draft.questions].some((question) =>
    isAnswerProvided(question, draft.answers[question.id]),
  )
}

function initializeDiscoveryDraft(project: ProjectRecord): DiscoveryDraft {
  const savedDraft = project.discoveryDraft
    ? normalizeDiscoveryDraft(project.discoveryDraft)
    : buildFallbackDraftFromProject(project)
  const currentSection =
    savedDraft.currentSection === 'details' && savedDraft.questions.length > 0
      ? 'details'
      : 'basics'
  const activeQuestions =
    currentSection === 'basics' ? DEFAULT_DISCOVERY_QUESTIONS : savedDraft.questions

  return {
    ...savedDraft,
    currentSection,
    currentQuestionIndex: Math.min(
      Math.max(0, savedDraft.currentQuestionIndex),
      Math.max(0, activeQuestions.length - 1),
    ),
  }
}

/** Reference mode always starts from the persisted confirmed answers used by the PRD. */
function initializeReferenceDiscoveryDraft(project: ProjectRecord): DiscoveryDraft {
  const base = initializeDiscoveryDraft(project)
  const confirmed = project.confirmedDiscovery
  if (!confirmed) {
    return { ...base, currentSection: 'details', viewMode: 'review' }
  }
  const confirmedAnswers = Object.fromEntries(
    confirmed.items.map((item) => [item.questionId, item.rawAnswer]),
  )
  return {
    ...base,
    ideaText: confirmed.ideaText || base.ideaText,
    inferredName: confirmed.projectName || base.inferredName,
    analysisSummary: confirmed.analysisSummary || base.analysisSummary,
    answers: { ...base.answers, ...confirmedAnswers },
    currentSection: 'details',
    viewMode: 'review',
  }
}

interface DiscoverySessionProps {
  project: ProjectRecord
  ownerId: string
  projectService: ProjectService
  discoveryService: DiscoveryService
  planTier: PlanId
  resumedFromLibrary: boolean
  mode?: 'planning' | 'reference'
  onReferenceBack?: () => void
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
  mode = 'planning',
  onReferenceBack,
  onSaveAndExitNavigate,
  onCompletedDiscovery,
}: DiscoverySessionProps) {
  const navigate = useNavigate()
  const isReference = mode === 'reference'
  const saveDraftMutation = useSaveDiscoveryDraftMutation(ownerId, projectService)
  const completeDiscoveryMutation = useCompleteDiscoveryMutation(ownerId, projectService)

  const [draft, setDraft] = useState<DiscoveryDraft>(() =>
    isReference ? initializeReferenceDiscoveryDraft(project) : initializeDiscoveryDraft(project),
  )

  const [projectName, setProjectName] = useState(project.name)
  const [subPhase, setSubPhase] = useState<DiscoverySubPhase>('active')
  const [direction, setDirection] = useState<'idle' | 'forward' | 'backward'>('idle')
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
  const [isPreparingQuestion, setIsPreparingQuestion] = useState(false)
  const [isRecommending, setIsRecommending] = useState(false)
  const [recommendationError, setRecommendationError] = useState<string | null>(null)

  const [ideaEditBuffer, setIdeaEditBuffer] = useState(draft.ideaText)
  const [pendingIdeaUpdate, setPendingIdeaUpdate] = useState<string | null>(null)

  const draftRef = useRef(draft)
  const recommendationRequestRef = useRef(0)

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
  const adaptiveFollowUpControllerRef = useRef<AbortController | null>(null)
  const adaptiveFollowUpPromiseRef = useRef<Promise<void> | null>(null)
  const adaptiveFollowUpTokenRef = useRef(0)
  const requestTokenRef = useRef(0)
  const questionActionInFlightRef = useRef(false)
  const delayedSubPhaseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const scheduleDelayedSubPhase = (nextPhase: DiscoverySubPhase, signal?: AbortSignal) => {
    if (delayedSubPhaseTimerRef.current) {
      clearTimeout(delayedSubPhaseTimerRef.current)
    }
    delayedSubPhaseTimerRef.current = setTimeout(() => {
      delayedSubPhaseTimerRef.current = null
      if (!signal?.aborted) {
        setSubPhase(nextPhase)
      }
    }, GENERATION_STATE_VISIBILITY_DELAY_MS)
  }

  const clearDelayedSubPhase = () => {
    if (delayedSubPhaseTimerRef.current) {
      clearTimeout(delayedSubPhaseTimerRef.current)
      delayedSubPhaseTimerRef.current = null
    }
  }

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
      clearDelayedSubPhase()
      abortControllerRef.current?.abort()
      adaptiveFollowUpControllerRef.current?.abort()
    }
  }, [])

  const persistenceStatus: PersistenceStatus = isOffline ? 'offline' : saveState

  const persistDraft = async (nextDraft: DiscoveryDraft, nextName?: string): Promise<boolean> => {
    if (isReference) {
      return true
    }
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

  const requestAdaptiveFollowUps = async (
    snapshot: DiscoveryDraft,
    signal: AbortSignal,
  ): Promise<DiscoveryDraft['questions']> => {
    try {
      const followUps = discoveryService.generateAdaptiveFollowUpQuestions
        ? await discoveryService.generateAdaptiveFollowUpQuestions({
            projectId: project.id,
            ideaText: snapshot.ideaText,
            questions: snapshot.questions,
            answers: snapshot.answers,
            signal,
          })
        : buildAdaptiveFollowUpQuestionFixtures({
            questions: snapshot.questions,
            answers: snapshot.answers,
          })

      return signal.aborted ? [] : followUps
    } catch {
      return signal.aborted
        ? []
        : buildAdaptiveFollowUpQuestionFixtures({
            questions: snapshot.questions,
            answers: snapshot.answers,
          })
    }
  }

  const prepareAdaptiveFollowUpsInBackground = (
    snapshot: DiscoveryDraft,
    sourceQuestionId: string,
  ) => {
    adaptiveFollowUpControllerRef.current?.abort()
    const controller = new AbortController()
    adaptiveFollowUpControllerRef.current = controller
    const token = ++adaptiveFollowUpTokenRef.current

    const preparation = requestAdaptiveFollowUps(snapshot, controller.signal).then(
      async (followUps) => {
        if (controller.signal.aborted || adaptiveFollowUpTokenRef.current !== token) {
          return
        }

        const latest = draftRef.current
        if (
          latest.ideaText !== snapshot.ideaText ||
          JSON.stringify(latest.answers[sourceQuestionId]) !==
            JSON.stringify(snapshot.answers[sourceQuestionId])
        ) {
          return
        }

        const existingIds = new Set(latest.questions.map((question) => question.id))
        const newFollowUps = followUps.filter((question) => !existingIds.has(question.id))
        if (newFollowUps.length === 0) {
          return
        }

        const reviewing = latest.viewMode === 'review'
        const activeDetailsQuestion = latest.currentSection === 'details' && !reviewing
        const insertionIndex = activeDetailsQuestion
          ? Math.min(latest.currentQuestionIndex + 1, latest.questions.length)
          : latest.questions.length
        const nextDraft: DiscoveryDraft = {
          ...latest,
          questions: [
            ...latest.questions.slice(0, insertionIndex),
            ...newFollowUps,
            ...latest.questions.slice(insertionIndex),
          ],
          currentSection: reviewing ? 'details' : latest.currentSection,
          currentQuestionIndex: reviewing ? insertionIndex : latest.currentQuestionIndex,
          viewMode: reviewing ? 'questions' : latest.viewMode,
          updatedAt: new Date().toISOString(),
        }

        draftRef.current = nextDraft
        setDraft(nextDraft)
        await persistDraft(nextDraft)
      },
    )
    adaptiveFollowUpPromiseRef.current = preparation
    void preparation.finally(() => {
      if (adaptiveFollowUpPromiseRef.current === preparation) {
        adaptiveFollowUpPromiseRef.current = null
      }
    })
  }

  const updateAnswerInDraft = (questionId: string, nextAnswer: DiscoveryAnswer) => {
    const current = draftRef.current
    const answersAfterEdit = {
      ...current.answers,
      [questionId]: {
        ...nextAnswer,
        provenance: 'manual' as const,
        recommendationConfirmed: undefined,
      },
    }
    const previousDefaultQuestions = buildContextualDefaultQuestions({
      ideaText: current.ideaText,
      answers: current.answers,
    })
    const nextDefaultQuestions = buildContextualDefaultQuestions({
      ideaText: current.ideaText,
      answers: answersAfterEdit,
    })
    const reconciliation = reconcileDiscoveryAnswers({
      previousQuestions: previousDefaultQuestions,
      previousAnswers: answersAfterEdit,
      nextQuestions: nextDefaultQuestions,
    })
    const affectedQuestionIds = reconciliation.resetQuestionIds.filter(
      (id) =>
        id !== questionId &&
        isAnswerProvided(
          previousDefaultQuestions.find((question) => question.id === id)!,
          current.answers[id],
        ),
    )
    const nextDraft: DiscoveryDraft = {
      ...current,
      answers: { ...answersAfterEdit, ...reconciliation.answers },
      updatedAt: new Date().toISOString(),
    }
    commitDraftState(nextDraft)
    if (affectedQuestionIds.length > 0) {
      setReconciledChangedIds((previous) => [...new Set([...previous, ...affectedQuestionIds])])
    }
    setRecommendationError(null)
    if (saveState === 'error') {
      setSaveState('idle')
    }
  }

  const handleRecommendAnswer = async () => {
    if (isReference) {
      return
    }
    if (isRecommending) {
      return
    }

    const snapshot = draftRef.current
    const activeQuestions =
      snapshot.currentSection === 'basics'
        ? buildContextualDefaultQuestions({
            ideaText: snapshot.ideaText,
            answers: snapshot.answers,
          })
        : snapshot.questions
    const question = activeQuestions[snapshot.currentQuestionIndex]
    if (!question) {
      return
    }

    const token = ++recommendationRequestRef.current
    setIsRecommending(true)
    setRecommendationError(null)

    try {
      const result = discoveryService.recommendAnswer
        ? await discoveryService.recommendAnswer({
            projectId: project.id,
            ideaText: snapshot.ideaText,
            question,
            questions: [
              ...buildContextualDefaultQuestions({
                ideaText: snapshot.ideaText,
                answers: snapshot.answers,
              }),
              ...snapshot.questions,
            ],
            answers: snapshot.answers,
          })
        : buildDiscoveryRecommendation({
            ideaText: snapshot.ideaText,
            question,
            questions: [
              ...buildContextualDefaultQuestions({
                ideaText: snapshot.ideaText,
                answers: snapshot.answers,
              }),
              ...snapshot.questions,
            ],
            answers: snapshot.answers,
          })

      if (recommendationRequestRef.current !== token) {
        return
      }

      const parsed = DiscoveryAnswerSchema.safeParse({
        ...result,
        questionId: question.id,
        provenance: 'recommended',
        recommendationConfirmed: false,
        uncertain: false,
      })
      const allowedIds = new Set(question.options.map((option) => option.id))
      if (
        result.questionId !== question.id ||
        !parsed.success ||
        parsed.data.selectedIds.some((id) => !allowedIds.has(id)) ||
        (question.type === 'single-choice' && parsed.data.selectedIds.length > 1) ||
        !isAnswerProvided(question, parsed.data) ||
        !canAdvanceQuestion(question, parsed.data)
      ) {
        throw new Error('The recommendation did not match this question.')
      }

      const current = draftRef.current
      const currentQuestion =
        current.currentSection === 'basics'
          ? buildContextualDefaultQuestions({
              ideaText: current.ideaText,
              answers: current.answers,
            })[current.currentQuestionIndex]
          : current.questions[current.currentQuestionIndex]
      if (
        currentQuestion?.id !== question.id ||
        current.ideaText !== snapshot.ideaText ||
        JSON.stringify(current.answers) !== JSON.stringify(snapshot.answers)
      ) {
        return
      }

      commitDraftState((previous) => ({
        ...previous,
        answers: { ...previous.answers, [question.id]: parsed.data },
        updatedAt: new Date().toISOString(),
      }))
    } catch {
      if (recommendationRequestRef.current === token) {
        setRecommendationError('Could not prepare a recommendation. Your answer is unchanged.')
      }
    } finally {
      if (recommendationRequestRef.current === token) {
        setIsRecommending(false)
      }
    }
  }

  const handleNextQuestion = async () => {
    if (isReference) {
      return
    }
    if (questionActionInFlightRef.current || isSavingExit) {
      return
    }

    recommendationRequestRef.current += 1
    setIsRecommending(false)
    setRecommendationError(null)
    questionActionInFlightRef.current = true
    let current = draftRef.current
    const activeQuestions =
      current.currentSection === 'basics'
        ? buildContextualDefaultQuestions({ ideaText: current.ideaText, answers: current.answers })
        : current.questions
    const total = activeQuestions.length
    const isLast = current.currentQuestionIndex >= total - 1
    const activeQuestion = activeQuestions[current.currentQuestionIndex]
    const activeAnswer = activeQuestion ? current.answers[activeQuestion.id] : undefined

    if (
      activeQuestion &&
      activeAnswer?.provenance === 'recommended' &&
      !activeAnswer.recommendationConfirmed
    ) {
      current = {
        ...current,
        answers: {
          ...current.answers,
          [activeQuestion.id]: { ...activeAnswer, recommendationConfirmed: true },
        },
      }
    }

    try {
      if (current.currentSection === 'basics' && isLast) {
        abortControllerRef.current?.abort()
        const controller = new AbortController()
        abortControllerRef.current = controller
        const token = ++requestTokenRef.current
        setIsPreparingQuestion(true)
        scheduleDelayedSubPhase('followup-loading', controller.signal)

        const baselineAnswers = Object.fromEntries(
          DEFAULT_DISCOVERY_QUESTIONS.map((question) => [
            question.id,
            current.answers[question.id] ?? createEmptyAnswer(question.id),
          ]),
        )

        let adaptiveQuestions: DiscoveryDraft['questions']
        try {
          adaptiveQuestions = discoveryService.generateAdaptiveQuestions
            ? await discoveryService.generateAdaptiveQuestions({
                projectId: project.id,
                ideaText: current.ideaText,
                categoryKey: current.categoryKey,
                projectName,
                baselineAnswers,
                signal: controller.signal,
              })
            : buildAdaptiveQuestionFixtures({
                ideaText: current.ideaText,
                answers: baselineAnswers,
              })
        } catch {
          if (requestTokenRef.current !== token || controller.signal.aborted) {
            return
          }
          adaptiveQuestions = buildAdaptiveQuestionFixtures({
            ideaText: current.ideaText,
            answers: baselineAnswers,
          })
        }

        if (requestTokenRef.current !== token || controller.signal.aborted) {
          return
        }

        const nextQuestions =
          adaptiveQuestions.length > 0
            ? adaptiveQuestions
            : buildAdaptiveQuestionFixtures({
                ideaText: current.ideaText,
                answers: baselineAnswers,
              })
        const reconciliation = reconcileDiscoveryAnswers({
          previousQuestions: current.questions,
          previousAnswers: current.answers,
          nextQuestions,
        })
        const nextDraft: DiscoveryDraft = {
          ...current,
          currentSection: 'details',
          currentQuestionIndex: findFirstUnansweredQuestionIndex(
            nextQuestions,
            reconciliation.answers,
          ),
          viewMode: 'questions',
          questions: nextQuestions,
          answers: { ...current.answers, ...reconciliation.answers },
          updatedAt: new Date().toISOString(),
        }

        const saved = await persistDraft(nextDraft)
        if (!saved || requestTokenRef.current !== token || controller.signal.aborted) {
          return
        }

        setDirection('forward')
        draftRef.current = nextDraft
        setDraft(nextDraft)
        return
      }

      if (current.currentSection === 'details' && isLast) {
        adaptiveFollowUpControllerRef.current?.abort()
        adaptiveFollowUpPromiseRef.current = null
        adaptiveFollowUpTokenRef.current += 1
        abortControllerRef.current?.abort()
        const controller = new AbortController()
        abortControllerRef.current = controller
        const token = ++requestTokenRef.current
        setIsPreparingQuestion(true)
        scheduleDelayedSubPhase('followup-loading', controller.signal)

        const followUps = await requestAdaptiveFollowUps(current, controller.signal)
        if (requestTokenRef.current !== token || controller.signal.aborted) {
          return
        }

        const existingIds = new Set(current.questions.map((question) => question.id))
        const newFollowUps = followUps.filter((question) => !existingIds.has(question.id))
        const nextQuestions = [...current.questions, ...newFollowUps]
        const nextDraft: DiscoveryDraft = {
          ...current,
          currentQuestionIndex:
            newFollowUps.length > 0 ? current.questions.length : current.currentQuestionIndex,
          viewMode: newFollowUps.length > 0 ? 'questions' : 'review',
          questions: nextQuestions,
          updatedAt: new Date().toISOString(),
        }

        const saved = await persistDraft(nextDraft)
        if (!saved || requestTokenRef.current !== token || controller.signal.aborted) {
          return
        }

        setDirection('forward')
        draftRef.current = nextDraft
        setDraft(nextDraft)
        return
      }

      if (current.currentSection === 'details' && !isLast) {
        const nextDraft: DiscoveryDraft = {
          ...current,
          currentQuestionIndex: current.currentQuestionIndex + 1,
          viewMode: 'questions',
          updatedAt: new Date().toISOString(),
        }
        const saved = await persistDraft(nextDraft)
        if (!saved) {
          return
        }

        setDirection('forward')
        draftRef.current = nextDraft
        setDraft(nextDraft)

        const sourceQuestionId = activeQuestions[current.currentQuestionIndex]?.id
        if (sourceQuestionId) {
          prepareAdaptiveFollowUpsInBackground(current, sourceQuestionId)
        }
        return
      }

      const nextIndex = isLast ? current.currentQuestionIndex : current.currentQuestionIndex + 1
      const nextDraft: DiscoveryDraft = {
        ...current,
        currentQuestionIndex: nextIndex,
        viewMode: isLast ? 'review' : 'questions',
        updatedAt: new Date().toISOString(),
      }

      const saved = await persistDraft(nextDraft)
      if (!saved) {
        return
      }

      setDirection('forward')
      draftRef.current = nextDraft
      setDraft(nextDraft)
    } finally {
      questionActionInFlightRef.current = false
      clearDelayedSubPhase()
      setIsPreparingQuestion(false)
      setSubPhase((currentPhase) => (currentPhase === 'followup-loading' ? 'active' : currentPhase))
    }
  }

  const handleBackQuestion = () => {
    if (isReference) {
      return
    }
    recommendationRequestRef.current += 1
    setIsRecommending(false)
    setRecommendationError(null)
    const current = draftRef.current
    if (current.currentQuestionIndex === 0) {
      if (current.currentSection === 'details') {
        const nextDraft: DiscoveryDraft = {
          ...current,
          currentSection: 'basics',
          currentQuestionIndex: DEFAULT_DISCOVERY_QUESTIONS.length - 1,
          viewMode: 'questions',
          updatedAt: new Date().toISOString(),
        }
        setDirection('backward')
        draftRef.current = nextDraft
        setDraft(nextDraft)
        void persistDraft(nextDraft)
        return
      }
      setIdeaEditBuffer(current.ideaText)
      setSubPhase('edit-idea')
      return
    }

    setDirection('backward')
    const prevIndex = Math.max(0, current.currentQuestionIndex - 1)
    const nextDraft: DiscoveryDraft = {
      ...current,
      currentSection: current.currentSection ?? 'basics',
      currentQuestionIndex: prevIndex,
      viewMode: 'questions',
      updatedAt: new Date().toISOString(),
    }
    draftRef.current = nextDraft
    setDraft(nextDraft)
    void persistDraft(nextDraft)
  }

  const handleSaveReviewAnswer = async (questionId: string, nextAnswer: DiscoveryAnswer) => {
    if (isReference) {
      return
    }
    const current = draftRef.current
    const answersAfterEdit = {
      ...current.answers,
      [questionId]: {
        ...nextAnswer,
        provenance: 'manual' as const,
        recommendationConfirmed: undefined,
      },
    }
    const previousDefaultQuestions = buildContextualDefaultQuestions({
      ideaText: current.ideaText,
      answers: current.answers,
    })
    const nextDefaultQuestions = buildContextualDefaultQuestions({
      ideaText: current.ideaText,
      answers: answersAfterEdit,
    })
    const baselineReconciliation = reconcileDiscoveryAnswers({
      previousQuestions: previousDefaultQuestions,
      previousAnswers: answersAfterEdit,
      nextQuestions: nextDefaultQuestions,
    })
    const baselineAnswers = { ...answersAfterEdit, ...baselineReconciliation.answers }
    const adaptiveBaseQuestions = buildAdaptiveQuestionFixtures({
      ideaText: current.ideaText,
      answers: baselineAnswers,
    })
    const adaptiveFollowUps = buildAdaptiveFollowUpQuestionFixtures({
      questions: adaptiveBaseQuestions,
      answers: baselineAnswers,
    })
    const nextAdaptiveQuestions = [...adaptiveBaseQuestions, ...adaptiveFollowUps]
    const adaptiveReconciliation = reconcileDiscoveryAnswers({
      previousQuestions: current.questions,
      previousAnswers: baselineAnswers,
      nextQuestions: nextAdaptiveQuestions,
    })
    const nextAnswers = { ...baselineAnswers, ...adaptiveReconciliation.answers }
    const previousDefaultById = new Map(
      previousDefaultQuestions.map((question) => [question.id, question]),
    )
    const previousAdaptiveById = new Map(
      current.questions.map((question) => [question.id, question]),
    )
    const affectedQuestionIds = [
      ...baselineReconciliation.resetQuestionIds.filter(
        (id) =>
          id !== questionId && isAnswerProvided(previousDefaultById.get(id)!, current.answers[id]),
      ),
      ...adaptiveReconciliation.resetQuestionIds.filter(
        (id) =>
          id !== questionId &&
          previousAdaptiveById.has(id) &&
          isAnswerProvided(previousAdaptiveById.get(id)!, current.answers[id]),
      ),
    ]
    const nextDraft: DiscoveryDraft = {
      ...current,
      questions: nextAdaptiveQuestions,
      answers: nextAnswers,
      updatedAt: new Date().toISOString(),
    }
    draftRef.current = nextDraft
    setDraft(nextDraft)
    setReconciledChangedIds((prev) => [
      ...new Set([...prev.filter((id) => id !== questionId), ...affectedQuestionIds]),
    ])
    await persistDraft(nextDraft)
  }

  const handleResolveConflict = async (conflictId: string) => {
    if (isReference) {
      return
    }
    const current = draftRef.current
    const nextDraft: DiscoveryDraft = {
      ...current,
      resolvedConflictIds: [...new Set([...(current.resolvedConflictIds ?? []), conflictId])],
      updatedAt: new Date().toISOString(),
    }
    draftRef.current = nextDraft
    setDraft(nextDraft)
    await persistDraft(nextDraft)
  }

  const runIdeaReanalysis = async (newIdeaText: string) => {
    if (isReference) {
      return
    }
    const trimmed = newIdeaText.trim()
    if (trimmed.length === 0) {
      return
    }

    const committedSnapshot = draftRef.current
    adaptiveFollowUpControllerRef.current?.abort()
    adaptiveFollowUpPromiseRef.current = null
    adaptiveFollowUpTokenRef.current += 1
    abortControllerRef.current?.abort()
    const controller = new AbortController()
    abortControllerRef.current = controller
    const token = ++requestTokenRef.current

    scheduleDelayedSubPhase('reanalyzing', controller.signal)

    try {
      const analysis = await discoveryService.analyzeIdea({
        ideaText: trimmed,
        signal: controller.signal,
      })

      if (requestTokenRef.current !== token || controller.signal.aborted) {
        return
      }

      const baselineAnswers = Object.fromEntries(
        DEFAULT_DISCOVERY_QUESTIONS.map((question) => [
          question.id,
          committedSnapshot.answers[question.id] ?? createEmptyAnswer(question.id),
        ]),
      )
      const adaptiveQuestions = discoveryService.generateAdaptiveQuestions
        ? await discoveryService.generateAdaptiveQuestions({
            projectId: project.id,
            ideaText: trimmed,
            categoryKey: analysis.categoryKey,
            projectName: analysis.inferredName,
            baselineAnswers,
            signal: controller.signal,
          })
        : buildAdaptiveQuestionFixtures({ ideaText: trimmed, answers: baselineAnswers })

      if (requestTokenRef.current !== token || controller.signal.aborted) {
        return
      }

      const nextQuestions =
        adaptiveQuestions.length > 0
          ? adaptiveQuestions
          : buildAdaptiveQuestionFixtures({ ideaText: trimmed, answers: baselineAnswers })
      const baselineReconciliation = reconcileDiscoveryAnswers({
        previousQuestions: buildContextualDefaultQuestions({
          ideaText: committedSnapshot.ideaText,
          answers: committedSnapshot.answers,
        }),
        previousAnswers: committedSnapshot.answers,
        nextQuestions: buildContextualDefaultQuestions({
          ideaText: trimmed,
          answers: committedSnapshot.answers,
        }),
      })
      const adaptiveReconciliation = reconcileDiscoveryAnswers({
        previousQuestions: committedSnapshot.questions,
        previousAnswers: committedSnapshot.answers,
        nextQuestions,
      })

      const changedQuestionIds = [
        ...new Set([
          ...baselineReconciliation.resetQuestionIds,
          ...adaptiveReconciliation.resetQuestionIds,
        ]),
      ]
      const reconciledAnswers = {
        ...baselineReconciliation.answers,
        ...adaptiveReconciliation.answers,
      }

      const nextIndex = findFirstUnansweredQuestionIndex(nextQuestions, reconciledAnswers)
      const nextDraft: DiscoveryDraft = {
        ideaText: trimmed,
        categoryKey: analysis.categoryKey,
        inferredName: analysis.inferredName,
        analysisSummary: analysis.analysisSummary,
        currentQuestionIndex: nextIndex,
        currentSection: 'details',
        viewMode: 'review',
        questions: nextQuestions,
        answers: { ...committedSnapshot.answers, ...reconciledAnswers },
        updatedAt: new Date().toISOString(),
      }

      setProjectName(analysis.inferredName)
      draftRef.current = nextDraft
      setDraft(nextDraft)
      setReconciledChangedIds(changedQuestionIds)
      setPendingIdeaUpdate(null)
      clearDelayedSubPhase()
      setSubPhase('active')
      await persistDraft(nextDraft, analysis.inferredName)
    } catch (error) {
      clearDelayedSubPhase()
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

  const requestIdeaUpdate = (candidateIdea: string) => {
    if (isReference) {
      return
    }
    const trimmed = candidateIdea.trim()
    if (trimmed.length === 0) {
      return
    }
    if (trimmed === draftRef.current.ideaText.trim()) {
      setSubPhase('active')
      return
    }
    setPendingIdeaUpdate(trimmed)
  }

  const handleSaveAndExit = async () => {
    if (isReference) {
      return
    }
    setIsSavingExit(true)
    await adaptiveFollowUpPromiseRef.current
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
    if (isReference) {
      return
    }
    const current = draftRef.current
    const confirmedDiscovery = buildConfirmedDiscoveryContext({
      projectId: project.id,
      projectName,
      draft: current,
      defaultQuestions: buildContextualDefaultQuestions({
        ideaText: current.ideaText,
        answers: current.answers,
      }),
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

  const contextualDefaultQuestions = useMemo(
    () => buildContextualDefaultQuestions({ ideaText: draft.ideaText, answers: draft.answers }),
    [draft.ideaText, draft.answers],
  )
  const activeQuestions =
    draft.currentSection === 'basics' ? contextualDefaultQuestions : draft.questions
  const activeQuestion =
    activeQuestions[draft.currentQuestionIndex] ??
    activeQuestions[0] ??
    contextualDefaultQuestions[0]!
  // Reference mode always presents the confirmed answers through the original review UI.
  const displayViewMode = isReference ? 'review' : draft.viewMode

  useEffect(() => {
    recommendationRequestRef.current += 1
  }, [activeQuestion.id])

  return (
    <PreWorkspaceLayout
      projectLabel={projectName}
      mode="discovery"
      activeStage="discovery"
      completedStages={['idea']}
      persistenceStatus={isReference ? 'idle' : persistenceStatus}
      referenceNavigation={isReference ? { onBack: () => onReferenceBack?.() } : undefined}
      onSaveAndExit={
        isReference
          ? undefined
          : () => {
              void handleSaveAndExit()
            }
      }
      isSavingExit={isSavingExit}
      mainClassName={
        subPhase === 'active' && displayViewMode === 'review' ? 'justify-start' : 'justify-center'
      }
    >
      {showResumedBanner && subPhase === 'active' && !isReference ? (
        <div className="w-full max-w-[700px]">
          <ResumedDraftBanner onDismiss={() => setShowResumedBanner(false)} />
        </div>
      ) : null}

      {isOffline && subPhase === 'active' && !isReference ? (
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

      {subPhase === 'followup-loading' && !isReference ? (
        <GenerationState operation="discovery" />
      ) : null}

      {!isReference &&
      (subPhase === 'reanalyzing' ||
        subPhase === 'reanalyze-failed' ||
        subPhase === 'reanalyze-network' ||
        subPhase === 'reanalyze-insufficient-usage') ? (
        <AnalysisState
          status={
            subPhase === 'reanalyzing'
              ? 'loading'
              : subPhase === 'reanalyze-network'
                ? 'network-interrupted'
                : subPhase === 'reanalyze-insufficient-usage'
                  ? 'insufficient-usage'
                  : 'failed'
          }
          planTier={planTier}
          onRetry={() => {
            void runIdeaReanalysis(pendingIdeaUpdate ?? draft.ideaText)
          }}
          onEditIdea={() => {
            setIdeaEditBuffer(pendingIdeaUpdate ?? draft.ideaText)
            setSubPhase('edit-idea')
          }}
          onBackToProject={() => {
            setPendingIdeaUpdate(null)
            clearDelayedSubPhase()
            setSubPhase('active')
          }}
        />
      ) : null}

      {subPhase === 'edit-idea' && !isReference ? (
        <section className="flex w-full max-w-[780px] flex-col items-center">
          <h1 className="text-center text-[24px] font-medium tracking-[-0.025em] text-foreground sm:text-[28px]">
            Refine your project idea
          </h1>
          <p className="mt-1.5 max-w-[520px] text-center text-[14px] text-foreground-secondary sm:text-[15px]">
            We&apos;ll keep answers that still match your updated idea.
          </p>
          <IdeaComposer
            value={ideaEditBuffer}
            onValueChange={setIdeaEditBuffer}
            onSubmit={requestIdeaUpdate}
            placeholder="Describe your project, its users, and what it should do..."
            ariaLabel="Updated project idea description"
            showSubmitButton={false}
            className="mt-6 max-w-[780px] shadow-none"
          />
          <div className="mt-6 flex w-full max-w-[780px] items-center justify-between gap-3 border-t border-border/70 pt-5">
            <Button type="button" variant="secondary" onClick={() => setSubPhase('active')}>
              Go back
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={ideaEditBuffer.trim().length === 0}
              onClick={() => requestIdeaUpdate(ideaEditBuffer)}
            >
              Update idea
            </Button>
          </div>
        </section>
      ) : null}

      {subPhase === 'active' && displayViewMode === 'questions' ? (
        <QuestionRenderer
          question={activeQuestion}
          sectionLabel={draft.currentSection === 'basics' ? 'Project basics' : 'Project details'}
          questionIndex={draft.currentQuestionIndex}
          totalQuestions={activeQuestions.length}
          isFinalSection={draft.currentSection === 'details'}
          canEditIdea={draft.currentSection === 'basics' && draft.currentQuestionIndex === 0}
          answer={draft.answers[activeQuestion.id]}
          direction={direction}
          hasSaveError={saveState === 'error' && !isOffline}
          isAdvancing={saveDraftMutation.isPending || isPreparingQuestion}
          isRecommending={isRecommending}
          recommendationError={recommendationError}
          onChangeAnswer={(nextAnswer) => updateAnswerInDraft(activeQuestion.id, nextAnswer)}
          onRecommend={() => {
            void handleRecommendAnswer()
          }}
          onBack={handleBackQuestion}
          onNext={() => {
            void handleNextQuestion()
          }}
          onRetrySave={() => {
            void handleNextQuestion()
          }}
        />
      ) : null}

      {subPhase === 'active' && displayViewMode === 'review' ? (
        <ReviewSection
          draft={draft}
          reconciledChangedIds={reconciledChangedIds}
          isCompleting={completeDiscoveryMutation.isPending}
          readOnly={isReference}
          onSaveAnswer={(questionId, nextAnswer) => {
            void handleSaveReviewAnswer(questionId, nextAnswer)
          }}
          onResolveConflict={(conflictId) => {
            void handleResolveConflict(conflictId)
          }}
          onRequestUpdateIdea={(nextIdeaText) => {
            setPendingIdeaUpdate(nextIdeaText)
          }}
          onBackToQuestions={() => {
            setDirection('backward')
            const nextDraft = {
              ...draftRef.current,
              currentSection:
                draftRef.current.questions.length > 0 ? ('details' as const) : ('basics' as const),
              currentQuestionIndex:
                draftRef.current.questions.length > 0
                  ? Math.max(0, draftRef.current.questions.length - 1)
                  : DEFAULT_DISCOVERY_QUESTIONS.length - 1,
              viewMode: 'questions' as const,
            }
            draftRef.current = nextDraft
            setDraft(nextDraft)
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
            setPendingIdeaUpdate(null)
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
  mode = 'planning',
  onReferenceBack,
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
        referenceNavigation={
          mode === 'reference' ? { onBack: () => onReferenceBack?.() } : undefined
        }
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
        referenceNavigation={
          mode === 'reference' ? { onBack: () => onReferenceBack?.() } : undefined
        }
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
      mode={mode}
      onReferenceBack={onReferenceBack}
      onSaveAndExitNavigate={onSaveAndExitNavigate}
      onCompletedDiscovery={onCompletedDiscovery}
    />
  )
}
