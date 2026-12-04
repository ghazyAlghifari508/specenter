import { ArrowLeft, ArrowRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/cn'
import {
  canAdvanceQuestion,
  createEmptyAnswer,
  type DiscoveryAnswer,
  type DiscoveryQuestion,
} from '@/schemas/discovery'
import { AnswerOptionList } from './answer-option-list'
import { AnswerSaveErrorBanner } from './discovery-recovery-state'

export interface QuestionRendererProps {
  question: DiscoveryQuestion
  sectionLabel: string
  questionIndex: number
  totalQuestions: number
  isFinalSection: boolean
  canEditIdea: boolean
  answer: DiscoveryAnswer | undefined
  direction: 'idle' | 'forward' | 'backward'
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
  sectionLabel,
  questionIndex,
  totalQuestions,
  isFinalSection,
  canEditIdea,
  answer,
  direction,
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
  const isLast = questionIndex === totalQuestions - 1
  const canContinue = canAdvanceQuestion(question, currentAnswer) && !isAdvancing
  const progressPercent = Math.round(((questionIndex + 1) / Math.max(totalQuestions, 1)) * 100)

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
          {currentAnswer.uncertain ? (
            <span className="rounded-full bg-surface-subtle px-2 py-0.5 text-[11px] text-foreground-secondary">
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

      {/* Answer input */}
      <div className="mt-6">
        <AnswerOptionList question={question} answer={currentAnswer} onChange={onChangeAnswer} />
      </div>

      {hasSaveError && onRetrySave ? <AnswerSaveErrorBanner onRetry={onRetrySave} /> : null}

      {/* Footer navigation */}
      <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-5">
        <Button type="button" variant="secondary" onClick={onBack}>
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          {canEditIdea ? (
            <>
              <span className="hidden sm:inline">Edit idea</span>
              <span className="sm:hidden">Back</span>
            </>
          ) : (
            <span>Back</span>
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
            {isLast && isFinalSection ? (
              <>
                <span className="hidden sm:inline">Review answers</span>
                <span className="sm:hidden">Review</span>
              </>
            ) : isLast ? (
              <span>Continue</span>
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
