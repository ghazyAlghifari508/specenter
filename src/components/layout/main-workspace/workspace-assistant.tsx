import { ArrowUp, Plus, Square, X } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { cn } from '@/lib/cn'

export function WorkspaceAssistantHeader({
  title = 'AI assistant',
  onNewConversation,
  onClose,
}: {
  title?: string
  onNewConversation?: () => void
  onClose: () => void
}) {
  return (
    <header className="flex h-11 shrink-0 items-center justify-between border-b border-border px-3.5">
      <h2 className="text-[13px] font-medium text-foreground">{title}</h2>
      <div className="flex items-center gap-1">
        {onNewConversation ? (
          <button
            type="button"
            aria-label="New conversation"
            onClick={onNewConversation}
            className="inline-flex size-7 items-center justify-center rounded-[6px] text-foreground-secondary hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
          >
            <Plus className="size-4" aria-hidden="true" />
          </button>
        ) : null}
        <button
          type="button"
          aria-label="Close AI assistant"
          onClick={onClose}
          className="inline-flex size-7 items-center justify-center rounded-[6px] text-foreground-secondary hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>
    </header>
  )
}

export function WorkspaceAssistantMessage({
  role,
  children,
}: {
  role: 'user' | 'assistant'
  children: ReactNode
}) {
  return role === 'user' ? (
    <div className="flex justify-end">
      <div className="max-w-[90%] rounded-[10px] bg-surface-selected px-3 py-2 text-[12px] leading-[18px] text-foreground">
        {children}
      </div>
    </div>
  ) : (
    <div className="space-y-2 text-[12px] leading-[19px] text-foreground-secondary">{children}</div>
  )
}

export function WorkspaceAssistantComposer({
  value,
  ariaLabel,
  placeholder,
  isGenerating,
  disabled = false,
  children,
  onChange,
  onSubmit,
  onStop,
}: {
  value: string
  ariaLabel: string
  placeholder: string
  isGenerating: boolean
  disabled?: boolean
  children?: ReactNode
  onChange: (value: string) => void
  onSubmit: (value: string) => void
  onStop: () => void
}) {
  const [isComposing, setIsComposing] = useState(false)
  const canSubmit = !disabled && !isGenerating && value.trim().length > 0

  function submit(event?: FormEvent) {
    event?.preventDefault()
    if (canSubmit) onSubmit(value.trim())
  }

  return (
    <form
      className="shrink-0 border-t border-border bg-surface"
      onSubmit={(event) => submit(event)}
    >
      {children}
      <div className="p-2.5">
        <div
          className={cn(
            'flex items-end gap-1.5 rounded-[10px] border border-border-input bg-input-bg p-1.5 focus-within:border-accent',
            disabled && 'opacity-60',
          )}
        >
          <textarea
            aria-label={ariaLabel}
            rows={2}
            value={value}
            disabled={disabled || isGenerating}
            onChange={(event) => onChange(event.target.value)}
            onCompositionStart={() => setIsComposing(true)}
            onCompositionEnd={() => setIsComposing(false)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey && !isComposing) {
                event.preventDefault()
                submit()
              }
            }}
            placeholder={placeholder}
            className="max-h-[120px] min-h-[42px] flex-1 resize-none bg-transparent px-1.5 py-1 text-[12px] leading-[18px] text-foreground placeholder:text-foreground-muted focus:outline-none"
          />
          {isGenerating ? (
            <button
              type="button"
              aria-label="Stop generating"
              onClick={onStop}
              className="inline-flex size-7 shrink-0 items-center justify-center rounded-[7px] bg-surface-muted text-foreground hover:text-danger"
            >
              <Square className="size-3 fill-current" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="submit"
              aria-label="Send instruction"
              disabled={!canSubmit}
              className="inline-flex size-7 shrink-0 items-center justify-center rounded-[7px] bg-accent text-accent-foreground transition-opacity disabled:pointer-events-none disabled:opacity-40"
            >
              <ArrowUp className="size-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </form>
  )
}
