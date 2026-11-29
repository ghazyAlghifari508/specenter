import { ArrowUp } from 'lucide-react'
import { useState } from 'react'
import type { SelectedPrdContext } from '@/schemas/prd'
import type { PrdContextualAction } from '@/services/prd-assistant'
import { SelectedContextChip } from './selected-context'

export interface AssistantComposerProps {
  value: string
  selectedContext: SelectedPrdContext | null
  isGenerating: boolean
  disabled?: boolean
  onChange: (value: string) => void
  onSubmit: (instruction: string) => void
  onClearContext: () => void
  onRunContextualAction: (action: PrdContextualAction) => void
}

export function AssistantComposer({
  value,
  selectedContext,
  isGenerating,
  disabled = false,
  onChange,
  onSubmit,
  onClearContext,
  onRunContextualAction,
}: AssistantComposerProps) {
  const [isComposing, setIsComposing] = useState(false)

  const canSend = !disabled && !isGenerating && value.trim().length > 0

  function triggerSend() {
    if (!canSend) {
      return
    }
    onSubmit(value)
  }

  return (
    <div className="shrink-0 border-t border-border bg-surface">
      {selectedContext ? (
        <SelectedContextChip
          context={selectedContext}
          disabled={disabled || isGenerating}
          onClearContext={onClearContext}
          onRunContextualAction={onRunContextualAction}
        />
      ) : null}

      <div className="p-2.5">
        <div className="flex items-end gap-1.5 rounded-[10px] border border-border-input bg-input-bg p-1.5 focus-within:border-accent">
          <textarea
            aria-label="PRD Assistant instruction"
            rows={2}
            value={value}
            disabled={disabled}
            onChange={(e) => onChange(e.target.value)}
            onCompositionStart={() => setIsComposing(true)}
            onCompositionEnd={() => setIsComposing(false)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !isComposing) {
                e.preventDefault()
                triggerSend()
              }
            }}
            placeholder={
              selectedContext
                ? 'Describe the changes you want...'
                : 'Ask anything about this PRD...'
            }
            className="max-h-[120px] min-h-[42px] flex-1 resize-none bg-transparent px-1.5 py-1 text-[12px] leading-[18px] text-foreground placeholder:text-foreground-muted focus:outline-none"
          />

          <button
            type="button"
            aria-label="Send instruction"
            disabled={!canSend}
            onClick={triggerSend}
            className="inline-flex size-7 shrink-0 items-center justify-center rounded-[7px] bg-accent text-accent-foreground transition-opacity disabled:pointer-events-none disabled:opacity-40"
          >
            <ArrowUp className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  )
}
