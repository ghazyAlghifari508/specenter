import { Link } from '@tanstack/react-router'
import { Plus, RefreshCw, Square, X } from 'lucide-react'
import { BrandMark } from '@/components/shared/brand-mark'
import { Button, getButtonClassName } from '@/components/ui/button'
import type { PrdConversation, PrdProposal, SelectedPrdContext } from '@/schemas/prd'
import type { PrdContextualAction, PrdQuickAction } from '@/services/prd-assistant'
import { AssistantComposer } from './assistant-composer'
import { ProposalCard } from './proposal-card'

export interface AssistantFailureState {
  kind: 'failed' | 'insufficient-usage' | 'offline'
  message: string
  canUpgrade?: boolean
  lastInstruction?: string
}

export interface AssistantPanelProps {
  conversation: PrdConversation
  composerValue: string
  selectedContext: SelectedPrdContext | null
  isGenerating: boolean
  errorState: AssistantFailureState | null
  onClose: () => void
  onNewConversation: () => void
  onComposerChange: (val: string) => void
  onSendInstruction: (instruction: string) => void
  onTriggerQuickAction: (action: PrdQuickAction) => void
  onRunContextualAction: (action: PrdContextualAction) => void
  onClearContext: () => void
  onStopGenerating: () => void
  onRetryLastRequest: () => void
  onDismissError: () => void
  onReviewChanges: (proposalId: string) => void
  onReviewUpdatedDocument: () => void
  onRegenerateProposal: (proposal: PrdProposal) => void
  onRetryApplyProposal: (proposalId: string) => void
}

const QUICK_ACTIONS: ReadonlyArray<{ id: PrdQuickAction; label: string }> = [
  { id: 'review', label: 'Review product requirements' },
  { id: 'missing', label: 'Find missing requirements' },
  { id: 'improve', label: 'Improve a section' },
  { id: 'scope', label: 'Check scope consistency' },
]

export function AssistantPanel({
  conversation,
  composerValue,
  selectedContext,
  isGenerating,
  errorState,
  onClose,
  onNewConversation,
  onComposerChange,
  onSendInstruction,
  onTriggerQuickAction,
  onRunContextualAction,
  onClearContext,
  onStopGenerating,
  onRetryLastRequest,
  onDismissError,
  onReviewChanges,
  onReviewUpdatedDocument,
  onRegenerateProposal,
  onRetryApplyProposal,
}: AssistantPanelProps) {
  const proposalById = new Map(conversation.proposals.map((p) => [p.id, p]))
  const hasMessages = conversation.messages.length > 0

  return (
    <div className="flex h-full flex-col overflow-hidden bg-surface text-foreground">
      {/* Header */}
      <div className="flex h-11 shrink-0 items-center justify-between border-b border-border px-3.5">
        <h2 className="text-[13px] font-medium text-foreground">AI assistant</h2>
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="New conversation"
            title="New conversation"
            onClick={onNewConversation}
            className="inline-flex size-7 items-center justify-center rounded-[6px] text-foreground-secondary hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
          >
            <Plus className="size-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Close AI assistant"
            onClick={onClose}
            className="inline-flex size-7 items-center justify-center rounded-[6px] text-foreground-secondary hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Scrollable Conversation Area */}
      <div className="min-h-0 flex-1 overflow-y-auto p-3.5">
        {!hasMessages && !isGenerating ? (
          <div className="space-y-3 pt-4">
            <p className="text-[13px] font-medium text-foreground">How can I help with your PRD?</p>
            <div className="flex flex-col gap-1.5">
              {QUICK_ACTIONS.map((qa) => (
                <button
                  key={qa.id}
                  type="button"
                  onClick={() => onTriggerQuickAction(qa.id)}
                  className="rounded-[8px] border border-border bg-surface-subtle px-3 py-2 text-left text-[12px] font-medium text-foreground transition-colors hover:border-accent hover:bg-surface-hover"
                >
                  {qa.label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {conversation.messages.map((msg) => {
              const linkedProposal = msg.proposalId ? proposalById.get(msg.proposalId) : null
              if (msg.role === 'user') {
                return (
                  <div key={msg.id} className="flex justify-end">
                    <div className="max-w-[88%] rounded-[10px] bg-surface-selected px-3 py-2 text-[12px] leading-[18px] text-foreground">
                      {msg.selectedContext ? (
                        <p className="mb-1 text-[10px] font-medium text-foreground-secondary">
                          Context: {msg.selectedContext.sectionTitle}
                        </p>
                      ) : null}
                      <p className="whitespace-pre-wrap">{msg.content}</p>
                    </div>
                  </div>
                )
              }

              return (
                <div key={msg.id} className="space-y-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-foreground-secondary">
                    <BrandMark size={22} />
                    <span>Specenter</span>
                  </div>
                  <p className="text-[12px] leading-[19px] text-foreground whitespace-pre-wrap">
                    {msg.content}
                  </p>
                  {linkedProposal ? (
                    <ProposalCard
                      proposal={linkedProposal}
                      onReviewChanges={onReviewChanges}
                      onReviewUpdatedDocument={onReviewUpdatedDocument}
                      onRegenerateProposal={onRegenerateProposal}
                      onRetryApply={onRetryApplyProposal}
                    />
                  ) : null}
                </div>
              )
            })}

            {isGenerating ? (
              <div
                aria-live="polite"
                className="flex items-center justify-between gap-2 rounded-[9px] border border-border bg-surface-subtle px-3 py-2 text-[12px]"
              >
                <span className="text-foreground-secondary">Generating...</span>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={onStopGenerating}
                  className="h-7 gap-1 px-2 text-[11px]"
                >
                  <Square className="size-3 fill-current" aria-hidden="true" />
                  <span>Stop</span>
                </Button>
              </div>
            ) : null}
          </div>
        )}

        {errorState ? (
          <div
            role="alert"
            className="mt-3 space-y-2 rounded-[9px] border border-danger/35 bg-danger-soft/25 p-3 text-[12px]"
          >
            <p className="font-medium text-foreground">
              {errorState.kind === 'insufficient-usage'
                ? 'Not enough AI usage'
                : "Couldn't complete your request."}
            </p>
            <p className="text-foreground-secondary">{errorState.message}</p>
            <div className="flex flex-wrap gap-2">
              {errorState.kind === 'insufficient-usage' && errorState.canUpgrade ? (
                <Link
                  to="/pricing"
                  className={getButtonClassName({ variant: 'primary', size: 'sm' })}
                >
                  View plans
                </Link>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={onRetryLastRequest}
                  className="h-7 gap-1 px-2.5 text-[11px]"
                >
                  <RefreshCw className="size-3" aria-hidden="true" />
                  <span>Retry</span>
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={onDismissError}
                className="h-7 px-2 text-[11px]"
              >
                Back to document
              </Button>
            </div>
          </div>
        ) : null}
      </div>

      <AssistantComposer
        value={composerValue}
        selectedContext={selectedContext}
        isGenerating={isGenerating}
        onChange={onComposerChange}
        onSubmit={onSendInstruction}
        onClearContext={onClearContext}
        onRunContextualAction={onRunContextualAction}
      />
    </div>
  )
}
