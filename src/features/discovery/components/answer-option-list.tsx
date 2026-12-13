import { Check } from 'lucide-react'
import { cn } from '@/lib/cn'
import {
  createEmptyAnswer,
  type DiscoveryAnswer,
  type DiscoveryQuestion,
} from '@/schemas/discovery'
import { AddFeatureField, OtherOptionField } from './custom-answer'

export interface AnswerOptionListProps {
  question: DiscoveryQuestion
  answer: DiscoveryAnswer
  onChange: (nextAnswer: DiscoveryAnswer) => void
}

export function UncertaintyAnswerControl({ question, answer, onChange }: AnswerOptionListProps) {
  if (!question.allowNotSureYet) {
    return null
  }

  const isSingle = question.type === 'single-choice'

  return (
    <div
      role={isSingle ? 'radiogroup' : 'group'}
      aria-label="Answer certainty"
      className="mt-2 overflow-hidden rounded-[10px] border border-border bg-surface divide-y divide-border"
    >
      <button
        type="button"
        role={isSingle ? 'radio' : 'checkbox'}
        aria-checked={answer.uncertain}
        onClick={() =>
          onChange(
            answer.uncertain
              ? createEmptyAnswer(question.id)
              : { ...createEmptyAnswer(question.id), uncertain: true },
          )
        }
        className={cn(
          'flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent',
          answer.uncertain ? 'bg-surface-subtle' : 'hover:bg-surface-subtle/60',
        )}
      >
        <span className="text-[14px] font-medium text-foreground">Not sure yet</span>
        <span
          aria-hidden="true"
          className={cn(
            'flex size-4 shrink-0 items-center justify-center border',
            isSingle ? 'rounded-full' : 'rounded-[4px]',
            answer.uncertain
              ? 'border-accent bg-accent text-white dark:text-[#111111]'
              : 'border-border-strong bg-transparent',
          )}
        >
          {answer.uncertain ? <span className="size-1.5 rounded-full bg-current" /> : null}
        </span>
      </button>
    </div>
  )
}

function EditableAnswerList({ question, answer, onChange }: AnswerOptionListProps) {
  return (
    <div className="w-full">
      <AddFeatureField
        customItems={answer.customItems}
        placeholder={question.placeholder}
        onAddFeature={(feature) =>
          onChange({
            ...answer,
            customItems: [...answer.customItems, feature],
            uncertain: false,
          })
        }
        onChangeFeature={(index, feature) =>
          onChange({
            ...answer,
            customItems:
              answer.customItems.length === 0 && index === 0
                ? [feature]
                : answer.customItems.map((item, itemIndex) =>
                    itemIndex === index ? feature : item,
                  ),
            uncertain: false,
          })
        }
        onRemoveFeature={(index) =>
          onChange({
            ...answer,
            customItems: answer.customItems.filter((_, itemIndex) => itemIndex !== index),
            uncertain: false,
          })
        }
      />
    </div>
  )
}

/**
 * Renders the answer input for a discovery question with the neutral selection
 * system from R31: selected rows use a subtle neutral surface, text keeps its
 * normal foreground, and cyan is reserved for the functional radio/checkbox
 * indicators. List rows always show the indicator on the right.
 */
export function AnswerOptionList({ question, answer, onChange }: AnswerOptionListProps) {
  const isSingle = question.type === 'single-choice'
  // R38.39 §3: single-choice questions always use the standard option rows,
  // regardless of the presentation stored on older drafts or fixtures.
  const isChips = question.type === 'multiple-choice' && question.presentation === 'chips'

  const toggleOption = (optionId: string) => {
    const exclusiveIds = new Set(question.exclusiveOptionIds ?? [])
    if (isSingle) {
      onChange({
        ...answer,
        selectedIds: [optionId],
        otherSelected: false,
        uncertain: false,
      })
      return
    }

    const exists = answer.selectedIds.includes(optionId)
    const isExclusive = exclusiveIds.has(optionId)
    onChange({
      ...answer,
      selectedIds: isExclusive
        ? exists
          ? []
          : [optionId]
        : exists
          ? answer.selectedIds.filter((id) => id !== optionId)
          : [...answer.selectedIds.filter((id) => !exclusiveIds.has(id)), optionId],
      otherSelected: isExclusive && !exists ? false : answer.otherSelected,
      customItems: isExclusive && !exists ? [] : answer.customItems,
      uncertain: false,
    })
  }

  const toggleOther = () => {
    if (isSingle) {
      const nextExpanded = !answer.otherSelected
      onChange({
        ...answer,
        selectedIds: nextExpanded ? [] : answer.selectedIds,
        otherSelected: nextExpanded,
        uncertain: false,
      })
      return
    }
    const exclusiveIds = new Set(question.exclusiveOptionIds ?? [])
    onChange({
      ...answer,
      selectedIds: answer.otherSelected
        ? answer.selectedIds
        : answer.selectedIds.filter((id) => !exclusiveIds.has(id)),
      otherSelected: !answer.otherSelected,
      uncertain: false,
    })
  }

  if (question.type === 'editable-list') {
    return <EditableAnswerList question={question} answer={answer} onChange={onChange} />
  }

  if (question.type === 'short-text') {
    return (
      <input
        id={`question-input-${question.id}`}
        type="text"
        aria-label={question.prompt}
        value={answer.freeText}
        onChange={(event) =>
          onChange({
            ...answer,
            freeText: event.target.value,
            optionalDeclined: false,
            uncertain: false,
          })
        }
        placeholder={question.placeholder ?? 'Write a short answer...'}
        className="w-full rounded-[10px] border border-border bg-surface px-3.5 py-2.5 text-[14px] text-foreground placeholder:text-foreground-muted transition-colors focus:border-accent focus:outline-none dark:bg-[#1C1C1C]"
      />
    )
  }

  if (question.type === 'free-text' || question.type === 'long-text') {
    return (
      <div className="w-full">
        <textarea
          id={`question-textarea-${question.id}`}
          aria-label={question.prompt}
          rows={5}
          value={answer.freeText}
          onChange={(event) =>
            onChange({
              ...answer,
              freeText: event.target.value,
              optionalDeclined: false,
              uncertain: false,
            })
          }
          placeholder={question.placeholder ?? 'Share any helpful details...'}
          className="min-h-[140px] w-full resize-none rounded-[12px] border border-border bg-surface p-3.5 text-[14px] leading-[1.6] text-foreground placeholder:text-foreground-muted transition-colors focus:border-accent focus:outline-none dark:bg-[#1C1C1C]"
        />
      </div>
    )
  }

  if (isChips) {
    return (
      <div className="space-y-3">
        <div
          role={isSingle ? 'radiogroup' : 'group'}
          aria-label={question.prompt}
          data-presentation="chips"
          className="flex flex-wrap gap-2"
        >
          {question.options.map((option) => {
            const selected = answer.selectedIds.includes(option.id)
            return (
              <button
                key={option.id}
                type="button"
                role={isSingle ? 'radio' : 'checkbox'}
                aria-checked={selected}
                onClick={() => toggleOption(option.id)}
                className={cn(
                  'inline-flex max-w-full items-center gap-1.5 rounded-full border px-3.5 py-2.5 text-left text-[13px] font-medium leading-snug transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                  selected
                    ? 'border-foreground-muted/60 bg-surface-subtle text-foreground'
                    : 'border-border bg-surface text-foreground-secondary hover:border-foreground-muted/50 hover:text-foreground dark:bg-[#1C1C1C]',
                )}
              >
                {selected ? (
                  <Check className="size-3.5 text-accent" strokeWidth={2.6} aria-hidden="true" />
                ) : null}
                <span>{option.label}</span>
              </button>
            )
          })}

          {question.allowOther ? (
            <button
              type="button"
              role={isSingle ? 'radio' : 'checkbox'}
              aria-checked={answer.otherSelected}
              aria-expanded={answer.otherSelected}
              onClick={toggleOther}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2.5 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                answer.otherSelected
                  ? 'border-foreground-muted/60 bg-surface-subtle text-foreground'
                  : 'border-border bg-surface text-foreground-secondary hover:border-foreground-muted/50 hover:text-foreground dark:bg-[#1C1C1C]',
              )}
            >
              {answer.otherSelected ? (
                <Check className="size-3.5 text-accent" strokeWidth={2.6} aria-hidden="true" />
              ) : null}
              <span>Other</span>
            </button>
          ) : null}
        </div>

        {question.allowOther && answer.otherSelected ? (
          <OtherOptionField
            variant="chip"
            expanded
            value={answer.otherText}
            placeholder={question.placeholder}
            multiline={['BL01', 'BL04', 'BL06'].includes(question.id)}
            autoFocus={['BL01', 'BL04', 'BL06'].includes(question.id)}
            onToggleExpand={toggleOther}
            onChangeValue={(nextText) =>
              onChange({
                ...answer,
                otherSelected: true,
                otherText: nextText,
                uncertain: false,
              })
            }
          />
        ) : null}
      </div>
    )
  }

  // Single-choice and list-based multi-select: connected selection list.
  return (
    <div className="space-y-2.5">
      <div
        role={isSingle ? 'radiogroup' : 'group'}
        aria-label={question.prompt}
        data-presentation="rows"
        className="overflow-hidden rounded-[12px] border border-border bg-surface divide-y divide-border"
      >
        {question.options.map((option) => {
          const selected = answer.selectedIds.includes(option.id)
          return (
            <button
              key={option.id}
              type="button"
              role={isSingle ? 'radio' : 'checkbox'}
              aria-checked={selected}
              onClick={() => toggleOption(option.id)}
              className={cn(
                'flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent',
                selected ? 'bg-surface-subtle' : 'hover:bg-surface-subtle/60',
              )}
            >
              <span className="min-w-0 text-[14px] font-medium text-foreground">
                {option.label}
              </span>
              <span
                aria-hidden="true"
                className={cn(
                  'flex size-4 shrink-0 items-center justify-center border',
                  isSingle ? 'rounded-full' : 'rounded-[4px]',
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

        {question.allowOther ? (
          <div>
            <button
              type="button"
              role={isSingle ? 'radio' : 'checkbox'}
              aria-checked={answer.otherSelected}
              onClick={toggleOther}
              className={cn(
                'flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent',
                answer.otherSelected ? 'bg-surface-subtle' : 'hover:bg-surface-subtle/60',
              )}
            >
              <span className="text-[14px] font-medium text-foreground">Other</span>
              <span
                aria-hidden="true"
                className={cn(
                  'flex size-4 shrink-0 items-center justify-center border',
                  isSingle ? 'rounded-full' : 'rounded-[4px]',
                  answer.otherSelected
                    ? 'border-accent bg-accent text-white dark:text-[#111111]'
                    : 'border-border-strong bg-transparent',
                )}
              >
                {answer.otherSelected ? <Check className="size-2.5" strokeWidth={3} /> : null}
              </span>
            </button>

            {answer.otherSelected ? (
              <div className="px-4 pb-3">
                <OtherOptionField
                  variant="row"
                  expanded
                  value={answer.otherText}
                  onToggleExpand={toggleOther}
                  onChangeValue={(nextText) =>
                    onChange({
                      ...answer,
                      otherSelected: true,
                      otherText: nextText,
                      uncertain: false,
                    })
                  }
                />
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
      {question.allowAddFeature ? (
        <EditableAnswerList question={question} answer={answer} onChange={onChange} />
      ) : null}
    </div>
  )
}
