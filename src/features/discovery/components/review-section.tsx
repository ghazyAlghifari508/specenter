import { AlertCircle, ArrowLeft, ArrowRight, Pencil } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { cn } from '@/lib/cn'
import {
  createEmptyAnswer,
  formatDiscoveryAnswerForReview,
  isAnswerProvided,
  type DiscoveryAnswer,
  type DiscoveryDraft,
  type DiscoveryQuestion,
} from '@/schemas/discovery'
import { AddFeatureField, OtherOptionField } from './custom-answer'

export interface ReviewSectionProps {
  draft: DiscoveryDraft
  reconciledChangedIds?: string[]
  isCompleting?: boolean
  onSaveAnswer: (questionId: string, nextAnswer: DiscoveryAnswer) => void
  onRequestUpdateIdea: (nextIdeaText: string) => void
  onOpenQuestionPicker: (questionIndex: number) => void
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

  const toggleOption = (optionId: string) => {
    if (question.type === 'single-choice') {
      setLocalAnswer((prev) => ({
        ...prev,
        selectedIds: [optionId],
        otherSelected: false,
        uncertain: false,
      }))
      return
    }
    setLocalAnswer((prev) => {
      const exists = prev.selectedIds.includes(optionId)
      return {
        ...prev,
        selectedIds: exists
          ? prev.selectedIds.filter((id) => id !== optionId)
          : [...prev.selectedIds, optionId],
        uncertain: false,
      }
    })
  }

  return (
    <div className="mt-3 space-y-3 border-t border-border/70 pt-3">
      {question.type === 'free-text' ? (
        <textarea
          rows={4}
          aria-label={question.prompt}
          value={localAnswer.freeText}
          onChange={(event) =>
            setLocalAnswer((prev) => ({
              ...prev,
              freeText: event.target.value,
              optionalDeclined: false,
              uncertain: false,
            }))
          }
          placeholder={question.placeholder ?? 'Add details...'}
          className="w-full rounded-[8px] border border-border bg-background p-2.5 text-[14px] text-foreground placeholder:text-foreground-muted focus:border-accent focus:outline-none"
        />
      ) : (
        <div className="space-y-2">
          {question.options.map((option) => {
            const selected = localAnswer.selectedIds.includes(option.id)
            return (
              <label
                key={option.id}
                className={cn(
                  'flex cursor-pointer items-center gap-2.5 rounded-[8px] border px-3 py-2 text-[13px]',
                  selected
                    ? 'border-accent bg-accent-subtle/40 text-foreground dark:bg-[#0D2C36]/40'
                    : 'border-border bg-background text-foreground-secondary',
                )}
              >
                {question.type === 'single-choice' ? (
                  <input
                    type="radio"
                    name={`inline-${question.id}`}
                    checked={selected}
                    onChange={() => toggleOption(option.id)}
                    className="accent-cyan-500"
                  />
                ) : (
                  <Checkbox checked={selected} onCheckedChange={() => toggleOption(option.id)} />
                )}
                <span>{option.label}</span>
              </label>
            )
          })}

          {question.allowAddFeature ? (
            <AddFeatureField
              customItems={localAnswer.customItems}
              onAddFeature={(feature) =>
                setLocalAnswer((prev) => ({
                  ...prev,
                  customItems: [...prev.customItems, feature],
                  uncertain: false,
                }))
              }
              onRemoveFeature={(index) =>
                setLocalAnswer((prev) => ({
                  ...prev,
                  customItems: prev.customItems.filter((_, idx) => idx !== index),
                  uncertain: false,
                }))
              }
            />
          ) : null}

          {question.allowOther ? (
            <OtherOptionField
              expanded={localAnswer.otherSelected}
              value={localAnswer.otherText}
              onToggleExpand={() =>
                setLocalAnswer((prev) => ({
                  ...prev,
                  selectedIds:
                    question.type === 'single-choice' && !prev.otherSelected
                      ? []
                      : prev.selectedIds,
                  otherSelected: !prev.otherSelected,
                  uncertain: false,
                }))
              }
              onChangeValue={(nextText) =>
                setLocalAnswer((prev) => ({
                  ...prev,
                  otherSelected: true,
                  otherText: nextText,
                  uncertain: false,
                }))
              }
            />
          ) : null}

          {question.allowNotSureYet ? (
            <button
              type="button"
              onClick={() =>
                setLocalAnswer({
                  ...createEmptyAnswer(question.id),
                  uncertain: true,
                })
              }
              className={cn(
                'rounded-[8px] border px-3 py-1.5 text-[12px] font-medium',
                localAnswer.uncertain
                  ? 'border-accent bg-accent-subtle text-accent-foreground'
                  : 'border-border text-foreground-secondary hover:text-foreground',
              )}
            >
              Not sure yet
            </button>
          ) : null}
        </div>
      )}

      <div className="flex items-center justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          type="button"
          variant="primary"
          size="sm"
          disabled={question.required && !isAnswerProvided(question, localAnswer)}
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
  onSaveAnswer,
  onRequestUpdateIdea,
  onOpenQuestionPicker,
  onBackToQuestions,
  onConfirmDiscovery,
}: ReviewSectionProps) {
  const [editingSectionId, setEditingSectionId] = useState<'idea' | string | null>(null)
  const [ideaDraftText, setIdeaDraftText] = useState(draft.ideaText)
  const [validationError, setValidationError] = useState<string | null>(null)

  const changedSet = new Set(reconciledChangedIds)
  const missingRequiredQuestions = draft.questions.filter(
    (question) => question.required && !isAnswerProvided(question, draft.answers[question.id]),
  )

  const handleConfirmClick = () => {
    if (missingRequiredQuestions.length > 0) {
      setValidationError(
        `Complete ${missingRequiredQuestions[0]!.sectionTitle} before choosing a tech stack.`,
      )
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
                {editingSectionId === 'idea' ? (
                  <span className="rounded-full bg-accent-subtle px-2 py-0.5 text-[11px] font-medium text-accent-foreground dark:bg-[#0D2C36] dark:text-[#67D8F7]">
                    Editing
                  </span>
                ) : null}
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

        {/* Q&A review cards */}
        {draft.questions.map((question, index) => {
          const answer = draft.answers[question.id] ?? createEmptyAnswer(question.id)
          const isMissing = question.required && !isAnswerProvided(question, answer)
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
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-[12px] font-medium uppercase tracking-[0.04em] text-foreground-muted">
                      {question.sectionTitle}
                    </h2>
                    {isEditing ? (
                      <span className="rounded-full bg-accent-subtle px-2 py-0.5 text-[11px] font-medium text-accent-foreground dark:bg-[#0D2C36] dark:text-[#67D8F7]">
                        Editing
                      </span>
                    ) : isMissing ? (
                      <span className="rounded-full bg-red-500/15 px-2 py-0.5 text-[11px] font-medium text-red-700 dark:text-red-300">
                        Needs answer
                      </span>
                    ) : changedSet.has(question.id) ? (
                      <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                        Updated
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 text-[13px] text-foreground-secondary">{question.prompt}</p>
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

                {!isEditing ? (
                  <div className="flex shrink-0 items-center gap-1">
                    {question.presentation === 'illustrated' ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-[12px] text-foreground-muted"
                        onClick={() => onOpenQuestionPicker(index)}
                      >
                        Picker
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 gap-1 px-2 text-[12px]"
                      aria-label={`Edit ${question.sectionTitle}`}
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

      <div className="mt-8 flex items-center justify-between gap-3 border-t border-border/70 pt-5">
        <Button type="button" variant="secondary" onClick={onBackToQuestions}>
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          <span>Back</span>
        </Button>

        <Button
          type="button"
          variant="primary"
          disabled={isCompleting}
          onClick={handleConfirmClick}
        >
          <span>{isCompleting ? 'Saving...' : 'Choose tech stack'}</span>
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Button>
      </div>
    </section>
  )
}
