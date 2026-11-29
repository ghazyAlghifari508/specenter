import { ArrowLeft, ArrowRight, Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { cn } from '@/lib/cn'
import {
  canAdvanceQuestion,
  createEmptyAnswer,
  type DiscoveryAnswer,
  type DiscoveryQuestion,
} from '@/schemas/discovery'
import { AddFeatureField, OtherOptionField } from './custom-answer'
import { AnswerSaveErrorBanner } from './discovery-recovery-state'
import { IllustratedChoiceVisual } from './illustrated-choice'

export interface QuestionRendererProps {
  question: DiscoveryQuestion
  questionIndex: number
  totalQuestions: number
  answer: DiscoveryAnswer | undefined
  direction: 'idle' | 'forward' | 'backward'
  editingFromReview?: boolean
  hasSaveError?: boolean
  isAdvancing?: boolean
  onChangeAnswer: (nextAnswer: DiscoveryAnswer) => void
  onBack: () => void
  onNext: () => void
  onNotSureYet?: () => void
  onNothingElse?: () => void
  onRetrySave?: () => void
}

export function QuestionRenderer({
  question,
  questionIndex,
  totalQuestions,
  answer,
  direction,
  editingFromReview = false,
  hasSaveError = false,
  isAdvancing = false,
  onChangeAnswer,
  onBack,
  onNext,
  onNotSureYet,
  onNothingElse,
  onRetrySave,
}: QuestionRendererProps) {
  const currentAnswer = answer ?? createEmptyAnswer(question.id)
  const isFirst = questionIndex === 0
  const isLast = questionIndex === totalQuestions - 1
  const canContinue = canAdvanceQuestion(question, currentAnswer) && !isAdvancing
  const progressPercent = Math.round(((questionIndex + 1) / Math.max(totalQuestions, 1)) * 100)

  const handleToggleOption = (optionId: string) => {
    if (question.type === 'single-choice') {
      onChangeAnswer({
        ...currentAnswer,
        selectedIds: [optionId],
        otherSelected: false,
        uncertain: false,
      })
      return
    }

    const exists = currentAnswer.selectedIds.includes(optionId)
    const nextSelected = exists
      ? currentAnswer.selectedIds.filter((id) => id !== optionId)
      : [...currentAnswer.selectedIds, optionId]

    onChangeAnswer({
      ...currentAnswer,
      selectedIds: nextSelected,
      uncertain: false,
    })
  }

  const handleToggleOther = () => {
    if (question.type === 'single-choice') {
      const nextExpanded = !currentAnswer.otherSelected
      onChangeAnswer({
        ...currentAnswer,
        selectedIds: nextExpanded ? [] : currentAnswer.selectedIds,
        otherSelected: nextExpanded,
        uncertain: false,
      })
      return
    }

    onChangeAnswer({
      ...currentAnswer,
      otherSelected: !currentAnswer.otherSelected,
      uncertain: false,
    })
  }

  return (
    <section
      key={`${question.id}-${questionIndex}`}
      aria-labelledby="discovery-question-heading"
      className={cn(
        'w-full max-w-[640px]',
        direction === 'forward' && 'animate-discovery-forward',
        direction === 'backward' && 'animate-discovery-backward',
      )}
    >
      {/* Question progress header */}
      <div className="mb-6">
        <div className="flex items-center justify-between text-[12px] font-medium text-foreground-muted">
          <span>
            Question {questionIndex + 1} of {totalQuestions}
          </span>
          {currentAnswer.uncertain ? (
            <span className="rounded-full bg-surface-subtle px-2 py-0.5 text-[11px] text-foreground-secondary dark:bg-[#242424]">
              Not decided yet
            </span>
          ) : null}
        </div>
        <div
          aria-hidden="true"
          className="mt-2 h-1 w-full overflow-hidden rounded-full bg-border/70"
        >
          <div
            className="h-full rounded-full bg-accent transition-[width] duration-200"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      {/* Prompt & helper */}
      <div>
        <h1
          id="discovery-question-heading"
          className="text-[22px] font-medium tracking-[-0.02em] text-foreground sm:text-[24px]"
        >
          {question.prompt}
        </h1>
        {question.helperText ? (
          <p className="mt-1.5 text-[14px] text-foreground-secondary">{question.helperText}</p>
        ) : null}
      </div>

      {/* Options / input presentation */}
      <div className="mt-6">
        {question.type === 'free-text' ? (
          <div className="rounded-[12px] border border-border bg-surface p-3 dark:bg-[#1C1C1C]">
            <label htmlFor={`question-textarea-${question.id}`} className="sr-only">
              {question.prompt}
            </label>
            <textarea
              id={`question-textarea-${question.id}`}
              rows={5}
              value={currentAnswer.freeText}
              onChange={(event) =>
                onChangeAnswer({
                  ...currentAnswer,
                  freeText: event.target.value,
                  optionalDeclined: false,
                  uncertain: false,
                })
              }
              placeholder={question.placeholder ?? 'Share any helpful details...'}
              className="min-h-[140px] w-full resize-y bg-transparent p-1 text-[14px] leading-[1.6] text-foreground placeholder:text-foreground-muted focus:outline-none"
            />
          </div>
        ) : null}

        {question.presentation === 'illustrated' && question.type !== 'free-text' ? (
          <div className="space-y-2.5">
            <div
              className="grid grid-cols-1 gap-3 sm:grid-cols-2"
              role="radiogroup"
              aria-label={question.prompt}
            >
              {question.options.map((option) => {
                const selected = currentAnswer.selectedIds.includes(option.id)
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => handleToggleOption(option.id)}
                    className={cn(
                      'flex flex-col gap-3 rounded-[12px] border p-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                      selected
                        ? 'border-accent bg-accent-subtle/40 dark:bg-[#0D2C36]/40'
                        : 'border-border bg-surface hover:border-foreground-muted/50 dark:bg-[#1C1C1C]',
                    )}
                  >
                    {option.illustration ? (
                      <IllustratedChoiceVisual variant={option.illustration} selected={selected} />
                    ) : null}
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="text-[14px] font-medium text-foreground">
                        {option.label}
                      </span>
                      <span
                        aria-hidden="true"
                        className={cn(
                          'flex size-4 shrink-0 items-center justify-center rounded-full border',
                          selected
                            ? 'border-accent bg-accent text-white dark:text-[#111111]'
                            : 'border-border-strong bg-transparent',
                        )}
                      >
                        {selected ? <Check className="size-2.5" strokeWidth={3} /> : null}
                      </span>
                    </div>
                  </button>
                )
              })}
            </div>

            {question.allowOther ? (
              <OtherOptionField
                expanded={currentAnswer.otherSelected}
                value={currentAnswer.otherText}
                onToggleExpand={handleToggleOther}
                onChangeValue={(nextText) =>
                  onChangeAnswer({
                    ...currentAnswer,
                    otherSelected: true,
                    otherText: nextText,
                    uncertain: false,
                  })
                }
              />
            ) : null}
          </div>
        ) : null}

        {question.presentation === 'rows' && question.type !== 'free-text' ? (
          <div className="space-y-2.5">
            <div
              role={question.type === 'single-choice' ? 'radiogroup' : 'group'}
              aria-label={question.prompt}
              className="overflow-hidden rounded-[12px] border border-border bg-surface divide-y divide-border dark:bg-[#1C1C1C]"
            >
              {question.options.map((option) => {
                const selected = currentAnswer.selectedIds.includes(option.id)
                return (
                  <button
                    key={option.id}
                    type="button"
                    role={question.type === 'single-choice' ? 'radio' : 'checkbox'}
                    aria-checked={selected}
                    onClick={() => handleToggleOption(option.id)}
                    className={cn(
                      'flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent',
                      selected
                        ? 'bg-accent-subtle/35 text-foreground dark:bg-[#0D2C36]/35'
                        : 'hover:bg-surface-subtle/70',
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      {option.illustration ? (
                        <IllustratedChoiceVisual
                          variant={option.illustration}
                          selected={selected}
                        />
                      ) : null}
                      <span className="text-[14px] font-medium text-foreground">
                        {option.label}
                      </span>
                    </div>

                    <span
                      aria-hidden="true"
                      className={cn(
                        'flex size-4 shrink-0 items-center justify-center border',
                        question.type === 'single-choice' ? 'rounded-full' : 'rounded-[4px]',
                        selected
                          ? 'border-accent bg-accent text-white dark:text-[#111111]'
                          : 'border-border-strong bg-transparent',
                      )}
                    >
                      {selected ? <Check className="size-2.5" strokeWidth={3} /> : null}
                    </span>
                  </button>
                )
              })}
            </div>

            {question.allowOther ? (
              <OtherOptionField
                expanded={currentAnswer.otherSelected}
                value={currentAnswer.otherText}
                onToggleExpand={handleToggleOther}
                onChangeValue={(nextText) =>
                  onChangeAnswer({
                    ...currentAnswer,
                    otherSelected: true,
                    otherText: nextText,
                    uncertain: false,
                  })
                }
              />
            ) : null}
          </div>
        ) : null}

        {question.presentation === 'checklist' && question.type !== 'free-text' ? (
          <div>
            <div
              role="group"
              aria-label={question.prompt}
              className="overflow-hidden rounded-[12px] border border-border bg-surface divide-y divide-border dark:bg-[#1C1C1C]"
            >
              {question.options.map((option) => {
                const selected = currentAnswer.selectedIds.includes(option.id)
                const checkboxId = `checklist-${question.id}-${option.id}`
                return (
                  <label
                    key={option.id}
                    htmlFor={checkboxId}
                    className={cn(
                      'flex cursor-pointer items-center gap-3 px-4 py-3 transition-colors',
                      selected
                        ? 'bg-accent-subtle/35 dark:bg-[#0D2C36]/35'
                        : 'hover:bg-surface-subtle/70',
                    )}
                  >
                    <Checkbox
                      id={checkboxId}
                      checked={selected}
                      onCheckedChange={() => handleToggleOption(option.id)}
                    />
                    <span className="text-[14px] font-medium text-foreground">{option.label}</span>
                  </label>
                )
              })}
            </div>

            {question.allowAddFeature ? (
              <AddFeatureField
                customItems={currentAnswer.customItems}
                onAddFeature={(feature) =>
                  onChangeAnswer({
                    ...currentAnswer,
                    customItems: [...currentAnswer.customItems, feature],
                    uncertain: false,
                  })
                }
                onRemoveFeature={(index) =>
                  onChangeAnswer({
                    ...currentAnswer,
                    customItems: currentAnswer.customItems.filter((_, idx) => idx !== index),
                    uncertain: false,
                  })
                }
              />
            ) : null}
          </div>
        ) : null}

        {question.presentation === 'chips' && question.type !== 'free-text' ? (
          <div className="space-y-3">
            <div role="group" aria-label={question.prompt} className="flex flex-wrap gap-2.5">
              {question.options.map((option) => {
                const selected = currentAnswer.selectedIds.includes(option.id)
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => handleToggleOption(option.id)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                      selected
                        ? 'border-accent bg-accent-subtle text-accent-foreground dark:bg-[#0D2C36] dark:text-[#67D8F7]'
                        : 'border-border bg-surface text-foreground-secondary hover:border-foreground-muted/50 hover:text-foreground dark:bg-[#1C1C1C]',
                    )}
                  >
                    {selected ? <Check className="size-3.5" aria-hidden="true" /> : null}
                    <span>{option.label}</span>
                  </button>
                )
              })}

              {question.allowOther ? (
                <button
                  type="button"
                  aria-expanded={currentAnswer.otherSelected}
                  onClick={handleToggleOther}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                    currentAnswer.otherSelected
                      ? 'border-accent bg-accent-subtle text-accent-foreground dark:bg-[#0D2C36] dark:text-[#67D8F7]'
                      : 'border-border bg-surface text-foreground-secondary hover:border-foreground-muted/50 hover:text-foreground dark:bg-[#1C1C1C]',
                  )}
                >
                  <span>+ Other</span>
                </button>
              ) : null}
            </div>

            {question.allowOther && currentAnswer.otherSelected ? (
              <div className="rounded-[10px] border border-border bg-surface p-3 dark:bg-[#1C1C1C]">
                <label className="sr-only" htmlFor="discovery-chip-other-input">
                  Custom priority
                </label>
                <input
                  id="discovery-chip-other-input"
                  type="text"
                  value={currentAnswer.otherText}
                  onChange={(event) =>
                    onChangeAnswer({
                      ...currentAnswer,
                      otherSelected: true,
                      otherText: event.target.value,
                      uncertain: false,
                    })
                  }
                  placeholder="Write your own priority..."
                  className="w-full rounded-[8px] border border-border bg-background px-3 py-2 text-[14px] text-foreground placeholder:text-foreground-muted focus:border-accent focus:outline-none"
                />
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {hasSaveError && onRetrySave ? <AnswerSaveErrorBanner onRetry={onRetrySave} /> : null}

      {/* Footer navigation */}
      <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-5">
        <Button type="button" variant="secondary" onClick={onBack}>
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          {isFirst && !editingFromReview ? (
            <>
              <span className="hidden sm:inline">Edit idea</span>
              <span className="sm:hidden">Back</span>
            </>
          ) : (
            <span>{editingFromReview ? 'Back to review' : 'Back'}</span>
          )}
        </Button>

        <div className="flex flex-wrap items-center gap-2.5">
          {question.allowNotSureYet && onNotSureYet ? (
            <Button type="button" variant="ghost" onClick={onNotSureYet} disabled={isAdvancing}>
              Not sure yet
            </Button>
          ) : null}

          {question.allowNothingElse && onNothingElse ? (
            <Button type="button" variant="ghost" onClick={onNothingElse} disabled={isAdvancing}>
              Nothing else for now
            </Button>
          ) : null}

          <Button type="button" variant="primary" disabled={!canContinue} onClick={onNext}>
            {editingFromReview ? (
              <span>Save &amp; return</span>
            ) : isLast ? (
              <>
                <span className="hidden sm:inline">Review answers</span>
                <span className="sm:hidden">Review</span>
              </>
            ) : (
              <span>Next</span>
            )}
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Button>
        </div>
      </div>
    </section>
  )
}
