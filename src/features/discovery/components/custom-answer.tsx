import { Plus, X } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/cn'

export interface OtherOptionFieldProps {
  expanded: boolean
  value: string
  onToggleExpand: () => void
  onChangeValue: (nextValue: string) => void
  variant?: 'row' | 'chip'
  label?: string
  placeholder?: string
}

export function OtherOptionField({
  expanded,
  value,
  onToggleExpand,
  onChangeValue,
  variant = 'row',
  label = '+ Other',
  placeholder = 'Write your own answer...',
}: OtherOptionFieldProps) {
  return (
    <div className={cn(variant === 'row' ? 'w-full' : 'w-full')}>
      <button
        type="button"
        aria-expanded={expanded}
        onClick={onToggleExpand}
        className={cn(
          'flex items-center gap-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
          variant === 'chip'
            ? 'rounded-full border px-3.5 py-1.5 text-[13px] font-medium'
            : 'w-full rounded-[10px] border px-3.5 py-2.5 text-[14px] font-medium',
          expanded
            ? 'border-accent bg-accent-subtle/60 text-accent-foreground dark:bg-[#0D2C36]/60 dark:text-[#67D8F7]'
            : 'border-border bg-surface text-foreground-secondary hover:border-foreground-muted/50 hover:text-foreground dark:bg-[#1C1C1C]',
        )}
      >
        <span>{label}</span>
      </button>

      {expanded ? (
        <div className="mt-2 rounded-[10px] border border-border bg-surface p-3 dark:bg-[#1C1C1C]">
          <label className="sr-only" htmlFor="discovery-other-input">
            Custom answer
          </label>
          <input
            id="discovery-other-input"
            type="text"
            value={value}
            onChange={(event) => onChangeValue(event.target.value)}
            placeholder={placeholder}
            className="w-full rounded-[8px] border border-border bg-background px-3 py-2 text-[14px] text-foreground placeholder:text-foreground-muted focus:border-accent focus:outline-none"
          />
        </div>
      ) : null}
    </div>
  )
}

export interface AddFeatureFieldProps {
  customItems: string[]
  onAddFeature: (feature: string) => void
  onRemoveFeature: (index: number) => void
}

export function AddFeatureField({
  customItems,
  onAddFeature,
  onRemoveFeature,
}: AddFeatureFieldProps) {
  const [adding, setAdding] = useState(false)
  const [draftFeature, setDraftFeature] = useState('')
  const [validationError, setValidationError] = useState<string | null>(null)

  const submitFeature = () => {
    const trimmed = draftFeature.trim()
    if (trimmed.length === 0) {
      setValidationError('Enter a feature name before adding.')
      return
    }
    const isDuplicate = customItems.some(
      (existing) => existing.toLowerCase() === trimmed.toLowerCase(),
    )
    if (isDuplicate) {
      setValidationError('That feature is already added.')
      return
    }

    onAddFeature(trimmed)
    setDraftFeature('')
    setValidationError(null)
    setAdding(false)
  }

  return (
    <div className="mt-3 space-y-2">
      {customItems.length > 0 ? (
        <ul className="space-y-1.5" aria-label="Custom features">
          {customItems.map((item, index) => (
            <li
              key={`${item}-${index}`}
              className="flex items-center justify-between gap-2 rounded-[8px] border border-accent/40 bg-accent-subtle/40 px-3 py-2 text-[13px] text-foreground dark:bg-[#0D2C36]/40"
            >
              <span>{item}</span>
              <button
                type="button"
                aria-label={`Remove ${item}`}
                onClick={() => onRemoveFeature(index)}
                className="rounded p-0.5 text-foreground-muted hover:bg-background/70 hover:text-foreground"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {adding ? (
        <div className="space-y-2 rounded-[10px] border border-border bg-surface p-3 dark:bg-[#1C1C1C]">
          <div className="flex items-center gap-2">
            <label htmlFor="add-custom-feature-input" className="sr-only">
              Feature name
            </label>
            <input
              id="add-custom-feature-input"
              type="text"
              value={draftFeature}
              onChange={(event) => {
                setDraftFeature(event.target.value)
                if (validationError) {
                  setValidationError(null)
                }
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  submitFeature()
                }
                if (event.key === 'Escape') {
                  event.preventDefault()
                  setAdding(false)
                  setDraftFeature('')
                  setValidationError(null)
                }
              }}
              placeholder="e.g., Split bills with roommates"
              className="flex-1 rounded-[8px] border border-border bg-background px-3 py-1.5 text-[14px] text-foreground placeholder:text-foreground-muted focus:border-accent focus:outline-none"
            />
            <Button type="button" variant="primary" size="sm" onClick={submitFeature}>
              Add
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setAdding(false)
                setDraftFeature('')
                setValidationError(null)
              }}
            >
              Cancel
            </Button>
          </div>
          {validationError ? (
            <p className="text-[12px] text-red-600 dark:text-red-400">{validationError}</p>
          ) : null}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="inline-flex items-center gap-1.5 rounded-[8px] border border-dashed border-border px-3 py-2 text-[13px] font-medium text-foreground-secondary transition-colors hover:border-foreground-muted/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <Plus className="size-3.5" aria-hidden="true" />
          <span>+ Add another feature</span>
        </button>
      )}
    </div>
  )
}
