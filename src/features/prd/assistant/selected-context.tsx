import { X } from 'lucide-react'
import type { SelectedPrdContext } from '@/schemas/prd'
import type { PrdContextualAction } from '@/services/prd-assistant'

export interface SelectedContextChipProps {
  context: SelectedPrdContext
  disabled?: boolean
  onClearContext: () => void
  onRunContextualAction: (action: PrdContextualAction) => void
}

const CONTEXTUAL_ACTIONS: ReadonlyArray<{
  id: PrdContextualAction
  label: string
}> = [
  { id: 'clarity', label: 'Improve clarity' },
  { id: 'concise', label: 'Make more concise' },
  { id: 'expand', label: 'Expand requirements' },
  { id: 'rewrite', label: 'Rewrite' },
]

export function SelectedContextChip({
  context,
  disabled = false,
  onClearContext,
  onRunContextualAction,
}: SelectedContextChipProps) {
  return (
    <div className="space-y-2 border-b border-border bg-surface-subtle px-3 py-2">
      <div className="flex items-center justify-between gap-2 rounded-[7px] border border-accent/40 bg-accent-soft/30 px-2 py-1 text-[11px]">
        <span className="truncate font-medium text-foreground">{context.sectionTitle}</span>
        <button
          type="button"
          aria-label="Detach selected section context"
          onClick={onClearContext}
          className="inline-flex size-4 shrink-0 items-center justify-center rounded text-foreground-secondary hover:text-foreground"
        >
          <X className="size-3" aria-hidden="true" />
        </button>
      </div>

      <div className="flex flex-wrap gap-1">
        {CONTEXTUAL_ACTIONS.map((action) => (
          <button
            key={action.id}
            type="button"
            disabled={disabled}
            onClick={() => onRunContextualAction(action.id)}
            className="rounded-[6px] border border-border bg-surface px-2 py-1 text-[11px] font-medium text-foreground-secondary transition-colors hover:border-accent hover:text-foreground disabled:opacity-50"
          >
            {action.label}
          </button>
        ))}
      </div>
    </div>
  )
}
