import { AlertCircle, ArrowLeft, ArrowRight, Pencil } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/cn'
import { detectDiscoveryConflicts } from '@/features/discovery/content/discovery-fixtures'
import { getDiscoveryQuestionIcon } from '@/features/discovery/domain/discovery-icons'
import {
  buildProjectBriefFromConfirmed,
  buildProjectBriefFromDraft,
  resolveConfirmedBriefQuestions,
  type ProjectBriefDecision,
  type ProjectBriefModel,
} from '@/features/discovery/domain/project-brief'
import {
  canAdvanceQuestion,
  createEmptyAnswer,
  formatDiscoveryAnswerForReview,
  type ConfirmedDiscoveryContext,
  type DiscoveryAnswer,
  type DiscoveryDraft,
  type DiscoveryQuestion,
} from '@/schemas/discovery'
import { AnswerOptionList, UncertaintyAnswerControl } from './answer-option-list'

export interface ReviewSectionProps {
  draft: DiscoveryDraft
  /** Unified Discovery sequence, baseline questions first. */
  questions: DiscoveryQuestion[]
  reconciledChangedIds?: string[]
  isCompleting?: boolean
  /** Read-only reference mode: keeps the original presentation but blocks every mutation. */
  readOnly?: boolean
  /**
   * Persisted confirmed Discovery context. In read-only reference mode the
   * brief and All answers are derived from it alone, never from newer
   * unconfirmed draft answers.
   */
  confirmedContext?: ConfirmedDiscoveryContext | null
  onSaveAnswer: (questionId: string, nextAnswer: DiscoveryAnswer) => void
  onResolveConflict: (conflictId: string) => void
  onBackToQuestions: () => void
  onConfirmDiscovery: () => void
}

/** Temporary UI state only; both presentations read the same canonical answers. */
type ReviewPresentation = 'brief' | 'all'
const PRESENTATION_TABS: Array<{ id: ReviewPresentation; label: string }> = [
  { id: 'brief', label: 'Brief' },
  { id: 'all', label: 'All answers' },
]

function InlineAnswerEditor({
  question,
  initialAnswer,
  onCancel,
  onSave,
}: {
  question: DiscoveryQuestion
  initialAnswer: DiscoveryAnswer
  onCancel: () => void
  onSave: (nextAnswer: DiscoveryAnswer) => void
}) {
  const [localAnswer, setLocalAnswer] = useState<DiscoveryAnswer>(() => ({
    ...initialAnswer,
    selectedIds: [...initialAnswer.selectedIds],
    customItems: [...initialAnswer.customItems],
  }))

  return (
    <div className="mt-3 space-y-3 border-t border-border/70 pt-3">
      <div className="space-y-3">
        <AnswerOptionList question={question} answer={localAnswer} onChange={setLocalAnswer} />
        <UncertaintyAnswerControl
          question={question}
          answer={localAnswer}
          onChange={setLocalAnswer}
        />
      </div>

      <div className="flex items-center justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          type="button"
          variant="primary"
          size="sm"
          disabled={!canAdvanceQuestion(question, localAnswer)}
          onClick={() => onSave(localAnswer)}
        >
          Save
        </Button>
      </div>
    </div>
  )
}

function BriefDecisionValues({ decision }: { decision: ProjectBriefDecision }) {
  if (decision.state === 'uncertain') {
    return <p className="mt-1 text-[14px] text-foreground-secondary">Not decided yet</p>
  }

  if (decision.values.length > 1) {
    return (
      <ul className="mt-1 space-y-0.5 text-[14px] leading-[1.6] text-foreground">
        {decision.values.map((value, index) => (
          <li key={`${value}-${index}`} className="break-words">
            {value}
          </li>
        ))}
      </ul>
    )
  }

  if (decision.values.length === 1) {
    return (
      <>
        <p className="mt-1 whitespace-pre-line break-words text-[14px] leading-[1.6] text-foreground">
          {decision.values[0]}
        </p>
        {decision.state === 'recommended-unconfirmed' ? (
          <p className="mt-1 text-[12px] text-foreground-muted">
            Recommended answer — not yet confirmed
          </p>
        ) : null}
      </>
    )
  }

  return (
    <p
      className={cn(
        'mt-1 text-[14px] leading-[1.6]',
        decision.state === 'missing-required'
          ? 'text-red-600 dark:text-red-400'
          : 'text-foreground-secondary',
      )}
    >
      {decision.displayValue}
      {decision.state === 'recommended-unconfirmed' ? ' — recommended, not yet confirmed' : null}
    </p>
  )
}

function BriefDecisionRow({
  decision,
  readOnly,
  onEdit,
}: {
  decision: ProjectBriefDecision
  readOnly: boolean
  onEdit: (questionId: string) => void
}) {
  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
          <p className="text-[12px] font-medium uppercase tracking-[0.04em] text-foreground-muted">
            {decision.label}
          </p>
          {decision.changed ? (
            <span className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
              Updated
            </span>
          ) : null}
        </div>
        {!readOnly ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 shrink-0 gap-1 px-2 text-[12px]"
            data-brief-edit={decision.sourceQuestionId}
            aria-label={`Edit ${decision.label} answer`}
            onClick={() => onEdit(decision.sourceQuestionId)}
          >
            <Pencil className="size-3" aria-hidden="true" />
            <span>Edit</span>
          </Button>
        ) : null}
      </div>
      <BriefDecisionValues decision={decision} />
    </div>
  )
}

export function ReviewSection({
  draft,
  questions,
  reconciledChangedIds = [],
  isCompleting = false,
  readOnly = false,
  confirmedContext = null,
  onSaveAnswer,
  onResolveConflict,
  onBackToQuestions,
  onConfirmDiscovery,
}: ReviewSectionProps) {
  const [presentation, setPresentation] = useState<ReviewPresentation>('brief')
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null)
  const [editingOrigin, setEditingOrigin] = useState<ReviewPresentation | null>(null)
  const [validationError, setValidationError] = useState<string | null>(null)
  const [ideaExpanded, setIdeaExpanded] = useState(false)
  const rootRef = useRef<HTMLElement | null>(null)
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([])
  const pendingScrollQuestionIdRef = useRef<string | null>(null)
  const returnFocusQuestionIdRef = useRef<string | null>(null)

  const isConfirmedReference = readOnly && confirmedContext !== null

  const displayQuestions = useMemo(() => {
    if (!isConfirmedReference) {
      return questions
    }
    return resolveConfirmedBriefQuestions(confirmedContext, questions)
  }, [confirmedContext, isConfirmedReference, questions])

  const displayAnswers = useMemo(() => {
    if (!isConfirmedReference) {
      return draft.answers
    }
    return Object.fromEntries(
      confirmedContext.items.map((item) => [item.questionId, item.rawAnswer]),
    )
  }, [confirmedContext, draft.answers, isConfirmedReference])

  const brief: ProjectBriefModel = useMemo(() => {
    if (isConfirmedReference) {
      return buildProjectBriefFromConfirmed({
        confirmed: confirmedContext,
        questions,
        reconciledChangedIds,
      })
    }
    const model = buildProjectBriefFromDraft({
      questions,
      answers: draft.answers,
      projectName: draft.inferredName,
      ideaText: draft.ideaText,
      analysisSummary: draft.analysisSummary,
      reconciledChangedIds,
    })
    // Legacy reference fallback: saved draft answers are not confirmed decisions.
    return readOnly ? { ...model, sourceKind: 'draft-fallback' as const } : model
  }, [
    confirmedContext,
    draft.analysisSummary,
    draft.answers,
    draft.ideaText,
    draft.inferredName,
    isConfirmedReference,
    questions,
    readOnly,
    reconciledChangedIds,
  ])

  const changedSet = new Set(reconciledChangedIds)
  const resolvedConflictIds = isConfirmedReference
    ? (confirmedContext.resolvedConflictIds ?? draft.resolvedConflictIds ?? [])
    : (draft.resolvedConflictIds ?? [])
  const unresolvedConflicts = detectDiscoveryConflicts({
    ideaText: brief.ideaText,
    questions: displayQuestions,
    answers: displayAnswers,
  }).filter((conflict) => !resolvedConflictIds.includes(conflict.id))
  const missingRequiredQuestions = displayQuestions.filter(
    (question) => question.required && !canAdvanceQuestion(question, displayAnswers[question.id]),
  )

  const confirmedItemById = useMemo(
    () => new Map((confirmedContext?.items ?? []).map((item) => [item.questionId, item] as const)),
    [confirmedContext],
  )
  const liveQuestionIds = useMemo(
    () => new Set(questions.map((question) => question.id)),
    [questions],
  )

  const findQuestionCard = (questionId: string) =>
    rootRef.current?.querySelector<HTMLElement>(`[data-review-question-id="${questionId}"]`)

  useEffect(() => {
    const pendingId = pendingScrollQuestionIdRef.current
    if (presentation !== 'all' || !pendingId || editingQuestionId !== pendingId) {
      return
    }
    pendingScrollQuestionIdRef.current = null
    const card = findQuestionCard(pendingId)
    if (!card) {
      return
    }
    if (typeof card.scrollIntoView === 'function') {
      card.scrollIntoView({ block: 'center' })
    }
    card.focus({ preventScroll: true })
  }, [presentation, editingQuestionId])

  useEffect(() => {
    const returnId = returnFocusQuestionIdRef.current
    if (presentation !== 'brief' || !returnId) {
      return
    }
    returnFocusQuestionIdRef.current = null
    rootRef.current
      ?.querySelector<HTMLButtonElement>(`[data-brief-edit="${returnId}"]`)
      ?.focus({ preventScroll: true })
  }, [presentation])

  const openSourceEditor = (questionId: string, origin: ReviewPresentation) => {
    setValidationError(null)
    setEditingOrigin(origin)
    setEditingQuestionId(questionId)
    pendingScrollQuestionIdRef.current = questionId
    setPresentation('all')
  }

  const closeEditor = () => {
    if (editingOrigin === 'brief' && editingQuestionId) {
      returnFocusQuestionIdRef.current = editingQuestionId
    }
    const origin = editingOrigin
    setEditingQuestionId(null)
    setEditingOrigin(null)
    if (origin === 'brief') {
      setPresentation('brief')
    }
  }

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (
      event.key !== 'ArrowRight' &&
      event.key !== 'ArrowLeft' &&
      event.key !== 'Home' &&
      event.key !== 'End'
    ) {
      return
    }
    event.preventDefault()
    const nextIndex =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? PRESENTATION_TABS.length - 1
          : (index + (event.key === 'ArrowRight' ? 1 : -1) + PRESENTATION_TABS.length) %
            PRESENTATION_TABS.length
    const next = PRESENTATION_TABS[nextIndex]
    if (!next || editingQuestionId !== null) {
      return
    }
    setPresentation(next.id)
    tabRefs.current[nextIndex]?.focus()
  }

  const handleConfirmClick = () => {
    if (readOnly) {
      return
    }
    if (editingQuestionId !== null) {
      setValidationError('Save or cancel your current answer edit before continuing.')
      pendingScrollQuestionIdRef.current = editingQuestionId
      setPresentation('all')
      return
    }
    if (missingRequiredQuestions.length > 0) {
      setValidationError('Complete the remaining required answers before choosing a tech stack.')
      const firstMissing = missingRequiredQuestions[0]!
      setEditingOrigin('all')
      setEditingQuestionId(firstMissing.id)
      pendingScrollQuestionIdRef.current = firstMissing.id
      setPresentation('all')
      return
    }
    if (unresolvedConflicts.length > 0) {
      setValidationError('Confirm the updated requirement or revise the answer before continuing.')
      return
    }
    setValidationError(null)
    onConfirmDiscovery()
  }

  return (
    <section
      ref={rootRef}
      aria-labelledby="review-answers-heading"
      className="w-full max-w-[800px]"
    >
      <div>
        <h1
          id="review-answers-heading"
          className="text-[24px] font-medium tracking-[-0.025em] text-foreground sm:text-[26px]"
        >
          Project brief
        </h1>
        <p className="mt-1.5 text-[14px] text-foreground-secondary">
          Review your product decisions before choosing a tech stack.
        </p>
      </div>

      <div
        role="tablist"
        aria-label="Review presentation"
        className="mt-5 inline-flex gap-1 rounded-[10px] border border-border bg-surface p-1 dark:bg-[#1C1C1C]"
      >
        {PRESENTATION_TABS.map((tab, index) => {
          const isActive = presentation === tab.id
          return (
            <button
              key={tab.id}
              ref={(element) => {
                tabRefs.current[index] = element
              }}
              type="button"
              role="tab"
              id={`review-tab-${tab.id}`}
              aria-selected={isActive}
              aria-controls={`review-panel-${tab.id}`}
              tabIndex={isActive ? 0 : -1}
              disabled={editingQuestionId !== null}
              onClick={() => setPresentation(tab.id)}
              onKeyDown={(event) => handleTabKeyDown(event, index)}
              className={cn(
                'rounded-[7px] px-3.5 py-1.5 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-50',
                isActive
                  ? 'border border-foreground-muted/50 bg-surface-subtle text-foreground'
                  : 'border border-transparent text-foreground-secondary hover:text-foreground',
              )}
            >
              {tab.label}
            </button>
          )
        })}
      </div>

      {brief.sourceKind === 'draft-fallback' ? (
        <div
          role="status"
          className="mt-4 flex items-start gap-2.5 rounded-[10px] border border-accent/40 bg-accent-subtle/40 px-3.5 py-2.5 text-[13px] text-foreground dark:bg-[#0D2C36]/40"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
          <span>
            No confirmed Discovery decisions were found for this project. Showing saved draft
            answers.
          </span>
        </div>
      ) : null}

      {reconciledChangedIds.length > 0 ? (
        <div
          role="status"
          className="mt-4 flex items-start gap-2.5 rounded-[10px] border border-accent/40 bg-accent-subtle/40 px-3.5 py-2.5 text-[13px] text-foreground dark:bg-[#0D2C36]/40"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
          <span>Some answers changed related requirements, so those questions were updated.</span>
        </div>
      ) : null}

      {unresolvedConflicts.map((conflict) => (
        <div
          key={conflict.id}
          role="alert"
          className="mt-4 space-y-2 rounded-[10px] border border-border bg-surface-subtle px-3.5 py-3 text-[13px] text-foreground"
        >
          <p>
            {conflict.originalRequirement} {conflict.currentRequirement} Continue with the updated
            requirement?
          </p>
          {readOnly ? null : (
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => openSourceEditor(conflict.questionId, 'all')}
              >
                Edit answer
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  onResolveConflict(conflict.id)
                  setValidationError(null)
                }}
              >
                Continue with updated requirement
              </Button>
            </div>
          )}
        </div>
      ))}

      {validationError ? (
        <div
          role="alert"
          className="mt-4 flex items-center gap-2 rounded-[10px] border border-red-500/35 bg-red-500/10 px-3.5 py-2.5 text-[13px] text-red-700 dark:text-red-300"
        >
          <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
          <span>{validationError}</span>
        </div>
      ) : null}

      {presentation === 'brief' ? (
        <div
          role="tabpanel"
          id="review-panel-brief"
          aria-labelledby="review-tab-brief"
          className="mt-2"
        >
          <div className="mt-4">
            <p className="text-[24px] font-semibold leading-tight tracking-[-0.02em] text-foreground">
              {brief.projectName}
            </p>
            {brief.overview ? (
              <div className="mt-2 max-w-[640px]">
                <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-foreground-muted">
                  Analysis-derived overview
                </p>
                <p className="mt-1 text-[14px] leading-[1.6] text-foreground-secondary">
                  {brief.overview}
                </p>
              </div>
            ) : null}
          </div>

          <div className="mt-2 divide-y divide-border/70 border-t border-border/70">
            {brief.sections.map((briefSection) => (
              <section
                key={briefSection.id}
                aria-labelledby={`brief-section-${briefSection.id}`}
                className="py-6"
              >
                <h2
                  id={`brief-section-${briefSection.id}`}
                  className="text-[15px] font-semibold text-foreground"
                >
                  {briefSection.title}
                </h2>
                {briefSection.groups.map((group) => (
                  <div key={group.id} className={group.title ? 'mt-4' : 'mt-3'}>
                    {group.title ? (
                      <h3 className="text-[13px] font-semibold text-foreground-secondary">
                        {group.title}
                      </h3>
                    ) : null}
                    <div className={cn('space-y-4', group.title ? 'mt-3' : '')}>
                      {group.decisions.map((decision) => (
                        <BriefDecisionRow
                          key={`${decision.sourceQuestionId}:${decision.label}`}
                          decision={decision}
                          readOnly={readOnly}
                          onEdit={(questionId) => openSourceEditor(questionId, 'brief')}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </section>
            ))}
          </div>

          <div className="border-t border-border/70 pt-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-[15px] font-semibold text-foreground">Original project idea</h2>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-expanded={ideaExpanded}
                aria-controls="brief-original-idea"
                onClick={() => setIdeaExpanded((expanded) => !expanded)}
              >
                {ideaExpanded ? 'Collapse' : 'Expand'}
              </Button>
            </div>
            {ideaExpanded ? (
              <p
                id="brief-original-idea"
                className="mt-2 whitespace-pre-line text-[14px] leading-[1.6] text-foreground-secondary"
              >
                {brief.ideaText}
              </p>
            ) : null}
          </div>
        </div>
      ) : (
        <div
          role="tabpanel"
          id="review-panel-all"
          aria-labelledby="review-tab-all"
          className="mt-6"
        >
          {/* Project idea card — the original idea is read-only inside Discovery (§7). */}
          <article className="rounded-[12px] border border-border bg-surface p-4 dark:bg-[#1C1C1C]">
            <h2 className="text-[12px] font-medium uppercase tracking-[0.04em] text-foreground-muted">
              Project idea
            </h2>
            <p className="mt-1.5 whitespace-pre-line text-[14px] leading-[1.6] text-foreground">
              {brief.ideaText}
            </p>
          </article>

          {/* One continuous Discovery answers section (§8). */}
          <section aria-labelledby="review-discovery-answers-heading" className="mt-6">
            <h2
              id="review-discovery-answers-heading"
              className="mb-2 px-1 text-[13px] font-semibold text-foreground-secondary"
            >
              Discovery answers
            </h2>
            <div className="space-y-3">
              {displayQuestions.map((question) => {
                const QuestionIcon = getDiscoveryQuestionIcon(question)
                const answer = displayAnswers[question.id] ?? createEmptyAnswer(question.id)
                const isMissing = question.required && !canAdvanceQuestion(question, answer)
                const isEditing = editingQuestionId === question.id
                const needsAttention = isMissing || changedSet.has(question.id)
                const confirmedItem = isConfirmedReference
                  ? confirmedItemById.get(question.id)
                  : undefined
                const answerText =
                  confirmedItem && !liveQuestionIds.has(question.id)
                    ? confirmedItem.displayValue
                    : formatDiscoveryAnswerForReview(question, answer)

                return (
                  <article
                    key={question.id}
                    tabIndex={-1}
                    data-review-question-id={question.id}
                    className={cn(
                      'rounded-[12px] border bg-surface p-4 outline-none focus-visible:ring-2 focus-visible:ring-accent dark:bg-[#1C1C1C]',
                      isMissing
                        ? 'border-red-500/45'
                        : needsAttention
                          ? 'border-accent/50'
                          : 'border-border',
                    )}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        <QuestionIcon
                          className="mt-0.5 size-5 shrink-0 text-foreground-muted"
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            {/^project (basics|details)$/i.test(question.sectionTitle) ? null : (
                              <h3 className="text-[12px] font-medium uppercase tracking-[0.04em] text-foreground-muted">
                                {question.sectionTitle}
                              </h3>
                            )}
                            {isMissing ? (
                              <span className="rounded-full bg-red-500/15 px-2 py-0.5 text-[11px] font-medium text-red-700 dark:text-red-300">
                                Needs answer
                              </span>
                            ) : changedSet.has(question.id) ? (
                              <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                                Updated
                              </span>
                            ) : null}
                          </div>
                          <p className="mt-1 text-[13px] text-foreground-secondary">
                            {question.prompt}
                          </p>
                          {!isEditing ? (
                            <p
                              className={cn(
                                'mt-1.5 text-[14px] font-medium',
                                isMissing ? 'text-red-600 dark:text-red-400' : 'text-foreground',
                              )}
                            >
                              {answerText}
                            </p>
                          ) : null}
                        </div>
                      </div>

                      {!isEditing && !readOnly ? (
                        <div className="flex shrink-0 items-center gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-7 gap-1 px-2 text-[12px]"
                            aria-label={`Edit ${question.prompt}`}
                            onClick={() => openSourceEditor(question.id, 'all')}
                          >
                            <Pencil className="size-3" aria-hidden="true" />
                            <span>Edit</span>
                          </Button>
                        </div>
                      ) : null}
                    </div>

                    {isEditing ? (
                      <InlineAnswerEditor
                        question={question}
                        initialAnswer={answer}
                        onCancel={closeEditor}
                        onSave={(nextAnswer) => {
                          onSaveAnswer(question.id, nextAnswer)
                          setValidationError(null)
                          closeEditor()
                        }}
                      />
                    ) : null}
                  </article>
                )
              })}
            </div>
          </section>
        </div>
      )}

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-5">
        <Button
          type="button"
          variant="secondary"
          disabled={readOnly || editingQuestionId !== null}
          onClick={onBackToQuestions}
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          <span>Back to questions</span>
        </Button>

        <Button
          type="button"
          variant="primary"
          disabled={isCompleting || readOnly}
          onClick={handleConfirmClick}
        >
          <span>{isCompleting ? 'Saving...' : 'Continue to tech stack'}</span>
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Button>
      </div>
    </section>
  )
}
