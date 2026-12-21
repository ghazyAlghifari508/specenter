import { useNavigate } from '@tanstack/react-router'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  GENERATION_STATE_VISIBILITY_DELAY_MS,
  GenerationState,
  GenerationStateScreen,
} from '@/components/brand'
import {
  PreWorkspaceLayout,
  type PersistenceStatus,
} from '@/components/layout/pre-workspace/pre-workspace-layout'
import {
  buildAdaptiveFollowUpQuestionFixtures,
  buildAdaptiveQuestionFixtures,
  buildContextualDefaultQuestions,
  buildDiscoveryRecommendation,
  classifyIdea,
} from '@/features/discovery/content/discovery-fixtures'
import type { PlanId } from '@/features/pricing/pricing-content'
import { normalizeDiscoveryDraft } from '@/features/discovery/domain/discovery-draft'
import { orchestrateRecommendAllAnswers } from '@/features/discovery/domain/discovery-recommendations'
import {
  buildDiscoverySequence,
  clampQuestionIndex,
  DISCOVERY_SEQUENCE_LABEL,
  DISCOVERY_SEQUENCE_VERSION,
  findQuestionIndex,
  getSequenceSection,
  resolveBaselineAnswers,
  resolvePersistedQuestionIndex,
} from '@/features/discovery/domain/discovery-sequence'
import {
  useCompleteDiscoveryMutation,
  useProjectQuery,
  useSaveDiscoveryDraftMutation,
} from '@/features/projects/hooks/use-projects'
import {
  canAdvanceQuestion,
  DEFAULT_DISCOVERY_QUESTIONS,
  DiscoveryAnswerSchema,
  isAnswerProvided,
  reconcileDiscoveryAnswers,
  type DiscoveryAnswer,
  type DiscoveryDraft,
  type DiscoveryQuestion,
} from '@/schemas/discovery'
import type { ProjectRecord } from '@/schemas/project'
import { DiscoveryAnalysisError, type DiscoveryService } from '@/services/discovery'
import { serverDiscoveryService } from '@/services/discovery-client'
import { serverProjectService } from '@/services/project-client'
import type { ProjectService } from '@/services/projects'
import { useSessionStore } from '@/stores/session'
import {
  MissingDraftRecoveryCard,
  NetworkInterruptionBanner,
  ResumedDraftBanner,
} from './components/discovery-recovery-state'
import { QuestionRenderer } from './components/question-renderer'
import { ReviewSection } from './components/review-section'

export interface DiscoveryPageProps {
  projectId: string
  projectService?: ProjectService
  discoveryService?: DiscoveryService
  /** Kept for existing callers; Discovery no longer renders plan-aware states. */
  planTier?: PlanId
  resumedFromLibrary?: boolean
  /** Planning keeps the editable workflow; reference reuses the same UI read-only. */
  mode?: 'planning' | 'reference'
  onReferenceBack?: () => void
  onSaveAndExitNavigate?: () => void
  onCompletedDiscovery?: (project: ProjectRecord) => void
}

/** R38.39: one continuous session; only the prepared-question loader remains. */
type DiscoverySubPhase = 'active' | 'followup-loading'

function buildFallbackDraftFromProject(project: ProjectRecord): DiscoveryDraft {
  const analysis = classifyIdea(project.description || project.name)
  return {
    ideaText: project.description || project.name,
    categoryKey: analysis.categoryKey,
    inferredName: project.name || analysis.inferredName,
    analysisSummary: analysis.analysisSummary,
    currentQuestionIndex: 0,
    currentSection: 'basics',
    sequenceVersion: DISCOVERY_SEQUENCE_VERSION,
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
  const baselineQuestions = buildContextualDefaultQuestions({
    ideaText: savedDraft.ideaText,
    answers: savedDraft.answers,
  })
  const currentQuestionIndex = resolvePersistedQuestionIndex({
    draft: savedDraft,
    baselineQuestions,
    adaptiveQuestions: savedDraft.questions,
  })

  return {
    ...savedDraft,
    sequenceVersion: DISCOVERY_SEQUENCE_VERSION,
    currentSection: getSequenceSection(currentQuestionIndex, baselineQuestions.length),
    currentQuestionIndex,
  }
}

/** Reference mode always starts from the persisted confirmed answers used by the PRD. */
function initializeReferenceDiscoveryDraft(project: ProjectRecord): DiscoveryDraft {
  const base = initializeDiscoveryDraft(project)
  const confirmed = project.confirmedDiscovery
  if (!confirmed) {
    return {
      ...base,
      sequenceVersion: DISCOVERY_SEQUENCE_VERSION,
      currentSection: 'details',
      viewMode: 'review',
    }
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
    sequenceVersion: DISCOVERY_SEQUENCE_VERSION,
    currentSection: 'details',
    viewMode: 'review',
  }
}

interface DiscoverySessionProps {
  project: ProjectRecord
  ownerId: string
  projectService: ProjectService
  discoveryService: DiscoveryService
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

  const projectName = project.name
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
  const [isRecommendingAll, setIsRecommendingAll] = useState(false)
  const [recommendationError, setRecommendationError] = useState<string | null>(null)

  const draftRef = useRef(draft)
  const projectRevisionRef = useRef(project.revision ?? 0)
  const discoveryWriteRevisionRef = useRef(project.discoveryWriteRevision ?? 0)
  const saveChainRef = useRef<Promise<boolean>>(Promise.resolve(true))
  const latestSaveRequestIdRef = useRef(0)
  const isConfirmingRef = useRef(false)
  const recommendationRequestRef = useRef(0)
  const bulkRecommendationControllerRef = useRef<AbortController | null>(null)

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
  const initialAdaptivePromiseRef = useRef<Promise<void> | null>(null)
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
      bulkRecommendationControllerRef.current?.abort()
    }
  }, [])

  const persistenceStatus: PersistenceStatus = isOffline ? 'offline' : saveState

  const persistDraft = (nextDraft: DiscoveryDraft, nextName?: string): Promise<boolean> => {
    if (isReference) {
      return Promise.resolve(true)
    }
    if (isConfirmingRef.current) {
      return Promise.resolve(false)
    }
    const requestId = ++latestSaveRequestIdRef.current
    if (typeof navigator === 'undefined' || navigator.onLine !== false) {
      setSaveState('saving')
    }
    const run = async (): Promise<boolean> => {
      if (isConfirmingRef.current) {
        return false
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setIsOffline(true)
        if (requestId === latestSaveRequestIdRef.current) {
          setSaveState('error')
        }
        return false
      }
      try {
        const saved = await saveDraftMutation.mutateAsync({
          projectId: project.id,
          name: nextName ?? projectName,
          description: nextDraft.ideaText,
          discoveryDraft: nextDraft,
          expectedRevision: projectRevisionRef.current,
          expectedWriteRevision: discoveryWriteRevisionRef.current,
        })
        if (typeof saved.revision === 'number') {
          projectRevisionRef.current = saved.revision
        }
        if (typeof saved.discoveryWriteRevision === 'number') {
          discoveryWriteRevisionRef.current = saved.discoveryWriteRevision
        }
        if (requestId === latestSaveRequestIdRef.current) {
          setSaveState('saved')
        }
        return true
      } catch {
        if (requestId === latestSaveRequestIdRef.current) {
          setSaveState('error')
        }
        return false
      }
    }
    const task = saveChainRef.current.then(run, run)
    saveChainRef.current = task.then(
      (ok) => ok,
      () => false,
    )
    return task
  }

  const requestAdaptiveFollowUps = async (
    snapshot: DiscoveryDraft,
    signal: AbortSignal,
  ): Promise<DiscoveryDraft['questions']> => {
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
  }

  const requestInitialAdaptiveQuestions = async (
    snapshot: DiscoveryDraft,
    signal: AbortSignal,
  ): Promise<DiscoveryQuestion[]> => {
    const baselineQuestions = buildContextualDefaultQuestions({
      ideaText: snapshot.ideaText,
      answers: snapshot.answers,
    })
    const baselineAnswers = resolveBaselineAnswers(baselineQuestions, snapshot.answers)
    const adaptive = discoveryService.generateAdaptiveQuestions
      ? await discoveryService.generateAdaptiveQuestions({
          projectId: project.id,
          ideaText: snapshot.ideaText,
          categoryKey: snapshot.categoryKey,
          projectName,
          baselineAnswers,
          signal,
        })
      : buildAdaptiveQuestionFixtures({
          ideaText: snapshot.ideaText,
          answers: baselineAnswers,
        })
    if (signal.aborted) {
      return []
    }
    return adaptive
  }

  // R38.39 §4: prepare the complete initial sequence so baseline and
  // project-specific questions share one count from the first question.
  useEffect(() => {
    if (isReference) {
      return
    }
    const snapshot = draftRef.current
    if (snapshot.questions.length > 0 || snapshot.viewMode === 'review') {
      return
    }
    const controller = new AbortController()
    const preparation = (async () => {
      const adaptive = await requestInitialAdaptiveQuestions(snapshot, controller.signal)
      if (controller.signal.aborted || adaptive.length === 0) {
        return
      }
      const latest = draftRef.current
      if (latest.questions.length > 0 || latest.ideaText !== snapshot.ideaText) {
        return
      }
      const nextDraft: DiscoveryDraft = {
        ...latest,
        sequenceVersion: DISCOVERY_SEQUENCE_VERSION,
        questions: adaptive,
        updatedAt: new Date().toISOString(),
      }
      draftRef.current = nextDraft
      setDraft(nextDraft)
      await persistDraft(nextDraft)
    })().catch((error: unknown) => {
      if (
        !controller.signal.aborted &&
        !(error instanceof DiscoveryAnalysisError && error.code === 'cancelled')
      ) {
        setRecommendationError(
          'Could not prepare project-specific questions. Continue with the available questions or try again.',
        )
      }
    })
    initialAdaptivePromiseRef.current = preparation
    void preparation.finally(() => {
      if (initialAdaptivePromiseRef.current === preparation) {
        initialAdaptivePromiseRef.current = null
      }
    })
    return () => controller.abort()
    // The initial sequence is prepared once per mounted Discovery session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /**
   * Applies an answer edit, reconciles dependent questions and keeps the
   * active question anchored by identity across sequence changes (§4, §8).
   */
  const buildAnswerEdit = (
    current: DiscoveryDraft,
    questionId: string,
    nextAnswer: DiscoveryAnswer,
  ): { nextDraft: DiscoveryDraft; affectedQuestionIds: string[] } => {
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
    // Project-specific adaptive questions are produced by the AI boundary and
    // persisted with their own identity. A baseline edit must not replace them
    // with deterministic fixtures: that silently discarded generated questions
    // and their answers. Existing adaptive questions are kept as-is and only
    // reconciled against the edited baseline answers.
    const nextAdaptiveQuestions = current.questions
    const adaptiveReconciliation = reconcileDiscoveryAnswers({
      previousQuestions: current.questions,
      previousAnswers: answersAfterEdit,
      nextQuestions: nextAdaptiveQuestions,
    })
    const nextAnswers = {
      ...answersAfterEdit,
      ...baselineReconciliation.answers,
      ...adaptiveReconciliation.answers,
    }
    const adaptiveResetIds = adaptiveReconciliation.resetQuestionIds
    const previousSequence = buildDiscoverySequence({
      baselineQuestions: previousDefaultQuestions,
      adaptiveQuestions: current.questions,
    })
    const nextSequence = buildDiscoverySequence({
      baselineQuestions: nextDefaultQuestions,
      adaptiveQuestions: nextAdaptiveQuestions,
    })
    const activeQuestionId =
      previousSequence[clampQuestionIndex(current.currentQuestionIndex, previousSequence.length)]
        ?.id
    const anchoredIndex = activeQuestionId ? findQuestionIndex(nextSequence, activeQuestionId) : -1
    const nextIndex = clampQuestionIndex(
      anchoredIndex >= 0 ? anchoredIndex : current.currentQuestionIndex,
      nextSequence.length,
    )
    const previousDefaultById = new Map(
      previousDefaultQuestions.map((question) => [question.id, question]),
    )
    const previousAdaptiveById = new Map(
      current.questions.map((question) => [question.id, question]),
    )
    const affectedQuestionIds = [
      ...baselineReconciliation.resetQuestionIds.filter((id) => {
        const previous = previousDefaultById.get(id)
        return id !== questionId && previous
          ? isAnswerProvided(previous, current.answers[id])
          : false
      }),
      ...adaptiveResetIds.filter((id) => {
        const previous = previousAdaptiveById.get(id)
        return id !== questionId && previous
          ? isAnswerProvided(previous, current.answers[id])
          : false
      }),
    ]
    const nextDraft: DiscoveryDraft = {
      ...current,
      sequenceVersion: DISCOVERY_SEQUENCE_VERSION,
      questions: nextAdaptiveQuestions,
      answers: nextAnswers,
      currentQuestionIndex: nextIndex,
      currentSection: getSequenceSection(nextIndex, nextDefaultQuestions.length),
      updatedAt: new Date().toISOString(),
    }
    return { nextDraft, affectedQuestionIds }
  }

  const prepareAdaptiveFollowUpsInBackground = (
    snapshot: DiscoveryDraft,
    sourceQuestionId: string,
  ) => {
    adaptiveFollowUpControllerRef.current?.abort()
    const controller = new AbortController()
    adaptiveFollowUpControllerRef.current = controller
    const token = ++adaptiveFollowUpTokenRef.current

    const preparation = requestAdaptiveFollowUps(snapshot, controller.signal)
      .then(async (followUps) => {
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
        const latestBaseline = buildContextualDefaultQuestions({
          ideaText: latest.ideaText,
          answers: latest.answers,
        })
        const adaptiveInsertionIndex = reviewing
          ? latest.questions.length
          : clampQuestionIndex(
              latest.currentQuestionIndex + 1 - latestBaseline.length,
              latest.questions.length + 1,
            )
        const insertionIndex = reviewing
          ? latest.questions.length
          : Math.min(adaptiveInsertionIndex, latest.questions.length)
        const nextUnifiedIndex = latestBaseline.length + insertionIndex
        const nextDraft: DiscoveryDraft = {
          ...latest,
          sequenceVersion: DISCOVERY_SEQUENCE_VERSION,
          questions: [
            ...latest.questions.slice(0, insertionIndex),
            ...newFollowUps,
            ...latest.questions.slice(insertionIndex),
          ],
          currentSection: reviewing
            ? 'details'
            : getSequenceSection(nextUnifiedIndex, latestBaseline.length),
          currentQuestionIndex: reviewing ? nextUnifiedIndex : latest.currentQuestionIndex,
          viewMode: reviewing ? 'questions' : latest.viewMode,
          updatedAt: new Date().toISOString(),
        }

        draftRef.current = nextDraft
        setDraft(nextDraft)
        await persistDraft(nextDraft)
      })
      .catch((error: unknown) => {
        if (
          !controller.signal.aborted &&
          adaptiveFollowUpTokenRef.current === token &&
          !(error instanceof DiscoveryAnalysisError && error.code === 'cancelled')
        ) {
          setRecommendationError(
            'Could not prepare follow-up questions. Continue manually or try again.',
          )
        }
      })
    adaptiveFollowUpPromiseRef.current = preparation
    void preparation.finally(() => {
      if (adaptiveFollowUpPromiseRef.current === preparation) {
        adaptiveFollowUpPromiseRef.current = null
      }
    })
  }

  const updateAnswerInDraft = (questionId: string, nextAnswer: DiscoveryAnswer) => {
    recommendationRequestRef.current += 1
    const { nextDraft, affectedQuestionIds } = buildAnswerEdit(
      draftRef.current,
      questionId,
      nextAnswer,
    )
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
    if (isReference || isRecommending || isRecommendingAll) {
      return
    }

    const snapshot = draftRef.current
    const baselineQuestions = buildContextualDefaultQuestions({
      ideaText: snapshot.ideaText,
      answers: snapshot.answers,
    })
    const sequence = buildDiscoverySequence({
      baselineQuestions,
      adaptiveQuestions: snapshot.questions,
    })
    const question = sequence[clampQuestionIndex(snapshot.currentQuestionIndex, sequence.length)]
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
            questions: sequence,
            answers: snapshot.answers,
          })
        : buildDiscoveryRecommendation({
            ideaText: snapshot.ideaText,
            question,
            questions: sequence,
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
      const currentBaseline = buildContextualDefaultQuestions({
        ideaText: current.ideaText,
        answers: current.answers,
      })
      const currentSequence = buildDiscoverySequence({
        baselineQuestions: currentBaseline,
        adaptiveQuestions: current.questions,
      })
      const currentQuestion =
        currentSequence[clampQuestionIndex(current.currentQuestionIndex, currentSequence.length)]
      if (
        currentQuestion?.id !== question.id ||
        current.ideaText !== snapshot.ideaText ||
        JSON.stringify(current.answers) !== JSON.stringify(snapshot.answers)
      ) {
        return
      }

      commitDraftState((previous) => ({
        ...previous,
        sequenceVersion: DISCOVERY_SEQUENCE_VERSION,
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

  const handleRecommendAllAnswers = async () => {
    if (
      isReference ||
      isRecommending ||
      bulkRecommendationControllerRef.current ||
      questionActionInFlightRef.current
    ) {
      return
    }

    const token = ++recommendationRequestRef.current
    setIsRecommendingAll(true)
    setRecommendationError(null)
    const controller = new AbortController()
    bulkRecommendationControllerRef.current = controller

    try {
      // These operations can still write the Discovery draft while a question is visible.
      await Promise.all([initialAdaptivePromiseRef.current, adaptiveFollowUpPromiseRef.current])
      const savedCurrentDraft = await saveChainRef.current
      if (recommendationRequestRef.current !== token || controller.signal.aborted) return
      if (!savedCurrentDraft) {
        setRecommendationError(
          'Could not save Discovery before preparing recommendations. Retry saving first.',
        )
        return
      }

      const snapshot = draftRef.current
      const baselineQuestions = buildContextualDefaultQuestions({
        ideaText: snapshot.ideaText,
        answers: snapshot.answers,
      })
      const sequence = buildDiscoverySequence({
        baselineQuestions,
        adaptiveQuestions: snapshot.questions,
      })
      const activeQuestionId =
        sequence[clampQuestionIndex(snapshot.currentQuestionIndex, sequence.length)]?.id

      const result = discoveryService.recommendAllAnswers
        ? await discoveryService.recommendAllAnswers({
            projectId: project.id,
            ideaText: snapshot.ideaText,
            questions: sequence,
            baselineQuestions,
            answers: snapshot.answers,
            signal: controller.signal,
          })
        : await orchestrateRecommendAllAnswers({
            baselineQuestions,
            adaptiveQuestions: snapshot.questions,
            answers: snapshot.answers,
            signal: controller.signal,
            engine: {
              recommendAnswer: async ({ question, questions, answers }) =>
                buildDiscoveryRecommendation({
                  ideaText: snapshot.ideaText,
                  question,
                  questions,
                  answers,
                }),
              generateFollowUps: async ({ questions, answers }) =>
                buildAdaptiveFollowUpQuestionFixtures({ questions, answers }),
            },
          }).then((outcome) => {
            if (outcome.aborted) {
              throw new DiscoveryAnalysisError('cancelled', 'Recommendation cancelled.')
            }
            return outcome
          })

      if (recommendationRequestRef.current !== token || controller.signal.aborted) {
        return
      }
      const current = draftRef.current
      if (current.ideaText !== snapshot.ideaText) {
        return
      }

      const currentBaseline = buildContextualDefaultQuestions({
        ideaText: current.ideaText,
        answers: current.answers,
      })
      const baselineIds = new Set(currentBaseline.map((question) => question.id))
      const nextAdaptiveQuestions = result.questions.filter(
        (question) => !baselineIds.has(question.id),
      )
      const mergedAnswers = { ...current.answers }
      for (const question of [...currentBaseline, ...nextAdaptiveQuestions]) {
        const recommended = result.answers[question.id]
        if (!recommended || recommended.provenance !== 'recommended') {
          continue
        }
        const existing = current.answers[question.id]
        const untouchedByUser =
          JSON.stringify(existing) === JSON.stringify(snapshot.answers[question.id])
        const preserved =
          existing &&
          (existing.provenance !== 'recommended' || existing.recommendationConfirmed === true)
        if (preserved || !untouchedByUser) {
          continue
        }
        mergedAnswers[question.id] = recommended
      }

      const nextSequence = buildDiscoverySequence({
        baselineQuestions: currentBaseline,
        adaptiveQuestions: nextAdaptiveQuestions,
      })
      const anchoredIndex = activeQuestionId
        ? findQuestionIndex(nextSequence, activeQuestionId)
        : -1
      const nextIndex = clampQuestionIndex(
        anchoredIndex >= 0 ? anchoredIndex : snapshot.currentQuestionIndex,
        nextSequence.length,
      )
      const nextDraft: DiscoveryDraft = {
        ...current,
        sequenceVersion: DISCOVERY_SEQUENCE_VERSION,
        questions: nextAdaptiveQuestions,
        answers: mergedAnswers,
        currentQuestionIndex: nextIndex,
        currentSection: getSequenceSection(nextIndex, currentBaseline.length),
        viewMode: 'review',
        updatedAt: new Date().toISOString(),
      }
      // Persist first: only move to review after the merged draft is saved.
      // A failed save leaves the user on the current question with answers intact.
      const saved = await persistDraft(nextDraft)
      if (
        !saved ||
        recommendationRequestRef.current !== token ||
        controller.signal.aborted ||
        draftRef.current !== current
      ) {
        return
      }
      draftRef.current = nextDraft
      setDraft(nextDraft)
    } catch (error) {
      if (
        recommendationRequestRef.current === token &&
        !(error instanceof DiscoveryAnalysisError && error.code === 'cancelled')
      ) {
        setRecommendationError('Could not prepare recommendations. Your answers are unchanged.')
      }
    } finally {
      if (bulkRecommendationControllerRef.current === controller) {
        bulkRecommendationControllerRef.current = null
        if (!controller.signal.aborted) setIsRecommendingAll(false)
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
    setIsRecommendingAll(false)
    setRecommendationError(null)
    questionActionInFlightRef.current = true
    let current = draftRef.current
    let baselineQuestions = buildContextualDefaultQuestions({
      ideaText: current.ideaText,
      answers: current.answers,
    })
    let sequence = buildDiscoverySequence({
      baselineQuestions,
      adaptiveQuestions: current.questions,
    })
    let index = clampQuestionIndex(current.currentQuestionIndex, sequence.length)
    const activeQuestion = sequence[index]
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
      // R38.39 §4: a session without prepared adaptive questions resolves them
      // inside the same sequence instead of opening a second questionnaire.
      if (current.questions.length === 0) {
        abortControllerRef.current?.abort()
        const controller = new AbortController()
        abortControllerRef.current = controller
        const token = ++requestTokenRef.current
        setIsPreparingQuestion(true)
        scheduleDelayedSubPhase('followup-loading', controller.signal)

        const adaptive = await requestInitialAdaptiveQuestions(current, controller.signal)
        if (requestTokenRef.current !== token || controller.signal.aborted) {
          return
        }
        const reconciliation = reconcileDiscoveryAnswers({
          previousQuestions: current.questions,
          previousAnswers: current.answers,
          nextQuestions: adaptive,
        })
        current = {
          ...current,
          sequenceVersion: DISCOVERY_SEQUENCE_VERSION,
          questions: adaptive,
          answers: { ...current.answers, ...reconciliation.answers },
        }
        baselineQuestions = buildContextualDefaultQuestions({
          ideaText: current.ideaText,
          answers: current.answers,
        })
        sequence = buildDiscoverySequence({
          baselineQuestions,
          adaptiveQuestions: current.questions,
        })
        const anchoredIndex = activeQuestion ? findQuestionIndex(sequence, activeQuestion.id) : -1
        index = clampQuestionIndex(anchoredIndex >= 0 ? anchoredIndex : index, sequence.length)
      }

      const isLast = index >= sequence.length - 1
      if (isLast) {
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

        const knownIds = new Set(sequence.map((question) => question.id))
        const newFollowUps = followUps.filter((question) => !knownIds.has(question.id))
        const nextIndex = newFollowUps.length > 0 ? sequence.length : index
        const nextDraft: DiscoveryDraft = {
          ...current,
          sequenceVersion: DISCOVERY_SEQUENCE_VERSION,
          questions: [...current.questions, ...newFollowUps],
          currentQuestionIndex: nextIndex,
          currentSection: getSequenceSection(nextIndex, baselineQuestions.length),
          viewMode: newFollowUps.length > 0 ? 'questions' : 'review',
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

      const nextIndex = index + 1
      const nextDraft: DiscoveryDraft = {
        ...current,
        sequenceVersion: DISCOVERY_SEQUENCE_VERSION,
        currentQuestionIndex: nextIndex,
        currentSection: getSequenceSection(nextIndex, baselineQuestions.length),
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

      if (activeQuestion) {
        prepareAdaptiveFollowUpsInBackground(current, activeQuestion.id)
      }
    } catch (error) {
      if (!(error instanceof DiscoveryAnalysisError && error.code === 'cancelled')) {
        setRecommendationError('Could not prepare the next questions. Please try again.')
      }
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
    bulkRecommendationControllerRef.current?.abort()
    bulkRecommendationControllerRef.current = null
    recommendationRequestRef.current += 1
    setIsRecommending(false)
    setIsRecommendingAll(false)
    setRecommendationError(null)
    const current = draftRef.current
    const baselineQuestions = buildContextualDefaultQuestions({
      ideaText: current.ideaText,
      answers: current.answers,
    })
    const sequence = buildDiscoverySequence({
      baselineQuestions,
      adaptiveQuestions: current.questions,
    })
    const index = clampQuestionIndex(current.currentQuestionIndex, sequence.length)
    if (index === 0) {
      return
    }

    setDirection('backward')
    const prevIndex = index - 1
    const nextDraft: DiscoveryDraft = {
      ...current,
      sequenceVersion: DISCOVERY_SEQUENCE_VERSION,
      currentQuestionIndex: prevIndex,
      currentSection: getSequenceSection(prevIndex, baselineQuestions.length),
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
    recommendationRequestRef.current += 1
    const { nextDraft, affectedQuestionIds } = buildAnswerEdit(
      draftRef.current,
      questionId,
      nextAnswer,
    )
    draftRef.current = nextDraft
    setDraft(nextDraft)
    setReconciledChangedIds((previous) => [
      ...new Set([...previous.filter((id) => id !== questionId), ...affectedQuestionIds]),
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
    if (isReference || isConfirmingRef.current) {
      return
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setIsOffline(true)
      setSaveState('error')
      return
    }

    isConfirmingRef.current = true
    try {
      await saveChainRef.current
      const current = draftRef.current
      const completed = await completeDiscoveryMutation.mutateAsync({
        projectId: project.id,
        draft: current,
        expectedRevision: projectRevisionRef.current,
        expectedWriteRevision: discoveryWriteRevisionRef.current,
      })
      if (typeof completed.revision === 'number') {
        projectRevisionRef.current = completed.revision
      }
      if (typeof completed.discoveryWriteRevision === 'number') {
        discoveryWriteRevisionRef.current = completed.discoveryWriteRevision
      }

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
    } finally {
      isConfirmingRef.current = false
    }
  }

  const contextualDefaultQuestions = useMemo(
    () => buildContextualDefaultQuestions({ ideaText: draft.ideaText, answers: draft.answers }),
    [draft.ideaText, draft.answers],
  )
  const questionSequence = useMemo(
    () =>
      buildDiscoverySequence({
        baselineQuestions: contextualDefaultQuestions,
        adaptiveQuestions: draft.questions,
      }),
    [contextualDefaultQuestions, draft.questions],
  )
  const activeQuestionIndex = clampQuestionIndex(
    draft.currentQuestionIndex,
    questionSequence.length,
  )
  const activeQuestion =
    questionSequence[activeQuestionIndex] ?? questionSequence[0] ?? contextualDefaultQuestions[0]!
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
        <div
          className={displayViewMode === 'review' ? 'w-full max-w-[800px]' : 'w-full max-w-[700px]'}
        >
          <ResumedDraftBanner onDismiss={() => setShowResumedBanner(false)} />
        </div>
      ) : null}

      {isOffline && subPhase === 'active' && !isReference ? (
        <div
          className={displayViewMode === 'review' ? 'w-full max-w-[800px]' : 'w-full max-w-[700px]'}
        >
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

      {subPhase === 'active' && displayViewMode === 'questions' ? (
        <QuestionRenderer
          question={activeQuestion}
          sectionLabel={DISCOVERY_SEQUENCE_LABEL}
          questionIndex={activeQuestionIndex}
          totalQuestions={questionSequence.length}
          answer={draft.answers[activeQuestion.id]}
          direction={direction}
          hasSaveError={saveState === 'error' && !isOffline}
          isAdvancing={saveDraftMutation.isPending || isPreparingQuestion}
          isRecommending={isRecommending}
          isRecommendingAll={isRecommendingAll}
          recommendationError={recommendationError}
          onChangeAnswer={(nextAnswer) => updateAnswerInDraft(activeQuestion.id, nextAnswer)}
          onRecommend={() => {
            void handleRecommendAnswer()
          }}
          onRecommendAll={() => {
            void handleRecommendAllAnswers()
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
          key={project.id}
          draft={draft}
          questions={questionSequence}
          reconciledChangedIds={reconciledChangedIds}
          isCompleting={completeDiscoveryMutation.isPending}
          readOnly={isReference}
          confirmedContext={isReference ? (project.confirmedDiscovery ?? null) : null}
          onSaveAnswer={(questionId, nextAnswer) => {
            void handleSaveReviewAnswer(questionId, nextAnswer)
          }}
          onResolveConflict={(conflictId) => {
            void handleResolveConflict(conflictId)
          }}
          onBackToQuestions={() => {
            setDirection('backward')
            const baseline = buildContextualDefaultQuestions({
              ideaText: draftRef.current.ideaText,
              answers: draftRef.current.answers,
            })
            const sequence = buildDiscoverySequence({
              baselineQuestions: baseline,
              adaptiveQuestions: draftRef.current.questions,
            })
            const prevIndex = Math.max(0, sequence.length - 1)
            const nextDraft = {
              ...draftRef.current,
              sequenceVersion: DISCOVERY_SEQUENCE_VERSION,
              currentQuestionIndex: prevIndex,
              currentSection: getSequenceSection(prevIndex, baseline.length),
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
    </PreWorkspaceLayout>
  )
}

export function DiscoveryPage({
  projectId,
  projectService = serverProjectService,
  discoveryService = serverDiscoveryService,
  resumedFromLibrary = false,
  mode = 'planning',
  onReferenceBack,
  onSaveAndExitNavigate,
  onCompletedDiscovery,
}: DiscoveryPageProps) {
  const user = useSessionStore((state) => state.user)
  const ownerId = user?.id ?? 'user_demo'
  const projectQuery = useProjectQuery(ownerId, projectId, projectService)

  if (projectQuery.isLoading) {
    return <GenerationStateScreen label="Loading your projects" />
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
      resumedFromLibrary={resumedFromLibrary}
      mode={mode}
      onReferenceBack={onReferenceBack}
      onSaveAndExitNavigate={onSaveAndExitNavigate}
      onCompletedDiscovery={onCompletedDiscovery}
    />
  )
}
