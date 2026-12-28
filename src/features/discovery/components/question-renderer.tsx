import { ArrowLeft, ArrowRight, Lightbulb, ListChecks, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/cn'
import {
  canAdvanceQuestion,
  createEmptyAnswer,
  type DiscoveryAnswer,
  type DiscoveryQuestion,
} from '@/schemas/discovery'
import { AnswerOptionList, UncertaintyAnswerControl } from './answer-option-list'
import { AnswerSaveErrorBanner } from './discovery-recovery-state'

export interface QuestionRendererProps {
  question: DiscoveryQuestion
  sectionLabel: string
  questionIndex: number
  totalQuestions: number
  answer: DiscoveryAnswer | undefined
  direction: 'idle' | 'forward' | 'backward'
  hasSaveError?: boolean
  isAdvancing?: boolean
  isRecommending?: boolean
  isRecommendingAll?: boolean
  /** Real progress for an in-flight bulk recommendation operation. */
  recommendAllProgress?: {
    applied: number
    total: number
    stage: 'recommending' | 'applying' | 'complete'
  } | null
  /** Label for the forward action on the last question of a phase. */
  finalActionLabel?: string
  recommendationError?: string | null
  onChangeAnswer: (nextAnswer: DiscoveryAnswer) => void
  onRecommend: () => void
  onRecommendAll: () => void
  onBack: () => void
  onNext: () => void
  onRetrySave?: () => void
}

export function QuestionRenderer({
  question,
  sectionLabel,
  questionIndex,
  totalQuestions,
  answer,
  direction,
  hasSaveError = false,
  isAdvancing = false,
  isRecommending = false,
  isRecommendingAll = false,
  recommendAllProgress = null,
  finalActionLabel,
  recommendationError = null,
  onChangeAnswer,
  onRecommend,
  onRecommendAll,
  onBack,
  onNext,
  onRetrySave,
}: QuestionRendererProps) {
  const currentAnswer = answer ?? createEmptyAnswer(question.id)
  const isLast = questionIndex >= totalQuestions - 1
  const isRecommendingAny = isRecommending || isRecommendingAll
  const canContinue =
    canAdvanceQuestion(question, currentAnswer) && !isAdvancing && !isRecommendingAny
  const progressPercent = Math.round(((questionIndex + 1) / Math.max(totalQuestions, 1)) * 100)
  const recommendationProgress = recommendAllProgress
    ? {
        max: recommendAllProgress.total + 1,
        value: recommendAllProgress.applied + (recommendAllProgress.stage === 'complete' ? 1 : 0),
        label:
          recommendAllProgress.stage === 'complete'
            ? 'Recommendations ready'
            : recommendAllProgress.stage === 'applying'
              ? 'Applying recommendations'
              : `Recommending answers · ${recommendAllProgress.applied} of ${recommendAllProgress.total}`,
        valueText:
          recommendAllProgress.stage === 'complete'
            ? 'Recommendations applied'
            : recommendAllProgress.stage === 'applying'
              ? 'Applying recommendations'
              : `${recommendAllProgress.applied} of ${recommendAllProgress.total}`,
      }
    : null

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
        <div className="flex items-center justify-between gap-3 text-[12px] font-medium">
          <span className="text-foreground-secondary">{sectionLabel}</span>
          <span className="text-foreground-muted">
            Question {questionIndex + 1} of {totalQuestions}
          </span>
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

      {/* Answer input */}
      <div className="mt-6">
        <AnswerOptionList question={question} answer={currentAnswer} onChange={onChangeAnswer} />
        <UncertaintyAnswerControl
          question={question}
          answer={currentAnswer}
          onChange={onChangeAnswer}
        />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
        {recommendationProgress ? (
          <div
            role="status"
            aria-live="polite"
            className="flex min-h-8 w-full max-w-[420px] flex-col justify-center"
          >
            <div className="flex items-center justify-between gap-3 text-[12px]">
              <span className="font-medium text-foreground">{recommendationProgress.label}</span>
            </div>
            <div
              role="progressbar"
              aria-label="Answer recommendation progress"
              aria-valuemin={0}
              aria-valuemax={recommendationProgress.max}
              aria-valuenow={recommendationProgress.value}
              aria-valuetext={recommendationProgress.valueText}
              className="mt-2 h-[3px] w-full overflow-hidden rounded-full bg-border"
            >
              <span
                className="generation-progress-value block h-full rounded-full bg-accent"
                style={{
                  width: `${Math.min(
                    100,
                    (recommendationProgress.value / Math.max(1, recommendationProgress.max)) * 100,
                  )}%`,
                }}
              />
            </div>
          </div>
        ) : (
          <>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 gap-1.5 px-2 text-[13px] text-foreground-secondary"
              disabled={isRecommendingAny}
              onClick={onRecommend}
            >
              {isRecommending ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Lightbulb className="size-3.5" aria-hidden="true" />
              )}
              <span>{isRecommending ? 'Preparing recommendation...' : 'Recommend for me'}</span>
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 gap-1.5 px-2 text-[13px] text-foreground-secondary"
              disabled={isRecommendingAny}
              onClick={onRecommendAll}
            >
              <ListChecks className="size-3.5" aria-hidden="true" />
              <span>Recommend all answers</span>
            </Button>
          </>
        )}
        {recommendationError ? (
          <span role="status" className="text-[12px] text-foreground-secondary">
            {recommendationError}
          </span>
        ) : null}
      </div>

      {hasSaveError && onRetrySave ? <AnswerSaveErrorBanner onRetry={onRetrySave} /> : null}

      {/* Footer navigation */}
      <div className="mt-8 flex items-center justify-between gap-3 border-t border-border/70 pt-5">
        <Button
          type="button"
          variant="secondary"
          onClick={onBack}
          disabled={isAdvancing || questionIndex === 0}
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          <span>Back</span>
        </Button>

        <Button type="button" variant="primary" disabled={!canContinue} onClick={onNext}>
          {isLast ? (
            <>
              <span className="hidden sm:inline">{finalActionLabel ?? 'Review answers'}</span>
              <span className="sm:hidden">{finalActionLabel === 'Next' ? 'Next' : 'Review'}</span>
            </>
          ) : (
            <span>Next</span>
          )}
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Button>
      </div>
    </section>
  )
}
