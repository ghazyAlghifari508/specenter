import { AlertCircle, ArrowLeft, ArrowRight, Pencil } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/cn'
import {
  buildContextualDefaultQuestions,
  detectDiscoveryConflicts,
} from '@/features/discovery/content/discovery-fixtures'
import { getDiscoveryQuestionIcon } from '@/features/discovery/domain/discovery-icons'
import {
  canAdvanceQuestion,
  createEmptyAnswer,
  formatDiscoveryAnswerForReview,
  type DiscoveryAnswer,
  type DiscoveryDraft,
  type DiscoveryQuestion,
} from '@/schemas/discovery'
import { AnswerOptionList, UncertaintyAnswerControl } from './answer-option-list'

export interface ReviewSectionProps {
  draft: DiscoveryDraft
  reconciledChangedIds?: string[]
  isCompleting?: boolean
  /** Read-only reference mode: keeps the original presentation but blocks every mutation. */
  readOnly?: boolean
  onSaveAnswer: (questionId: string, nextAnswer: DiscoveryAnswer) => void
  onResolveConflict: (conflictId: string) => void
  onRequestUpdateIdea: (nextIdeaText: string) => void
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
  reconciledChangedIds = [],
  isCompleting = false,
  readOnly = false,
  onSaveAnswer,
  onResolveConflict,
  onRequestUpdateIdea,
  onBackToQuestions,
  onConfirmDiscovery,
}: ReviewSectionProps) {
  const [editingSectionId, setEditingSectionId] = useState<'idea' | string | null>(null)
  const [ideaDraftText, setIdeaDraftText] = useState(draft.ideaText)
  const [validationError, setValidationError] = useState<string | null>(null)

  const changedSet = new Set(reconciledChangedIds)
  const defaultQuestions = buildContextualDefaultQuestions({
    ideaText: draft.ideaText,
    answers: draft.answers,
  })
  const questionGroups = [
    { id: 'basics', title: 'Project basics', questions: defaultQuestions },
    { id: 'details', title: 'Project details', questions: draft.questions },
  ]
  const allQuestions = questionGroups.flatMap((group) => group.questions)
  const unresolvedConflicts = detectDiscoveryConflicts({
    ideaText: draft.ideaText,
    questions: allQuestions,
    answers: draft.answers,
  }).filter((conflict) => !draft.resolvedConflictIds?.includes(conflict.id))
  const missingRequiredQuestions = questionGroups
    .flatMap((group) => group.questions)
    .filter(
      (question) => question.required && !canAdvanceQuestion(question, draft.answers[question.id]),
    )

  const handleConfirmClick = () => {
    if (readOnly) {
      return
    }
    if (missingRequiredQuestions.length > 0) {
      setValidationError(
        `Complete ${missingRequiredQuestions[0]!.sectionTitle} before choosing a tech stack.`,
      )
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
    <section aria-labelledby="review-answers-heading" className="w-full max-w-[700px]">
      <div>
        <h1
          id="review-answers-heading"
          className="text-[24px] font-medium tracking-[-0.025em] text-foreground sm:text-[26px]"
        >
          Review your project details
        </h1>
        <p className="mt-1.5 text-[14px] text-foreground-secondary">
          Review or adjust your project idea and discovery answers before choosing a tech stack.
        </p>
      </div>

      {reconciledChangedIds.length > 0 ? (
        <div
          role="status"
          className="mt-4 flex items-start gap-2.5 rounded-[10px] border border-accent/40 bg-accent-subtle/40 px-3.5 py-2.5 text-[13px] text-foreground dark:bg-[#0D2C36]/40"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
          <span>
            Your project idea changed, so affected questions below were updated for review.
          </span>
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
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={readOnly}
              onClick={() => {
                setEditingSectionId(conflict.questionId)
                setValidationError(null)
              }}
            >
              Edit answer
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={readOnly}
              onClick={() => {
                onResolveConflict(conflict.id)
                setValidationError(null)
              }}
            >
              Continue with updated requirement
            </Button>
          </div>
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

      <div className="mt-6 space-y-3">
        {/* Project idea card */}
        <article className="rounded-[12px] border border-border bg-surface p-4 dark:bg-[#1C1C1C]">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-[12px] font-medium uppercase tracking-[0.04em] text-foreground-muted">
                  Project idea
                </h2>
              </div>
              {editingSectionId !== 'idea' ? (
                <p className="mt-1.5 text-[14px] leading-[1.6] text-foreground">{draft.ideaText}</p>
              ) : null}
            </div>

            {editingSectionId !== 'idea' ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 shrink-0 gap-1 px-2 text-[12px]"
                aria-label="Edit Project idea"
                disabled={readOnly}
                onClick={() => {
                  setIdeaDraftText(draft.ideaText)
                  setEditingSectionId('idea')
                }}
              >
                <Pencil className="size-3" aria-hidden="true" />
                <span>Edit</span>
              </Button>
            ) : null}
          </div>

          {editingSectionId === 'idea' ? (
            <div className="mt-3 space-y-3 border-t border-border/70 pt-3">
              <textarea
                rows={4}
                aria-label="Project idea"
                value={ideaDraftText}
                onChange={(event) => setIdeaDraftText(event.target.value)}
                className="w-full rounded-[8px] border border-border bg-background p-2.5 text-[14px] leading-[1.6] text-foreground focus:border-accent focus:outline-none"
              />
              <div className="flex items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setEditingSectionId(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={ideaDraftText.trim().length === 0}
                  onClick={() => {
                    const trimmed = ideaDraftText.trim()
                    setEditingSectionId(null)
                    if (trimmed !== draft.ideaText.trim()) {
                      onRequestUpdateIdea(trimmed)
                    }
                  }}
                >
                  Save
                </Button>
              </div>
            </div>
          ) : null}
        </article>

        {/* Q&A review cards, grouped by the two Discovery parts. */}
        {questionGroups.map((group) =>
          group.questions.length > 0 ? (
            <section key={group.id} aria-labelledby={`review-${group.id}-heading`}>
              <h2
                id={`review-${group.id}-heading`}
                className="mb-2 px-1 text-[13px] font-semibold text-foreground-secondary"
              >
                {group.title}
              </h2>
              <div className="space-y-3">
                {group.questions.map((question) => {
                  const QuestionIcon = getDiscoveryQuestionIcon(question)
                  const answer = draft.answers[question.id] ?? createEmptyAnswer(question.id)
                  const isMissing = question.required && !canAdvanceQuestion(question, answer)
                  const isEditing = editingSectionId === question.id
                  const needsAttention = isMissing || changedSet.has(question.id)

                  return (
                    <article
                      key={question.id}
                      className={cn(
                        'rounded-[12px] border bg-surface p-4 dark:bg-[#1C1C1C]',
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
                              <h2 className="text-[12px] font-medium uppercase tracking-[0.04em] text-foreground-muted">
                                {question.sectionTitle}
                              </h2>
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
                                {formatDiscoveryAnswerForReview(question, answer)}
                              </p>
                            ) : null}
                          </div>
                        </div>

                        {!isEditing ? (
                          <div className="flex shrink-0 items-center gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-7 gap-1 px-2 text-[12px]"
                              aria-label={`Edit ${question.prompt}`}
                              disabled={readOnly}
                              onClick={() => setEditingSectionId(question.id)}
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
                          onCancel={() => setEditingSectionId(null)}
                          onSave={(nextAnswer) => {
                            onSaveAnswer(question.id, nextAnswer)
                            setEditingSectionId(null)
                            setValidationError(null)
                          }}
                        />
                      ) : null}
                    </article>
                  )
                })}
              </div>
            </section>
          ) : null,
        )}
      </div>

      <div className="mt-8 flex items-center justify-between gap-3 border-t border-border/70 pt-5">
        <Button type="button" variant="secondary" disabled={readOnly} onClick={onBackToQuestions}>
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          <span>Back</span>
        </Button>

        <Button
          type="button"
          variant="primary"
          disabled={isCompleting || readOnly}
          onClick={handleConfirmClick}
        >
          <span>{isCompleting ? 'Saving...' : 'Choose tech stack'}</span>
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Button>
      </div>
    </section>
  )
}
