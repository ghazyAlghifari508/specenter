import { Plus, X } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'

export interface OtherOptionFieldProps {
  expanded: boolean
  value: string
  onToggleExpand: () => void
  onChangeValue: (nextValue: string) => void
  variant?: 'row' | 'chip'
  label?: string
  placeholder?: string
}

/**
 * Standalone "Other" answer input. The input itself provides its border,
 * background, padding, and focus state — no outer card wrapper.
 */
export function OtherOptionField({
  expanded,
  value,
  onChangeValue,
  placeholder = 'Write your own answer...',
}: OtherOptionFieldProps) {
  if (!expanded) {
    return null
  }

  return (
    <input
      aria-label="Custom answer"
      type="text"
      value={value}
      onChange={(event) => onChangeValue(event.target.value)}
      placeholder={placeholder}
      className="w-full rounded-[10px] border border-border bg-surface px-3.5 py-2.5 text-[14px] text-foreground placeholder:text-foreground-muted transition-colors focus:border-accent focus:outline-none dark:bg-[#1C1C1C]"
    />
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
    <div className="space-y-2">
      {customItems.length > 0 ? (
        <ul className="space-y-1.5" aria-label="Custom features">
          {customItems.map((item, index) => (
            <li
              key={`${item}-${index}`}
              className="flex items-center justify-between gap-2 rounded-[8px] border border-border bg-surface-subtle px-3 py-2 text-[13px] text-foreground"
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
        <div>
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
              className="flex-1 rounded-[8px] border border-border bg-surface px-3 py-2 text-[14px] text-foreground placeholder:text-foreground-muted transition-colors focus:border-accent focus:outline-none dark:bg-[#1C1C1C]"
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
            <p className="mt-1.5 text-[12px] text-red-600 dark:text-red-400">{validationError}</p>
          ) : null}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="inline-flex items-center gap-1.5 rounded-[8px] border border-dashed border-border px-3 py-2 text-[13px] font-medium text-foreground-secondary transition-colors hover:border-foreground-muted/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <Plus className="size-3.5" aria-hidden="true" />
          <span>Add another feature</span>
        </button>
      )}
    </div>
  )
}
