import { useEffect, useRef, useState } from 'react'
import { Loader2, WandSparkles } from 'lucide-react'
import {
  WorkspaceAssistantComposer,
  WorkspaceAssistantHeader,
  WorkspaceAssistantMessage,
} from '@/components/layout/main-workspace/workspace-assistant'
import { Button } from '@/components/ui/button'
import { UsageLimitAction } from '@/features/billing/components/usage-limit-action'
import { useTaskWorkspaceStore } from '../store/task-workspace-store'

export interface TaskAssistantPanelProps {
  onReviewProposal: (proposalId: string) => void
  onClose: () => void
}

export function TaskAssistantPanel({ onReviewProposal, onClose }: TaskAssistantPanelProps) {
  const workspace = useTaskWorkspaceStore((state) => state.workspace)
  const createNewConversation = useTaskWorkspaceStore((state) => state.createNewConversation)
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

  if (!workspace) {
    return null
  }
  const selected = workspace.tasks.find((task) => task.id === workspace.selectedTaskId)

  function send(value: string) {
    if (!value || loading) return
    setInstruction('')
    setLastAttempt(value)
    void ask(value)
  }

  return (
    <aside
      aria-label="AI assistant"
      className="flex h-full min-h-0 flex-col bg-surface text-foreground"
    >
      <WorkspaceAssistantHeader onNewConversation={createNewConversation} onClose={onClose} />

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
          <WorkspaceAssistantMessage key={message.id} role={message.role}>
            <p className="whitespace-pre-wrap text-foreground">{message.content}</p>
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
          </WorkspaceAssistantMessage>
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
              {canTopUp ? <UsageLimitAction label="Top up AI usage" /> : null}
            </div>
          </div>
        ) : null}
        <div ref={bottomRef} />
      </div>

      <WorkspaceAssistantComposer
        value={instruction}
        ariaLabel="Ask anything about these tasks"
        placeholder="Ask anything about these tasks..."
        isGenerating={loading}
        onChange={setInstruction}
        onSubmit={send}
        onStop={cancel}
      >
        {selected ? (
          <p className="mb-2 truncate text-[10px] text-foreground-muted">
            Context: {selected.displayId} — {selected.title}
          </p>
        ) : (
          <p className="mb-2 text-[10px] text-foreground-muted">Context: whole task plan</p>
        )}
      </WorkspaceAssistantComposer>
    </aside>
  )
}
