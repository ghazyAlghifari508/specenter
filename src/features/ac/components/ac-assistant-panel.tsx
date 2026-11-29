import { ArrowRight, Square, X } from 'lucide-react'
import type { AcConversation, AcProposal } from '@/schemas/ac'
import type {
  AcAssistantErrorCode,
  AcQuickAction,
  SelectedAcContext,
} from '@/services/ac-assistant'

export interface AcAssistantFailure {
  kind: AcAssistantErrorCode
  message: string
  canUpgrade?: boolean
  lastInstruction?: string
}

export interface AcAssistantPanelProps {
  conversation: AcConversation
  composerValue: string
  isGenerating: boolean
  error: AcAssistantFailure | null
  selectedContext: SelectedAcContext | null
  onComposerChange: (value: string) => void
  onSend: (instruction: string) => void
  onQuickAction: (action: AcQuickAction) => void
  onStop: () => void
  onRetry: () => void
  onDismissError: () => void
  onClearContext: () => void
  onClose: () => void
  onReviewProposal: (proposalId: string) => void
}

const QUICK_ACTIONS: Array<{ id: AcQuickAction; label: string }> = [
  { id: 'coverage', label: 'Check coverage' },
  { id: 'validation', label: 'Add validation scenarios' },
  { id: 'edge-cases', label: 'Generate edge cases' },
  { id: 'clarity', label: 'Review clarity' },
]

export function AcAssistantPanel({
  conversation,
  composerValue,
  isGenerating,
  error,
  selectedContext,
  onComposerChange,
  onSend,
  onQuickAction,
  onStop,
  onRetry,
  onDismissError,
  onClearContext,
  onClose,
  onReviewProposal,
}: AcAssistantPanelProps) {
  const proposalById = new Map(conversation.proposals.map((proposal) => [proposal.id, proposal]))
  function proposalSummary(proposal: AcProposal): string {
    const added = proposal.changes.filter((change) => change.kind === 'add').length
    const modified = proposal.changes.filter((change) => change.kind === 'modify').length
    const removed = proposal.changes.filter((change) => change.kind === 'remove').length
    const groups = new Set(
      proposal.changes
        .map((change) => change.after?.moduleTitle ?? change.before?.moduleTitle)
        .filter((title): title is string => Boolean(title)),
    )
    return [
      `${added} criteria added`,
      `${modified} criterion modified`,
      `${removed} criteria removed`,
      [...groups].join(', '),
    ]
      .filter((part) => part && !part.startsWith('0 '))
      .join(' - ')
  }
  function renderProposal(proposal: AcProposal) {
    return (
      <div className="rounded-[10px] border border-border bg-surface-elevated p-3">
        <p className="text-[12px] font-medium text-foreground">Proposed changes</p>
        <p className="mt-1 text-[11px] text-foreground-secondary">{proposalSummary(proposal)}</p>
        {proposal.status === 'ready' || proposal.status === 'apply-failed' ? (
          <button
            type="button"
            onClick={() => onReviewProposal(proposal.id)}
            className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-accent hover:underline"
          >
            {proposal.status === 'apply-failed' ? 'Retry changes' : 'Review changes'}
            <ArrowRight className="size-3" aria-hidden="true" />
          </button>
        ) : null}
        {proposal.status === 'applied' ? (
          <p className="mt-2 text-[11px] font-medium text-diff-add-text">Applied</p>
        ) : null}
        {proposal.status === 'discarded' ? (
          <p className="mt-2 text-[11px] text-foreground-muted">Discarded</p>
        ) : null}
        {proposal.status === 'outdated' ? (
          <p className="mt-2 rounded-[6px] border border-amber-500/35 bg-amber-500/10 p-2 text-[11px] text-amber-600 dark:text-amber-300">
            Proposal outdated - criteria changed after generation.
          </p>
        ) : null}
        {proposal.status === 'apply-failed' ? (
          <p className="mt-2 rounded-[6px] border border-danger/35 bg-danger-soft/40 p-2 text-[11px] text-danger-text">
            Couldn&apos;t apply changes. Review the current artifact and retry.
          </p>
        ) : null}
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col bg-surface" data-testid="ac-assistant-panel">
      <div className="flex h-11 shrink-0 items-center justify-between border-b border-border px-3">
        <span className="text-[12px] font-medium text-foreground">AI assistant</span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Close assistant"
            onClick={onClose}
            className="inline-flex size-6 items-center justify-center rounded-[5px] text-foreground-secondary hover:bg-surface-hover"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
      {selectedContext ? (
        <div className="border-b border-border bg-accent-soft/30 px-3 py-2">
          <div className="flex items-center justify-between gap-2">
            <span className="min-w-0 truncate text-[11px] text-foreground-secondary">
              Context: {selectedContext.criterionId ?? selectedContext.title} -{' '}
              {selectedContext.title}
            </span>
            <button
              type="button"
              onClick={onClearContext}
              className="shrink-0 text-[11px] text-accent hover:underline"
            >
              Clear
            </button>
          </div>
          <p className="mt-0.5 truncate text-[10px] text-foreground-muted">
            {selectedContext.featureId ?? 'No feature'} -{' '}
            {selectedContext.sourceRequirementIds.join(', ') || 'No source requirement'}
          </p>
        </div>
      ) : null}

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-3">
        {conversation.messages.length === 0 ? (
          <p className="text-[12px] leading-[19px] text-foreground-secondary">
            Ask about acceptance criteria, requirement coverage, or request new scenarios.
          </p>
        ) : null}
        {conversation.messages.map((message) => (
          <div key={message.id} className="space-y-2">
            <div
              className={
                message.role === 'user'
                  ? 'rounded-[9px] bg-accent-soft px-2.5 py-2 text-[12px] text-foreground'
                  : 'text-[12px] leading-[19px] text-foreground-secondary'
              }
            >
              {message.content}
            </div>
            {message.proposalId
              ? proposalById.has(message.proposalId)
                ? renderProposal(proposalById.get(message.proposalId)!)
                : null
              : null}
          </div>
        ))}
        {isGenerating ? (
          <p className="text-[12px] text-foreground-muted">Generating response...</p>
        ) : null}
        {error ? (
          <div className="rounded-[8px] border border-danger/35 bg-danger-soft/40 p-2.5">
            <p className="text-[12px] text-danger">{error.message}</p>
            <div className="mt-2 flex gap-3 text-[11px] text-accent">
              <button type="button" onClick={onRetry}>
                Try again
              </button>
              <button type="button" onClick={onDismissError}>
                Dismiss
              </button>
            </div>
          </div>
        ) : null}
      </div>

      <div className="shrink-0 border-t border-border px-3 py-2.5">
        <div className="mb-2 flex flex-wrap gap-1.5">
          {QUICK_ACTIONS.map((action) => (
            <button
              key={action.id}
              type="button"
              disabled={isGenerating}
              onClick={() => onQuickAction(action.id)}
              className="rounded-[6px] border border-border px-2 py-1 text-[10px] text-foreground-secondary hover:border-accent hover:text-accent disabled:opacity-50"
            >
              {action.label}
            </button>
          ))}
        </div>
        <form
          onSubmit={(event) => {
            event.preventDefault()
            const trimmed = composerValue.trim()
            if (trimmed.length > 0) {
              onSend(trimmed)
            }
          }}
          className="flex items-end gap-2"
        >
          <textarea
            aria-label="Ask about acceptance criteria"
            rows={2}
            value={composerValue}
            onChange={(event) => onComposerChange(event.target.value)}
            placeholder="Ask anything about these acceptance criteria..."
            className="min-h-[46px] flex-1 resize-none rounded-[8px] border border-border-input bg-input-bg p-2 text-[12px] text-foreground placeholder:text-foreground-muted focus-visible:outline-none focus-visible:border-accent"
          />
          {isGenerating ? (
            <button
              type="button"
              aria-label="Stop generating"
              onClick={onStop}
              className="inline-flex size-8 items-center justify-center rounded-[7px] bg-surface-muted text-foreground hover:text-danger"
            >
              <Square className="size-3" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="submit"
              aria-label="Send instruction"
              disabled={composerValue.trim().length === 0}
              className="inline-flex size-8 items-center justify-center rounded-[7px] bg-accent text-accent-foreground disabled:opacity-40"
            >
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </button>
          )}
        </form>
      </div>
    </div>
  )
}
