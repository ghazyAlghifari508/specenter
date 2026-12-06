import { Plus, X } from 'lucide-react'
import type { ChangeEvent } from 'react'

export interface OtherOptionFieldProps {
  expanded: boolean
  value: string
  onToggleExpand: () => void
  onChangeValue: (nextValue: string) => void
  variant?: 'row' | 'chip'
  label?: string
  placeholder?: string
  multiline?: boolean
  autoFocus?: boolean
}

/** Standalone custom response field revealed by selecting Other. */
export function OtherOptionField({
  expanded,
  value,
  onChangeValue,
  placeholder = 'Write your own answer...',
  multiline = false,
  autoFocus = false,
}: OtherOptionFieldProps) {
  if (!expanded) {
    return null
  }

  const sharedProps = {
    autoFocus,
    'aria-label': 'Custom answer',
    value,
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      onChangeValue(event.target.value),
    placeholder,
    className:
      'w-full rounded-[10px] border border-border bg-surface px-3.5 py-2.5 text-[14px] leading-[1.6] text-foreground placeholder:text-foreground-muted transition-colors focus:border-accent focus:outline-none dark:bg-[#1C1C1C]',
  }

  return multiline ? <textarea {...sharedProps} rows={3} /> : <input {...sharedProps} type="text" />
}

export interface AddFeatureFieldProps {
  customItems: string[]
  onAddFeature: (feature: string) => void
  onChangeFeature: (index: number, feature: string) => void
  onRemoveFeature: (index: number) => void
  placeholder?: string
}

/** Standalone editable answer rows used by fixed Discovery capabilities. */
export function AddFeatureField({
  customItems,
  onAddFeature,
  onChangeFeature,
  onRemoveFeature,
  placeholder = 'Describe an essential capability...',
}: AddFeatureFieldProps) {
  const visibleItems = customItems.length > 0 ? customItems : ['']

  return (
    <div className="space-y-2">
      {visibleItems.map((item, index) => (
        <div key={`capability-${index}`} className="flex items-center gap-2">
          <input
            type="text"
            aria-label={`Capability ${index + 1}`}
            value={item}
            onChange={(event) => onChangeFeature(index, event.target.value)}
            placeholder={placeholder}
            className="min-w-0 flex-1 rounded-[10px] border border-border bg-surface px-3.5 py-2.5 text-[14px] text-foreground placeholder:text-foreground-muted transition-colors focus:border-accent focus:outline-none dark:bg-[#1C1C1C]"
          />
          <button
            type="button"
            aria-label={`Remove capability ${index + 1}`}
            onClick={() => onRemoveFeature(index)}
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-[7px] text-foreground-muted transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      ))}

      <button
        type="button"
        onClick={() => onAddFeature('')}
        className="inline-flex items-center gap-1.5 rounded-[8px] border border-dashed border-border px-3 py-2 text-[13px] font-medium text-foreground-secondary transition-colors hover:border-foreground-muted/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <Plus className="size-3.5" aria-hidden="true" />
        <span>Add another feature</span>
      </button>
    </div>
  )
}
