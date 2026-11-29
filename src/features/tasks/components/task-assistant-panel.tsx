import { useEffect, useRef, useState } from 'react'
import { ArrowUp, Bot, Loader2, Square, WandSparkles, X } from 'lucide-react'
import { Button, IconButton } from '@/components/ui/button'
import { cn } from '@/lib/cn'
import { useTaskWorkspaceStore } from '../store/task-workspace-store'

export interface TaskAssistantPanelProps {
  onReviewProposal: (proposalId: string) => void
}

export function TaskAssistantPanel({ onReviewProposal }: TaskAssistantPanelProps) {
  const workspace = useTaskWorkspaceStore((state) => state.workspace)
  const open = useTaskWorkspaceStore((state) => state.assistantOpen)
  const setOpen = useTaskWorkspaceStore((state) => state.setAssistantOpen)
  const loading = useTaskWorkspaceStore((state) => state.assistantLoading)
  const error = useTaskWorkspaceStore((state) => state.assistantError)
  const canTopUp = useTaskWorkspaceStore((state) => state.assistantCanTopUp)
  const ask = useTaskWorkspaceStore((state) => state.askAssistant)
  const cancel = useTaskWorkspaceStore((state) => state.cancelAssistant)
  const [instruction, setInstruction] = useState('')
  const [lastAttempt, setLastAttempt] = useState('')
  const bottomRef = useRef<HTMLDivElement>(null)

  const messages =
    workspace?.conversations.find(
      (conversation) => conversation.id === workspace.activeConversationId,
    )?.messages ?? []

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' })
  }, [messages.length, loading])

  if (!open || !workspace) {
    return null
  }
  const selected = workspace.tasks.find((task) => task.id === workspace.selectedTaskId)

  function send() {
    const value = instruction.trim()
    if (!value || loading) {
      return
    }
    setInstruction('')
    setLastAttempt(value)
    void ask(value)
  }

  return (
    <aside
      aria-label="Task assistant"
      className="fixed inset-0 z-40 flex h-full w-full flex-col border-l border-border bg-surface-elevated sm:inset-y-[50px] sm:left-auto sm:right-0 sm:w-[320px] lg:static lg:inset-auto lg:z-auto lg:h-full lg:w-[296px] lg:shrink-0"
    >
      <header className="flex items-center justify-between border-b border-border px-3 py-3">
        <div className="flex items-center gap-2">
          <span className="flex size-7 items-center justify-center rounded-[7px] bg-accent-subtle text-accent-text">
            <Bot className="size-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-[12px] font-semibold text-foreground">Task assistant</h2>
            <p className="text-[10px] text-foreground-muted">Planning changes only</p>
          </div>
        </div>
        <IconButton
          label="Close task assistant"
          size={26}
          tone="ghost"
          onClick={() => setOpen(false)}
        >
          <X className="size-3.5" aria-hidden="true" />
        </IconButton>
      </header>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-3">
        {messages.length === 0 ? (
          <div className="rounded-[8px] border border-border bg-surface p-3">
            <div className="flex items-center gap-1.5 text-[12px] font-medium text-foreground">
              <WandSparkles className="size-3.5 text-accent-text" aria-hidden="true" />
              Work with this task plan
            </div>
            <p className="mt-1 text-[11px] leading-[17px] text-foreground-secondary">
              Ask for a split of the selected task. Proposed changes are reviewed before they touch
              the plan.
            </p>
          </div>
        ) : null}
        {messages.map((message) => (
          <div
            key={message.id}
            className={cn(
              'rounded-[8px] border px-2.5 py-2 text-[12px] leading-[18px]',
              message.role === 'user'
                ? 'border-accent/30 bg-accent-subtle text-foreground'
                : 'border-border bg-surface text-foreground-secondary',
            )}
          >
            <p className="mb-1 text-[10px] font-medium uppercase tracking-[0.06em] text-foreground-muted">
              {message.role === 'user' ? 'You' : 'Assistant'}
            </p>
            <p className="whitespace-pre-wrap">{message.content}</p>
            {message.limited ? (
              <p className="mt-1 text-[10px] text-foreground-muted">
                Limited response — no plan changes applied.
              </p>
            ) : null}
            {message.proposalId ? (
              <Button
                variant="secondary"
                size="sm"
                className="mt-2 h-7 px-2 text-[11px]"
                onClick={() => onReviewProposal(message.proposalId!)}
              >
                Review changes →
              </Button>
            ) : null}
          </div>
        ))}
        {loading ? (
          <div className="flex items-center gap-2 text-[11px] text-foreground-muted">
            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
            Preparing a proposal…
          </div>
        ) : null}
        {error ? (
          <div className="rounded-[8px] border border-danger/30 bg-danger-subtle p-2.5 text-[11px] text-danger-text">
            <p>{error}</p>
            {canTopUp ? (
              <p className="mt-1 text-foreground-muted">
                Top up AI usage, then retry. Tasks are unchanged.
              </p>
            ) : null}
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {lastAttempt ? (
                <Button
                  variant="secondary"
                  size="sm"
                  className="h-7 px-2 text-[11px]"
                  disabled={loading}
                  onClick={() => void ask(lastAttempt)}
                >
                  Try again
                </Button>
              ) : null}
              {canTopUp ? (
                <a href="/settings" className="text-[11px] text-accent-text underline">
                  Top up AI usage
                </a>
              ) : null}
            </div>
          </div>
        ) : null}
        <div ref={bottomRef} />
      </div>

      <div className="border-t border-border px-3 py-3">
        {selected ? (
          <p className="mb-2 truncate text-[10px] text-foreground-muted">
            Context: {selected.displayId} — {selected.title}
          </p>
        ) : (
          <p className="mb-2 text-[10px] text-foreground-muted">Context: whole task plan</p>
        )}
        <div className="flex items-end gap-1.5 rounded-[8px] border border-border-strong bg-surface p-1.5 focus-within:border-accent">
          <textarea
            value={instruction}
            onChange={(event) => setInstruction(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault()
                send()
              }
            }}
            rows={2}
            aria-label="Ask anything about these tasks"
            placeholder="Ask anything about these tasks..."
            className="max-h-24 min-h-[40px] flex-1 resize-none bg-transparent px-1 py-1 text-[12px] text-foreground outline-none placeholder:text-foreground-muted"
          />
          {loading ? (
            <IconButton label="Cancel request" size={26} tone="ghost" onClick={cancel}>
              <Square className="size-3.5" aria-hidden="true" />
            </IconButton>
          ) : (
            <IconButton
              label="Send request"
              size={26}
              tone="accent"
              disabled={!instruction.trim()}
              onClick={send}
            >
              <ArrowUp className="size-3.5" aria-hidden="true" />
            </IconButton>
          )}
        </div>
      </div>
    </aside>
  )
}
