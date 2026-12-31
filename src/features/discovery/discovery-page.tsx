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
  buildContextualDefaultQuestions as buildDefaultDiscoveryQuestions,
  classifyIdeaMetadata,
} from '@/features/discovery/content/discovery-fixtures'
import { resolveLegacyProjectPlatform } from '@/features/projects/domain/project-platform'
import type { PlanId } from '@/features/pricing/pricing-content'
import { normalizeDiscoveryDraft } from '@/features/discovery/domain/discovery-draft'
import { normalizeRecommendedAnswer } from '@/features/discovery/domain/discovery-recommendations'
import {
  clampQuestionIndex,
  computeFollowUpSourceFingerprint,
  DISCOVERY_PHASE_LABELS,
  DISCOVERY_SEQUENCE_VERSION,
  getPhaseQuestions,
} from '@/features/discovery/domain/discovery-sequence'
import {
  useCompleteDiscoveryMutation,
  useProjectQuery,
  useSaveDiscoveryDraftMutation,
} from '@/features/projects/hooks/use-projects'
import { stableJson } from '@/lib/stable-json'
import {
  canAdvanceQuestion,
  DiscoveryAnswerSchema,
  isAnswerProvided,
  reconcileDiscoveryAnswers,
  type DiscoveryAnswer,
  type DiscoveryDraft,
  type DiscoveryPhase,
  type DiscoveryQuestion,
} from '@/schemas/discovery'
import type { ProjectPlatform, ProjectRecord } from '@/schemas/project'
import {
  DiscoveryAnalysisError,
  type DiscoveryService,
  type FollowUpQuestionProgressStage,
  type FollowUpQuestionsOperationState,
  type RecommendAllDiscoveryAnswersResult,
} from '@/services/discovery'
import { serverDiscoveryService } from '@/services/discovery-client'
import { serverProjectService } from '@/services/project-client'
import type { ProjectService } from '@/services/projects'
import { useSessionStore } from '@/stores/session'
import {
  MissingDraftRecoveryCard,
  NetworkInterruptionBanner,
  ResumedDraftBanner,
} from './components/discovery-recovery-state'
import { FollowUpErrorState } from './components/follow-up-error-state'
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

type FollowUpStatus = 'idle' | 'generating' | 'error'

const FOLLOW_UP_POLL_INTERVAL_MS = 1_500
const FOLLOW_UP_RECOVERY_DEADLINE_MS = 75_000

function resolveProjectPlatform(project: ProjectRecord): ProjectPlatform {
  return project.platform ?? resolveLegacyProjectPlatform(project)
}

function buildBasicQuestions(
  options: { ideaText: string; answers: Record<string, DiscoveryAnswer> },
  platform?: ProjectPlatform,
): DiscoveryQuestion[] {
  return buildDefaultDiscoveryQuestions({
    ...options,
    ...(platform ? { platform } : {}),
  })
}

function buildFallbackDraftFromProject(project: ProjectRecord): DiscoveryDraft {
  const analysis = classifyIdeaMetadata(project.description || project.name)
  return {
    ideaText: project.description || project.name,
    categoryKey: analysis.categoryKey,
    inferredName: project.name || analysis.inferredName,
    analysisSummary: analysis.analysisSummary,
    currentQuestionIndex: 0,
    currentSection: 'basics',
    sequenceVersion: DISCOVERY_SEQUENCE_VERSION,
    phase: 'basic',
    viewMode: 'questions',
    questions: [],
    answers: {},
    updatedAt: project.updatedAt,
  }
}

function hasSavedProgress(draft: DiscoveryDraft): boolean {
  if (
    draft.viewMode === 'review' ||
    draft.currentQuestionIndex > 0 ||
    draft.currentSection === 'details' ||
    draft.phase === 'follow-up'
  ) {
    return true
  }
  return draft.questions.some((question) => isAnswerProvided(question, draft.answers[question.id]))
}

function initializeDiscoveryDraft(project: ProjectRecord): DiscoveryDraft {
  const platform = resolveProjectPlatform(project)
  const savedDraft = project.discoveryDraft
    ? normalizeDiscoveryDraft(project.discoveryDraft, platform)
    : buildFallbackDraftFromProject(project)
  const baselineQuestions = buildBasicQuestions(
    {
      ideaText: savedDraft.ideaText,
      answers: savedDraft.answers,
    },
    platform,
  )
  const phase: DiscoveryPhase = savedDraft.phase ?? 'basic'
  const total = phase === 'basic' ? baselineQuestions.length : savedDraft.questions.length
  return {
    ...savedDraft,
    sequenceVersion: DISCOVERY_SEQUENCE_VERSION,
    phase,
    currentQuestionIndex: clampQuestionIndex(savedDraft.currentQuestionIndex, total),
    currentSection: phase === 'basic' ? 'basics' : 'details',
    viewMode:
      phase === 'follow-up' && savedDraft.questions.length === 0 ? 'review' : savedDraft.viewMode,
  }
}

/** Reference mode always starts from the persisted confirmed answers used by the PRD. */
function initializeReferenceDiscoveryDraft(project: ProjectRecord): DiscoveryDraft {
  const base = initializeDiscoveryDraft(project)
  const confirmed = project.confirmedDiscovery
  if (!confirmed) {
    return {
      ...base,
      phase: 'follow-up',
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
    phase: 'follow-up',
    currentSection: 'details',
    viewMode: 'review',
  }
}

/** Any provided, non-undecided answer is preserved by bulk recommendations. */
function shouldPreserveExistingAnswer(
  question: DiscoveryQuestion,
  answer: DiscoveryAnswer | undefined,
): boolean {
  if (!answer || answer.uncertain) {
    return false
  }
  return isAnswerProvided(question, answer)
}

function waitWithAbort(ms: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) {
    return Promise.resolve()
  }
  return new Promise((resolve) => {
    const onAbort = () => {
      clearTimeout(timer)
      resolve()
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    signal.addEventListener('abort', onAbort, { once: true })
  })
}

async function waitForFollowUpOperation(
  discoveryService: DiscoveryService,
  operationId: string,
  signal: AbortSignal,
): Promise<FollowUpQuestionsOperationState> {
  if (!discoveryService.getFollowUpQuestionsOperation) {
    return { status: 'failed', reason: 'Follow-up recovery is unavailable.' }
  }
  const deadline = Date.now() + FOLLOW_UP_RECOVERY_DEADLINE_MS
  let state = await discoveryService.getFollowUpQuestionsOperation(operationId)
  while (
    !signal.aborted &&
    (state.status === 'queued' ||
      state.status === 'running' ||
      state.status === 'cancellation_requested') &&
    Date.now() < deadline
  ) {
    await waitWithAbort(FOLLOW_UP_POLL_INTERVAL_MS, signal)
    if (signal.aborted) {
      break
    }
    state = await discoveryService.getFollowUpQuestionsOperation(operationId)
  }
  return state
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
  const projectPlatform = resolveProjectPlatform(project)
  const buildBasicQuestions = (options: {
    ideaText: string
    answers: Record<string, DiscoveryAnswer>
  }) => buildDefaultDiscoveryQuestions({ ...options, platform: projectPlatform })
  const saveDraftMutation = useSaveDiscoveryDraftMutation(ownerId, projectService)
  const completeDiscoveryMutation = useCompleteDiscoveryMutation(ownerId, projectService)

  const [draft, setDraft] = useState<DiscoveryDraft>(() =>
    isReference ? initializeReferenceDiscoveryDraft(project) : initializeDiscoveryDraft(project),
  )

  const projectName = project.name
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
  const [recommendAllProgress, setRecommendAllProgress] = useState<{
    applied: number
    total: number
    stage: 'recommending' | 'applying' | 'complete'
  } | null>(null)
  const [recommendationError, setRecommendationError] = useState<string | null>(null)
  const [followUpProgress, setFollowUpProgress] = useState<{
    stage: FollowUpQuestionProgressStage
    count: number
  }>({ stage: 'preparing', count: 0 })
  const [followUpStatus, setFollowUpStatusState] = useState<FollowUpStatus>(() =>
    !isReference && draft.followUpGeneration ? 'generating' : 'idle',
  )
  const [showFollowUpLoading, setShowFollowUpLoading] = useState(false)
  const [followUpError, setFollowUpError] = useState<string | null>(null)
  const [isRetryingFollowUps, setIsRetryingFollowUps] = useState(false)
  const [isContinuingWithoutFollowUps, setIsContinuingWithoutFollowUps] = useState(false)

  const draftRef = useRef(draft)
  const projectRevisionRef = useRef(project.revision ?? 0)
  const discoveryWriteRevisionRef = useRef(project.discoveryWriteRevision ?? 0)
  const saveChainRef = useRef<Promise<boolean>>(Promise.resolve(true))
  const latestSaveRequestIdRef = useRef(0)
  const isConfirmingRef = useRef(false)
  const recommendationRequestRef = useRef(0)
  const bulkRecommendationControllerRef = useRef<AbortController | null>(null)
  const questionActionInFlightRef = useRef(false)
  const followUpStatusRef = useRef<FollowUpStatus>(followUpStatus)
  const followUpTokenRef = useRef(0)
  const followUpPollControllerRef = useRef<AbortController | null>(null)
  const followUpLoadingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const mountedRef = useRef(true)

  const commitDraftState = (
    updater: DiscoveryDraft | ((prev: DiscoveryDraft) => DiscoveryDraft),
  ) => {
    const next = typeof updater === 'function' ? updater(draftRef.current) : updater
    draftRef.current = next
    setDraft(next)
  }

  const clearFollowUpLoadingTimer = () => {
    if (followUpLoadingTimerRef.current) {
      clearTimeout(followUpLoadingTimerRef.current)
      followUpLoadingTimerRef.current = null
    }
  }

  const setFollowUpStatus = (status: FollowUpStatus) => {
    followUpStatusRef.current = status
    setFollowUpStatusState(status)
    if (status === 'generating') {
      clearFollowUpLoadingTimer()
      followUpLoadingTimerRef.current = setTimeout(() => {
        followUpLoadingTimerRef.current = null
        if (mountedRef.current && followUpStatusRef.current === 'generating') {
          setShowFollowUpLoading(true)
        }
      }, GENERATION_STATE_VISIBILITY_DELAY_MS)
      return
    }
    clearFollowUpLoadingTimer()
    setShowFollowUpLoading(false)
  }

  useEffect(() => {
    draftRef.current = draft
  }, [draft])

  useEffect(() => {
    const handleOffline = () => {
      setIsOffline(true)
    }
    const handleOnline = () => {
      setIsOffline(false)
    }

    window.addEventListener('offline', handleOffline)
    window.addEventListener('online', handleOnline)
    // Set on every run: development mounts effects twice, and without this the
    // page would look unmounted and never show follow-up progress.
    mountedRef.current = true

    return () => {
      mountedRef.current = false
      window.removeEventListener('offline', handleOffline)
      window.removeEventListener('online', handleOnline)
      clearFollowUpLoadingTimer()
      followUpTokenRef.current += 1
      followUpPollControllerRef.current?.abort()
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

  /**
   * Applies an answer edit, reconciles contextual basic options and keeps the
   * active question anchored by identity. Follow-up questions and answers are
   * preserved; an edited basic context invalidates a prior "no follow-ups"
   * decision and any stale follow-up source fingerprint.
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
    const previousDefaultQuestions = buildBasicQuestions({
      ideaText: current.ideaText,
      answers: current.answers,
    })
    const nextDefaultQuestions = buildBasicQuestions({
      ideaText: current.ideaText,
      answers: answersAfterEdit,
    })
    const baselineReconciliation = reconcileDiscoveryAnswers({
      previousQuestions: previousDefaultQuestions,
      previousAnswers: answersAfterEdit,
      nextQuestions: nextDefaultQuestions,
    })
    const followUpReconciliation = reconcileDiscoveryAnswers({
      previousQuestions: current.questions,
      previousAnswers: answersAfterEdit,
      nextQuestions: current.questions,
    })
    const nextAnswers = {
      ...answersAfterEdit,
      ...baselineReconciliation.answers,
      ...followUpReconciliation.answers,
    }
    const previousDefaultById = new Map(
      previousDefaultQuestions.map((question) => [question.id, question]),
    )
    const previousFollowUpById = new Map(
      current.questions.map((question) => [question.id, question]),
    )
    const affectedQuestionIds = [
      ...baselineReconciliation.resetQuestionIds.filter((id) => {
        const previous = previousDefaultById.get(id)
        return id !== questionId && previous
          ? isAnswerProvided(previous, current.answers[id])
          : false
      }),
      ...followUpReconciliation.resetQuestionIds.filter((id) => {
        const previous = previousFollowUpById.get(id)
        return id !== questionId && previous
          ? isAnswerProvided(previous, current.answers[id])
          : false
      }),
    ]
    const phase = current.phase ?? 'basic'
    const phaseQuestions = getPhaseQuestions({
      phase,
      baselineQuestions: nextDefaultQuestions,
      followUpQuestions: current.questions,
    })
    const activeQuestionId =
      phaseQuestions[clampQuestionIndex(current.currentQuestionIndex, phaseQuestions.length)]?.id
    const nextPhaseQuestions = getPhaseQuestions({
      phase,
      baselineQuestions: nextDefaultQuestions,
      followUpQuestions: current.questions,
    })
    const anchoredIndex = activeQuestionId
      ? nextPhaseQuestions.findIndex((question) => question.id === activeQuestionId)
      : -1
    const nextIndex = clampQuestionIndex(
      anchoredIndex >= 0 ? anchoredIndex : current.currentQuestionIndex,
      nextPhaseQuestions.length,
    )
    const baselineIds = new Set(nextDefaultQuestions.map((question) => question.id))
    const editedBaseline = baselineIds.has(questionId)
    const nextDraft: DiscoveryDraft = {
      ...current,
      sequenceVersion: DISCOVERY_SEQUENCE_VERSION,
      phase,
      currentSection: phase === 'basic' ? 'basics' : 'details',
      questions: current.questions,
      answers: nextAnswers,
      currentQuestionIndex: nextIndex,
      ...(editedBaseline ? { followUpDecision: undefined } : {}),
      updatedAt: new Date().toISOString(),
    }
    return { nextDraft, affectedQuestionIds }
  }

  const updateAnswerInDraft = (questionId: string, nextAnswer: DiscoveryAnswer) => {
    recommendationRequestRef.current += 1
    bulkRecommendationControllerRef.current?.abort()
    setRecommendAllProgress(null)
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

  const enterFollowUpPhase = async (baseDraft: DiscoveryDraft): Promise<boolean> => {
    const nextDraft: DiscoveryDraft = {
      ...baseDraft,
      sequenceVersion: DISCOVERY_SEQUENCE_VERSION,
      phase: 'follow-up',
      currentSection: 'details',
      currentQuestionIndex: 0,
      viewMode: baseDraft.questions.length > 0 ? 'questions' : 'review',
      followUpGeneration: null,
      updatedAt: new Date().toISOString(),
    }
    const saved = await persistDraft(nextDraft)
    if (!saved) {
      return false
    }
    setDirection('forward')
    commitDraftState(nextDraft)
    return true
  }

  const applyFollowUpBatch = async (
    baseDraft: DiscoveryDraft,
    questions: DiscoveryQuestion[],
    token: number,
  ): Promise<void> => {
    if (token !== followUpTokenRef.current) {
      return
    }
    const latest = draftRef.current
    const baselineQuestions = buildBasicQuestions({
      ideaText: latest.ideaText,
      answers: latest.answers,
    })
    const latestFingerprint = computeFollowUpSourceFingerprint({
      ideaText: latest.ideaText,
      baselineQuestions,
      answers: latest.answers,
    })
    const expectedFingerprint =
      baseDraft.followUpGeneration?.sourceFingerprint ??
      baseDraft.followUpSourceFingerprint ??
      computeFollowUpSourceFingerprint({
        ideaText: baseDraft.ideaText,
        baselineQuestions: buildBasicQuestions({
          ideaText: baseDraft.ideaText,
          answers: baseDraft.answers,
        }),
        answers: baseDraft.answers,
      })
    if (latestFingerprint !== expectedFingerprint) {
      setFollowUpError('Your answers changed while follow-up questions were being prepared.')
      setFollowUpStatus('error')
      return
    }
    const reconciliation = reconcileDiscoveryAnswers({
      previousQuestions: latest.questions,
      previousAnswers: latest.answers,
      nextQuestions: questions,
    })
    const nextDraft: DiscoveryDraft = {
      ...latest,
      sequenceVersion: DISCOVERY_SEQUENCE_VERSION,
      phase: 'follow-up',
      currentSection: 'details',
      questions,
      answers: { ...latest.answers, ...reconciliation.answers },
      currentQuestionIndex: 0,
      viewMode: questions.length > 0 ? 'questions' : 'review',
      followUpGeneration: null,
      followUpSourceFingerprint: latestFingerprint,
      followUpDecision: undefined,
      updatedAt: new Date().toISOString(),
    }
    const saved = await persistDraft(nextDraft)
    if (!saved || token !== followUpTokenRef.current) {
      if (token === followUpTokenRef.current) {
        setFollowUpError('Follow-up questions were prepared but could not be saved. Try again.')
        setFollowUpStatus('error')
      }
      return
    }
    setDirection('forward')
    commitDraftState(nextDraft)
    setFollowUpError(null)
    setFollowUpStatus('idle')
  }

  const beginFollowUpAttempt = () => {
    followUpPollControllerRef.current?.abort()
    const controller = new AbortController()
    followUpPollControllerRef.current = controller
    const token = ++followUpTokenRef.current
    return { token, controller }
  }

  const startNewFollowUpGeneration = async (baseDraft: DiscoveryDraft): Promise<void> => {
    const { token, controller } = beginFollowUpAttempt()
    setFollowUpError(null)
    setFollowUpProgress({ stage: 'preparing', count: 0 })
    setFollowUpStatus('generating')
    const emittedQuestionIds = new Set<string>()
    const updateQuestionProgress = (stage: FollowUpQuestionProgressStage) => {
      if (!mountedRef.current || token !== followUpTokenRef.current) return
      setFollowUpProgress((previous) => ({
        stage,
        count: stage === 'preparing' ? 0 : previous.count,
      }))
    }
    const baselineQuestions = buildBasicQuestions({
      ideaText: baseDraft.ideaText,
      answers: baseDraft.answers,
    })
    const fingerprint = computeFollowUpSourceFingerprint({
      ideaText: baseDraft.ideaText,
      baselineQuestions,
      answers: baseDraft.answers,
    })
    const operationId = globalThis.crypto.randomUUID()
    const pendingDraft: DiscoveryDraft = {
      ...baseDraft,
      sequenceVersion: DISCOVERY_SEQUENCE_VERSION,
      phase: 'basic',
      currentSection: 'basics',
      viewMode: 'questions',
      followUpGeneration: {
        operationId,
        sourceFingerprint: fingerprint,
        startedAt: new Date().toISOString(),
      },
      followUpDecision: undefined,
      updatedAt: new Date().toISOString(),
    }
    const metadataSaved = await persistDraft(pendingDraft)
    if (!metadataSaved || token !== followUpTokenRef.current) {
      if (token === followUpTokenRef.current) {
        setFollowUpError('Follow-up generation could not be started. Try again.')
        setFollowUpStatus('error')
      }
      return
    }
    commitDraftState(pendingDraft)
    try {
      const questions = discoveryService.generateFollowUpQuestions
        ? await discoveryService.generateFollowUpQuestions({
            projectId: project.id,
            ideaText: pendingDraft.ideaText,
            basicQuestions: baselineQuestions,
            answers: pendingDraft.answers,
            operationId,
            expectedWriteRevision: discoveryWriteRevisionRef.current,
            onStage: updateQuestionProgress,
            onQuestion: (question) => {
              if (!mountedRef.current || token !== followUpTokenRef.current) return
              if (emittedQuestionIds.has(question.id)) return
              emittedQuestionIds.add(question.id)
              setFollowUpProgress({ stage: 'generating', count: emittedQuestionIds.size })
            },
          })
        : null
      if (questions === null) {
        throw new DiscoveryAnalysisError('failed', 'Follow-up generation is unavailable.')
      }
      if (controller.signal.aborted || token !== followUpTokenRef.current) {
        return
      }
      setFollowUpProgress({ stage: 'reviewing', count: questions.length })
      await applyFollowUpBatch(pendingDraft, questions, token)
    } catch (error) {
      if (controller.signal.aborted || token !== followUpTokenRef.current) {
        return
      }
      if (error instanceof DiscoveryAnalysisError && error.code === 'cancelled') {
        setFollowUpError('Follow-up generation was cancelled.')
      } else {
        setFollowUpError(error instanceof Error ? error.message : 'Follow-up generation failed.')
      }
      setFollowUpStatus('error')
    }
  }

  const resumeFollowUpOperation = async (
    operationId: string,
    baseDraft: DiscoveryDraft,
    restartOnFailure: boolean,
  ): Promise<void> => {
    const { token, controller } = beginFollowUpAttempt()
    setFollowUpError(null)
    setFollowUpProgress({ stage: 'preparing', count: 0 })
    setFollowUpStatus('generating')
    try {
      if (!discoveryService.getFollowUpQuestionsOperation) {
        throw new DiscoveryAnalysisError('failed', 'Follow-up recovery is unavailable.')
      }
      const state = await waitForFollowUpOperation(discoveryService, operationId, controller.signal)
      if (controller.signal.aborted || token !== followUpTokenRef.current) {
        return
      }
      if (state.status === 'succeeded') {
        setFollowUpProgress({ stage: 'reviewing', count: state.questions.length })
        await applyFollowUpBatch(baseDraft, state.questions, token)
        return
      }
      if (state.status === 'failed' || state.status === 'cancelled') {
        if (restartOnFailure) {
          await startNewFollowUpGeneration(draftRef.current)
          return
        }
        setFollowUpError(state.reason)
        setFollowUpStatus('error')
        return
      }
      setFollowUpError('Follow-up questions are still being prepared. Try again shortly.')
      setFollowUpStatus('error')
    } catch (error) {
      if (controller.signal.aborted || token !== followUpTokenRef.current) {
        return
      }
      setFollowUpError(
        error instanceof Error ? error.message : 'Could not recover follow-up questions.',
      )
      setFollowUpStatus('error')
    }
  }

  const ensureFollowUpBatch = async (current: DiscoveryDraft): Promise<void> => {
    const baselineQuestions = buildBasicQuestions({
      ideaText: current.ideaText,
      answers: current.answers,
    })
    const fingerprint = computeFollowUpSourceFingerprint({
      ideaText: current.ideaText,
      baselineQuestions,
      answers: current.answers,
    })
    if (current.followUpDecision === 'continued-without-follow-ups') {
      if (current.followUpSourceFingerprint === fingerprint) {
        await enterFollowUpPhase(current)
        return
      }
      // The basic context changed after the explicit decision; regenerate only
      // when the changed context requires a new batch.
      await startNewFollowUpGeneration({ ...current, followUpDecision: undefined })
      return
    }
    if (
      current.questions.length > 0 &&
      current.followUpSourceFingerprint === fingerprint &&
      !current.followUpGeneration
    ) {
      await enterFollowUpPhase(current)
      return
    }
    if (
      current.followUpGeneration &&
      current.followUpGeneration.sourceFingerprint === fingerprint
    ) {
      await resumeFollowUpOperation(current.followUpGeneration.operationId, current, true)
      return
    }
    await startNewFollowUpGeneration(current)
  }

  // Recover an existing follow-up operation after a refresh instead of
  // starting another provider request.
  useEffect(() => {
    if (isReference) {
      return
    }
    const current = draftRef.current
    const pending = current.followUpGeneration
    if (!pending) {
      return
    }
    const baselineQuestions = buildBasicQuestions({
      ideaText: current.ideaText,
      answers: current.answers,
    })
    const fingerprint = computeFollowUpSourceFingerprint({
      ideaText: current.ideaText,
      baselineQuestions,
      answers: current.answers,
    })
    if (
      current.followUpDecision ||
      (current.phase === 'follow-up' &&
        current.questions.length > 0 &&
        current.followUpSourceFingerprint === fingerprint)
    ) {
      const cleared: DiscoveryDraft = { ...current, followUpGeneration: null }
      commitDraftState(cleared)
      void persistDraft(cleared)
      setFollowUpStatus('idle')
      return
    }
    void resumeFollowUpOperation(pending.operationId, current, false)
    // Recovery runs once per mounted Discovery session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleRecommendAnswer = async () => {
    if (isReference || isRecommending || isRecommendingAll) {
      return
    }
    if (followUpStatusRef.current !== 'idle') {
      return
    }
    const snapshot = draftRef.current
    const phase = snapshot.phase ?? 'basic'
    const baselineQuestions = buildBasicQuestions({
      ideaText: snapshot.ideaText,
      answers: snapshot.answers,
    })
    const phaseQuestions = getPhaseQuestions({
      phase,
      baselineQuestions,
      followUpQuestions: snapshot.questions,
    })
    const question =
      phaseQuestions[clampQuestionIndex(snapshot.currentQuestionIndex, phaseQuestions.length)]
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
            questions: [...baselineQuestions, ...snapshot.questions],
            answers: snapshot.answers,
            expectedWriteRevision: discoveryWriteRevisionRef.current,
          })
        : null
      if (!result) {
        throw new DiscoveryAnalysisError('failed', 'Recommendations are unavailable.')
      }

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
      const currentPhase = current.phase ?? 'basic'
      const currentBaseline = buildBasicQuestions({
        ideaText: current.ideaText,
        answers: current.answers,
      })
      const currentPhaseQuestions = getPhaseQuestions({
        phase: currentPhase,
        baselineQuestions: currentBaseline,
        followUpQuestions: current.questions,
      })
      const currentQuestion =
        currentPhaseQuestions[
          clampQuestionIndex(current.currentQuestionIndex, currentPhaseQuestions.length)
        ]
      if (
        currentQuestion?.id !== question.id ||
        currentPhase !== phase ||
        current.ideaText !== snapshot.ideaText ||
        stableJson(current.answers) !== stableJson(snapshot.answers)
      ) {
        return
      }

      const nextDraft: DiscoveryDraft = {
        ...current,
        sequenceVersion: DISCOVERY_SEQUENCE_VERSION,
        answers: { ...current.answers, [question.id]: parsed.data },
        updatedAt: new Date().toISOString(),
      }
      commitDraftState(nextDraft)
      void persistDraft(nextDraft)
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
      isRecommendingAll ||
      bulkRecommendationControllerRef.current ||
      questionActionInFlightRef.current ||
      followUpStatusRef.current !== 'idle'
    ) {
      return
    }

    const token = ++recommendationRequestRef.current
    let completed = false
    setIsRecommendingAll(true)
    setRecommendationError(null)
    const controller = new AbortController()
    bulkRecommendationControllerRef.current = controller

    try {
      const savedCurrentDraft = await saveChainRef.current
      if (recommendationRequestRef.current !== token || controller.signal.aborted) return
      if (!savedCurrentDraft) {
        setRecommendationError(
          'Could not save Discovery before preparing recommendations. Retry saving first.',
        )
        return
      }

      const snapshot = draftRef.current
      const phase = snapshot.phase ?? 'basic'
      const baselineQuestions = buildBasicQuestions({
        ideaText: snapshot.ideaText,
        answers: snapshot.answers,
      })
      const phaseQuestions = getPhaseQuestions({
        phase,
        baselineQuestions,
        followUpQuestions: snapshot.questions,
      })
      const allQuestions = [...baselineQuestions, ...snapshot.questions]
      const applicableQuestions = phaseQuestions.filter(
        (question) => !shouldPreserveExistingAnswer(question, snapshot.answers[question.id]),
      )
      const applicableById = new Map(applicableQuestions.map((question) => [question.id, question]))
      const phaseQuestionIndexById = new Map(
        phaseQuestions.map((question, index) => [question.id, index]),
      )
      const totalApplicable = applicableQuestions.length
      // Recommendation stays scoped to the active session: it always ends on
      // that session's final question and waits for the explicit Next action.
      const finalSessionIndex =
        phase === 'basic'
          ? Math.max(0, baselineQuestions.length - 1)
          : Math.max(0, snapshot.questions.length - 1)
      const finalSessionViewMode =
        phase === 'basic' || snapshot.questions.length > 0 ? 'questions' : 'review'

      if (totalApplicable === 0) {
        const nextDraft: DiscoveryDraft = {
          ...snapshot,
          sequenceVersion: DISCOVERY_SEQUENCE_VERSION,
          phase,
          currentSection: phase === 'basic' ? 'basics' : 'details',
          currentQuestionIndex: finalSessionIndex,
          viewMode: finalSessionViewMode,
          updatedAt: new Date().toISOString(),
        }
        const saved = await persistDraft(nextDraft)
        if (saved && recommendationRequestRef.current === token && !controller.signal.aborted) {
          commitDraftState(nextDraft)
        }
        return
      }

      setRecommendAllProgress({ applied: 0, total: totalApplicable, stage: 'recommending' })
      const appliedIds = new Set<string>()
      const applyRecommendation = (questionId: string, candidate: DiscoveryAnswer) => {
        if (recommendationRequestRef.current !== token || controller.signal.aborted) return
        const snapshotQuestion = applicableById.get(questionId)
        if (!snapshotQuestion) return
        const current = draftRef.current
        if (shouldPreserveExistingAnswer(snapshotQuestion, current.answers[questionId])) return
        // Re-resolve the question against the latest answers so contextual
        // options stay coherent as earlier recommendations are applied.
        const currentBaseline = buildBasicQuestions({
          ideaText: current.ideaText,
          answers: current.answers,
        })
        const currentQuestion =
          getPhaseQuestions({
            phase,
            baselineQuestions: currentBaseline,
            followUpQuestions: current.questions,
          }).find((question) => question.id === questionId) ?? snapshotQuestion
        const normalized = normalizeRecommendedAnswer(currentQuestion, {
          ...candidate,
          questionId,
        })
        if (!normalized) return
        if (appliedIds.has(questionId)) return
        appliedIds.add(questionId)
        const questionIndex = phaseQuestionIndexById.get(questionId) ?? current.currentQuestionIndex
        const nextIndex = Math.min(
          finalSessionIndex,
          Math.max(current.currentQuestionIndex, questionIndex + 1),
        )
        const nextDraft: DiscoveryDraft = {
          ...current,
          sequenceVersion: DISCOVERY_SEQUENCE_VERSION,
          phase,
          currentSection: phase === 'basic' ? 'basics' : 'details',
          currentQuestionIndex: nextIndex,
          viewMode: finalSessionViewMode,
          answers: { ...current.answers, [questionId]: normalized },
          updatedAt: new Date().toISOString(),
        }
        commitDraftState(nextDraft)
        setRecommendAllProgress({
          applied: appliedIds.size,
          total: totalApplicable,
          stage: 'recommending',
        })
      }

      let result: RecommendAllDiscoveryAnswersResult | null
      try {
        result = discoveryService.recommendAllAnswers
          ? await discoveryService.recommendAllAnswers({
              projectId: project.id,
              ideaText: snapshot.ideaText,
              phase,
              questions: allQuestions,
              answers: snapshot.answers,
              expectedWriteRevision: discoveryWriteRevisionRef.current,
              signal: controller.signal,
              onRecommendation: (recommendation) => {
                applyRecommendation(recommendation.questionId, recommendation.answer)
              },
              onStage: (stage) => {
                if (recommendationRequestRef.current !== token || controller.signal.aborted) return
                setRecommendAllProgress((previous) =>
                  previous ? { ...previous, stage } : previous,
                )
              },
            })
          : null
        if (!result) {
          throw new DiscoveryAnalysisError('failed', 'Recommendations are unavailable.')
        }
      } catch (error) {
        if (
          recommendationRequestRef.current === token &&
          !controller.signal.aborted &&
          !(error instanceof DiscoveryAnalysisError && error.code === 'cancelled')
        ) {
          const applied = appliedIds.size
          let partialSaved = true
          if (applied > 0) {
            // Preserve answers that were already validated and applied.
            partialSaved = await persistDraft(draftRef.current)
          }
          if (recommendationRequestRef.current === token) {
            setRecommendationError(
              applied > 0
                ? partialSaved
                  ? `Could not recommend all answers. ${applied} of ${totalApplicable} answers were kept; try again to finish.`
                  : `Could not save ${applied} applied recommendations. Try again to save them.`
                : 'Could not prepare recommendations. Your answers are unchanged.',
            )
          }
        }
        return
      }

      if (recommendationRequestRef.current !== token || controller.signal.aborted) {
        return
      }
      const current = draftRef.current
      if (
        current.ideaText !== snapshot.ideaText ||
        (current.phase ?? 'basic') !== phase ||
        stableJson(current.questions) !== stableJson(snapshot.questions)
      ) {
        return
      }

      const mergedAnswers = { ...current.answers }
      for (const question of applicableQuestions) {
        const finalAnswer = result.answers[question.id]
        const normalized = finalAnswer
          ? normalizeRecommendedAnswer(question, { ...finalAnswer, questionId: question.id })
          : null
        if (normalized) {
          mergedAnswers[question.id] = normalized
          continue
        }
        // A recommendation dropped by final validation must not leave an
        // earlier streamed value behind.
        const original = snapshot.answers[question.id]
        if (original) {
          mergedAnswers[question.id] = original
        } else {
          delete mergedAnswers[question.id]
        }
      }

      const nextDraft: DiscoveryDraft = {
        ...current,
        sequenceVersion: DISCOVERY_SEQUENCE_VERSION,
        phase,
        currentSection: phase === 'basic' ? 'basics' : 'details',
        currentQuestionIndex: finalSessionIndex,
        viewMode: finalSessionViewMode,
        answers: mergedAnswers,
        updatedAt: new Date().toISOString(),
      }

      setRecommendAllProgress({
        applied: totalApplicable,
        total: totalApplicable,
        stage: 'applying',
      })
      const saved = await persistDraft(nextDraft)
      if (
        !saved ||
        recommendationRequestRef.current !== token ||
        controller.signal.aborted ||
        draftRef.current !== current
      ) {
        if (!saved && recommendationRequestRef.current === token) {
          setRecommendationError('Could not save recommendations. Your answers are not saved yet.')
        }
        return
      }
      // Session 1 stops at its final basic question and waits for the user's
      // explicit Next; follow-up generation must never start from Recommend All.
      commitDraftState(nextDraft)
      setRecommendAllProgress({
        applied: totalApplicable,
        total: totalApplicable,
        stage: 'complete',
      })
      completed = true
    } finally {
      if (bulkRecommendationControllerRef.current === controller) {
        bulkRecommendationControllerRef.current = null
        setIsRecommendingAll(false)
        if (!completed) {
          setRecommendAllProgress(null)
        }
      }
    }
  }

  const handleNextQuestion = async () => {
    if (isReference) {
      return
    }
    if (questionActionInFlightRef.current || isSavingExit || followUpStatusRef.current !== 'idle') {
      return
    }

    recommendationRequestRef.current += 1
    setIsRecommending(false)
    setIsRecommendingAll(false)
    setRecommendAllProgress(null)
    setRecommendationError(null)
    questionActionInFlightRef.current = true
    setIsPreparingQuestion(true)

    try {
      const current = draftRef.current
      const phase = current.phase ?? 'basic'
      const baselineQuestions = buildBasicQuestions({
        ideaText: current.ideaText,
        answers: current.answers,
      })
      const phaseQuestions = getPhaseQuestions({
        phase,
        baselineQuestions,
        followUpQuestions: current.questions,
      })
      const index = clampQuestionIndex(current.currentQuestionIndex, phaseQuestions.length)
      const activeQuestion = phaseQuestions[index]
      const activeAnswer = activeQuestion ? current.answers[activeQuestion.id] : undefined
      if (!activeQuestion) {
        return
      }

      let answers = current.answers
      if (activeAnswer?.provenance === 'recommended' && !activeAnswer.recommendationConfirmed) {
        answers = {
          ...answers,
          [activeQuestion.id]: { ...activeAnswer, recommendationConfirmed: true },
        }
      }

      if (phase === 'basic') {
        if (index < baselineQuestions.length - 1) {
          const nextDraft: DiscoveryDraft = {
            ...current,
            sequenceVersion: DISCOVERY_SEQUENCE_VERSION,
            phase: 'basic',
            currentSection: 'basics',
            answers,
            currentQuestionIndex: index + 1,
            viewMode: 'questions',
            updatedAt: new Date().toISOString(),
          }
          const saved = await persistDraft(nextDraft)
          if (!saved) {
            return
          }
          setDirection('forward')
          commitDraftState(nextDraft)
          return
        }

        const finalBasicDraft: DiscoveryDraft = {
          ...current,
          sequenceVersion: DISCOVERY_SEQUENCE_VERSION,
          phase: 'basic',
          currentSection: 'basics',
          answers,
          currentQuestionIndex: index,
          viewMode: 'questions',
          updatedAt: new Date().toISOString(),
        }
        // Flush the completed basic answers before any follow-up generation.
        const saved = await persistDraft(finalBasicDraft)
        if (!saved) {
          return
        }
        commitDraftState(finalBasicDraft)
        await ensureFollowUpBatch(finalBasicDraft)
        return
      }

      if (index < phaseQuestions.length - 1) {
        const nextDraft: DiscoveryDraft = {
          ...current,
          sequenceVersion: DISCOVERY_SEQUENCE_VERSION,
          phase: 'follow-up',
          currentSection: 'details',
          answers,
          currentQuestionIndex: index + 1,
          viewMode: 'questions',
          updatedAt: new Date().toISOString(),
        }
        const saved = await persistDraft(nextDraft)
        if (!saved) {
          return
        }
        setDirection('forward')
        commitDraftState(nextDraft)
        return
      }

      const nextDraft: DiscoveryDraft = {
        ...current,
        sequenceVersion: DISCOVERY_SEQUENCE_VERSION,
        phase: 'follow-up',
        currentSection: 'details',
        answers,
        currentQuestionIndex: index,
        viewMode: 'review',
        updatedAt: new Date().toISOString(),
      }
      const saved = await persistDraft(nextDraft)
      if (!saved) {
        return
      }
      setDirection('forward')
      commitDraftState(nextDraft)
    } finally {
      questionActionInFlightRef.current = false
      setIsPreparingQuestion(false)
    }
  }

  const handleBackQuestion = () => {
    if (isReference || followUpStatusRef.current !== 'idle') {
      return
    }
    bulkRecommendationControllerRef.current?.abort()
    bulkRecommendationControllerRef.current = null
    recommendationRequestRef.current += 1
    setIsRecommending(false)
    setIsRecommendingAll(false)
    setRecommendAllProgress(null)
    setRecommendationError(null)
    const current = draftRef.current
    const phase = current.phase ?? 'basic'
    const baselineQuestions = buildBasicQuestions({
      ideaText: current.ideaText,
      answers: current.answers,
    })
    const phaseQuestions = getPhaseQuestions({
      phase,
      baselineQuestions,
      followUpQuestions: current.questions,
    })
    const index = clampQuestionIndex(current.currentQuestionIndex, phaseQuestions.length)
    if (index === 0 && phase === 'basic') {
      return
    }

    setDirection('backward')
    const nextDraft: DiscoveryDraft =
      phase === 'follow-up' && index === 0
        ? {
            ...current,
            sequenceVersion: DISCOVERY_SEQUENCE_VERSION,
            phase: 'basic',
            currentSection: 'basics',
            currentQuestionIndex: baselineQuestions.length - 1,
            viewMode: 'questions',
            updatedAt: new Date().toISOString(),
          }
        : {
            ...current,
            sequenceVersion: DISCOVERY_SEQUENCE_VERSION,
            phase,
            currentSection: phase === 'basic' ? 'basics' : 'details',
            currentQuestionIndex: index - 1,
            viewMode: 'questions',
            updatedAt: new Date().toISOString(),
          }
    commitDraftState(nextDraft)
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

  const handleRetryFollowUps = async () => {
    if (isRetryingFollowUps || isContinuingWithoutFollowUps) {
      return
    }
    setIsRetryingFollowUps(true)
    try {
      const current = draftRef.current
      const baselineQuestions = buildBasicQuestions({
        ideaText: current.ideaText,
        answers: current.answers,
      })
      const fingerprint = computeFollowUpSourceFingerprint({
        ideaText: current.ideaText,
        baselineQuestions,
        answers: current.answers,
      })
      const pending = current.followUpGeneration
      if (pending && pending.sourceFingerprint === fingerprint) {
        await resumeFollowUpOperation(pending.operationId, current, true)
        return
      }
      await startNewFollowUpGeneration(current)
    } finally {
      if (mountedRef.current) {
        setIsRetryingFollowUps(false)
      }
    }
  }

  const handleContinueWithoutFollowUps = async () => {
    if (isRetryingFollowUps || isContinuingWithoutFollowUps) {
      return
    }
    setIsContinuingWithoutFollowUps(true)
    try {
      followUpTokenRef.current += 1
      followUpPollControllerRef.current?.abort()
      const current = draftRef.current
      const baselineQuestions = buildBasicQuestions({
        ideaText: current.ideaText,
        answers: current.answers,
      })
      const fingerprint = computeFollowUpSourceFingerprint({
        ideaText: current.ideaText,
        baselineQuestions,
        answers: current.answers,
      })
      const nextDraft: DiscoveryDraft = {
        ...current,
        sequenceVersion: DISCOVERY_SEQUENCE_VERSION,
        phase: 'follow-up',
        currentSection: 'details',
        questions: [],
        currentQuestionIndex: 0,
        viewMode: 'review',
        followUpGeneration: null,
        followUpSourceFingerprint: fingerprint,
        followUpDecision: 'continued-without-follow-ups',
        updatedAt: new Date().toISOString(),
      }
      const saved = await persistDraft(nextDraft)
      if (!saved) {
        return
      }
      setDirection('forward')
      commitDraftState(nextDraft)
      setFollowUpError(null)
      setFollowUpStatus('idle')
    } finally {
      if (mountedRef.current) {
        setIsContinuingWithoutFollowUps(false)
      }
    }
  }

  const handleSaveAndExit = async () => {
    if (isReference) {
      return
    }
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

  const baselineQuestions = useMemo(
    () =>
      buildDefaultDiscoveryQuestions({
        ideaText: draft.ideaText,
        answers: draft.answers,
        platform: projectPlatform,
      }),
    [draft.ideaText, draft.answers, projectPlatform],
  )
  const phase: DiscoveryPhase = draft.phase ?? 'basic'
  const phaseQuestions = useMemo(
    () =>
      getPhaseQuestions({
        phase,
        baselineQuestions,
        followUpQuestions: draft.questions,
      }),
    [phase, baselineQuestions, draft.questions],
  )
  const questionSequence = useMemo(
    () => [...baselineQuestions, ...draft.questions],
    [baselineQuestions, draft.questions],
  )
  const activeQuestionIndex = clampQuestionIndex(draft.currentQuestionIndex, phaseQuestions.length)
  const activeQuestion = phaseQuestions[activeQuestionIndex] ?? phaseQuestions[0]
  // Reference mode always presents the confirmed answers through the original review UI.
  const displayViewMode = isReference ? 'review' : draft.viewMode
  const isFollowUpGenerating = followUpStatus === 'generating'
  const isFollowUpError = followUpStatus === 'error'
  const showLoadingState = isFollowUpGenerating && showFollowUpLoading && !isReference
  const followUpLoadingLabel =
    followUpProgress.stage === 'generating'
      ? 'Generating questions'
      : followUpProgress.stage === 'reviewing'
        ? 'Reviewing your questions'
        : 'Preparing your questions'
  const followUpLoadingDetail =
    followUpProgress.stage === 'generating' && followUpProgress.count > 0
      ? `${followUpProgress.count} ready`
      : null
  const sectionLabel = DISCOVERY_PHASE_LABELS[phase]
  const finalActionLabel = phase === 'basic' ? 'Next' : 'Review answers'

  useEffect(() => {
    // Bulk recommendation advances the active question itself; only navigation
    // outside an active bulk operation invalidates a pending recommendation.
    if (!bulkRecommendationControllerRef.current) {
      recommendationRequestRef.current += 1
    }
  }, [activeQuestion?.id])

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
        !showLoadingState && !isFollowUpError && displayViewMode === 'review'
          ? 'justify-start'
          : 'justify-center'
      }
    >
      {showResumedBanner && !showLoadingState && !isFollowUpError && !isReference ? (
        <div
          className={displayViewMode === 'review' ? 'w-full max-w-[800px]' : 'w-full max-w-[700px]'}
        >
          <ResumedDraftBanner onDismiss={() => setShowResumedBanner(false)} />
        </div>
      ) : null}

      {isOffline && !showLoadingState && !isFollowUpError && !isReference ? (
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

      {showLoadingState ? (
        <GenerationState label={followUpLoadingLabel} detail={followUpLoadingDetail} />
      ) : null}

      {isFollowUpError && !isReference ? (
        <FollowUpErrorState
          isRetrying={isRetryingFollowUps}
          isContinuing={isContinuingWithoutFollowUps}
          detail={followUpError}
          onRetry={() => {
            void handleRetryFollowUps()
          }}
          onContinueWithoutFollowUps={() => {
            void handleContinueWithoutFollowUps()
          }}
        />
      ) : null}

      {!showLoadingState &&
      !isFollowUpError &&
      displayViewMode === 'questions' &&
      activeQuestion ? (
        <QuestionRenderer
          question={activeQuestion}
          sectionLabel={sectionLabel}
          questionIndex={activeQuestionIndex}
          totalQuestions={phaseQuestions.length}
          finalActionLabel={finalActionLabel}
          answer={draft.answers[activeQuestion.id]}
          direction={direction}
          hasSaveError={saveState === 'error' && !isOffline}
          isAdvancing={saveDraftMutation.isPending || isPreparingQuestion || isFollowUpGenerating}
          isRecommending={isRecommending}
          isRecommendingAll={isRecommendingAll}
          recommendAllProgress={recommendAllProgress}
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

      {!showLoadingState && !isFollowUpError && displayViewMode === 'review' ? (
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
            const current = draftRef.current
            const baseline = buildBasicQuestions({
              ideaText: current.ideaText,
              answers: current.answers,
            })
            const hasFollowUps = current.questions.length > 0
            const nextDraft: DiscoveryDraft = hasFollowUps
              ? {
                  ...current,
                  sequenceVersion: DISCOVERY_SEQUENCE_VERSION,
                  phase: 'follow-up',
                  currentSection: 'details',
                  currentQuestionIndex: current.questions.length - 1,
                  viewMode: 'questions',
                }
              : {
                  ...current,
                  sequenceVersion: DISCOVERY_SEQUENCE_VERSION,
                  phase: 'basic',
                  currentSection: 'basics',
                  currentQuestionIndex: baseline.length - 1,
                  viewMode: 'questions',
                }
            draftRef.current = nextDraft
            setDraft(nextDraft)
            void persistDraft(nextDraft)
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
