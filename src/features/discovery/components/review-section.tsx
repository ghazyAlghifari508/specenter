import { AlertCircle, ArrowLeft, ArrowRight, Pencil } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/cn'
import { detectDiscoveryConflicts } from '@/features/discovery/content/discovery-fixtures'
import { getDiscoveryQuestionIcon } from '@/features/discovery/domain/discovery-icons'
import { resolveConfirmedDiscoveryQuestions } from '@/features/discovery/domain/discovery-draft'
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
  /** Read-only reference mode: confirmed answers only, every mutation blocked. */
  readOnly?: boolean
  /**
   * Persisted confirmed Discovery context. In read-only reference mode the
   * answers are derived from it alone, never from newer unconfirmed draft answers.
   */
  confirmedContext?: ConfirmedDiscoveryContext | null
  onSaveAnswer: (questionId: string, nextAnswer: DiscoveryAnswer) => void
  onResolveConflict: (conflictId: string) => void
  onBackToQuestions: () => void
  onConfirmDiscovery: () => void
}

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
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null)
  const [validationError, setValidationError] = useState<string | null>(null)
  const rootRef = useRef<HTMLElement | null>(null)
  const pendingScrollQuestionIdRef = useRef<string | null>(null)
  const returnFocusQuestionIdRef = useRef<string | null>(null)

  const isConfirmedReference = readOnly && confirmedContext !== null

  const displayQuestions = useMemo(() => {
    if (!isConfirmedReference) {
      return questions
    }
    return resolveConfirmedDiscoveryQuestions(confirmedContext, questions)
  }, [confirmedContext, isConfirmedReference, questions])

  const displayAnswers = useMemo(() => {
    if (!isConfirmedReference) {
      return draft.answers
    }
    return Object.fromEntries(
      confirmedContext.items.map((item) => [item.questionId, item.rawAnswer]),
    )
  }, [confirmedContext, draft.answers, isConfirmedReference])

  const ideaText = isConfirmedReference ? confirmedContext.ideaText : draft.ideaText
  const showDraftFallbackNotice = readOnly && confirmedContext === null

  const changedSet = useMemo(() => new Set(reconciledChangedIds), [reconciledChangedIds])
  const resolvedConflictIds = isConfirmedReference
    ? (confirmedContext.resolvedConflictIds ?? draft.resolvedConflictIds ?? [])
    : (draft.resolvedConflictIds ?? [])
  const unresolvedConflicts = useMemo(
    () =>
      detectDiscoveryConflicts({
        ideaText,
        questions: displayQuestions,
        answers: displayAnswers,
      }).filter((conflict) => !resolvedConflictIds.includes(conflict.id)),
    [displayAnswers, displayQuestions, ideaText, resolvedConflictIds],
  )
  const missingRequiredQuestions = useMemo(
    () =>
      displayQuestions.filter(
        (question) =>
          question.required && !canAdvanceQuestion(question, displayAnswers[question.id]),
      ),
    [displayAnswers, displayQuestions],
  )

  const questionGroups = useMemo(() => {
    const groups: Array<{ title: string; questions: DiscoveryQuestion[] }> = []
    const byTitle = new Map<string, { title: string; questions: DiscoveryQuestion[] }>()
    for (const question of displayQuestions) {
      const title = question.sectionTitle.trim() || 'Discovery'
      let group = byTitle.get(title)
      if (!group) {
        group = { title, questions: [] }
        byTitle.set(title, group)
        groups.push(group)
      }
      group.questions.push(question)
    }
    return groups
  }, [displayQuestions])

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

  const scrollToQuestion = (questionId: string) => {
    const card = findQuestionCard(questionId)
    if (!card) {
      return
    }
    if (typeof card.scrollIntoView === 'function') {
      card.scrollIntoView({ block: 'center' })
    }
    card.focus({ preventScroll: true })
  }

  useEffect(() => {
    const pendingId = pendingScrollQuestionIdRef.current
    if (!pendingId || editingQuestionId !== pendingId) {
      return
    }
    pendingScrollQuestionIdRef.current = null
    scrollToQuestion(pendingId)
  }, [editingQuestionId])

  useEffect(() => {
    const returnId = returnFocusQuestionIdRef.current
    if (!returnId || editingQuestionId !== null) {
      return
    }
    returnFocusQuestionIdRef.current = null
    rootRef.current
      ?.querySelector<HTMLButtonElement>(`[data-edit-question-id="${returnId}"]`)
      ?.focus({ preventScroll: true })
  }, [editingQuestionId])

  const openEditor = (questionId: string) => {
    if (readOnly) {
      return
    }
    setValidationError(null)
    setEditingQuestionId(questionId)
    pendingScrollQuestionIdRef.current = questionId
    if (editingQuestionId === questionId) {
      scrollToQuestion(questionId)
    }
  }

  const closeEditor = () => {
    if (editingQuestionId) {
      returnFocusQuestionIdRef.current = editingQuestionId
    }
    setEditingQuestionId(null)
  }

  const handleConfirmClick = () => {
    if (readOnly) {
      return
    }
    if (editingQuestionId !== null) {
      setValidationError('Save or cancel your current answer edit before continuing.')
      pendingScrollQuestionIdRef.current = editingQuestionId
      scrollToQuestion(editingQuestionId)
      return
    }
    if (missingRequiredQuestions.length > 0) {
      setValidationError('Complete the remaining required answers before choosing a tech stack.')
      const firstMissing = missingRequiredQuestions[0]!
      setEditingQuestionId(firstMissing.id)
      pendingScrollQuestionIdRef.current = firstMissing.id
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
          Discovery answers
        </h1>
        <p className="mt-1.5 text-[14px] text-foreground-secondary">
          Review and edit your answers before choosing a tech stack.
        </p>
      </div>

      {showDraftFallbackNotice ? (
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
                onClick={() => openEditor(conflict.questionId)}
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

      {/* Project idea is read-only inside Discovery. */}
      <article className="mt-6 rounded-[12px] border border-border bg-surface p-4 dark:bg-[#1C1C1C]">
        <h2 className="text-[12px] font-medium uppercase tracking-[0.04em] text-foreground-muted">
          Project idea
        </h2>
        <p className="mt-1.5 whitespace-pre-line text-[14px] leading-[1.6] text-foreground">
          {ideaText}
        </p>
      </article>

      <div className="mt-7 space-y-7">
        {questionGroups.map((group) => (
          <section key={group.title} aria-label={group.title}>
            <h2 className="mb-2 px-1 text-[13px] font-semibold text-foreground-secondary">
              {group.title}
            </h2>
            <div className="space-y-3">
              {group.questions.map((question) => {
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
                          <p
                            className={cn(
                              'text-[13px] text-foreground-secondary',
                              isMissing || changedSet.has(question.id) ? 'mt-1' : '',
                            )}
                          >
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
                            data-edit-question-id={question.id}
                            aria-label={`Edit ${question.prompt}`}
                            onClick={() => openEditor(question.id)}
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
        ))}
      </div>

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
