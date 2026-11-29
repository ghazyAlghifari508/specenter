import { ArrowRight, CheckCircle2, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { PrdProposal } from '@/schemas/prd'

export interface ProposalCardProps {
  proposal: PrdProposal
  onReviewChanges: (proposalId: string) => void
  onReviewUpdatedDocument: () => void
  onRegenerateProposal: (proposal: PrdProposal) => void
  onRetryApply: (proposalId: string) => void
}

export function ProposalCard({
  proposal,
  onReviewChanges,
  onReviewUpdatedDocument,
  onRegenerateProposal,
  onRetryApply,
}: ProposalCardProps) {
  const count = proposal.affectedSections.length

  return (
    <div className="rounded-[10px] border border-border bg-surface-elevated p-3 text-[12px]">
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium text-foreground">Proposed changes</span>
        <span className="text-foreground-secondary">
          {count} {count === 1 ? 'section' : 'sections'}
        </span>
      </div>

      {count > 0 ? (
        <ul className="mt-1.5 space-y-0.5 text-foreground-secondary">
          {proposal.affectedSections.map((sec) => (
            <li key={sec.sectionId} className="truncate">
              - {sec.heading}
            </li>
          ))}
        </ul>
      ) : null}

      {proposal.status === 'ready' ? (
        <div className="mt-2.5 flex justify-end">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => onReviewChanges(proposal.id)}
            className="h-7 gap-1 px-2.5 text-[11px]"
          >
            <span>Review changes</span>
            <ArrowRight className="size-3" aria-hidden="true" />
          </Button>
        </div>
      ) : null}

      {proposal.status === 'applied' ? (
        <div className="mt-2.5 flex items-center gap-1.5 font-medium text-diff-add-text">
          <CheckCircle2 className="size-3.5" aria-hidden="true" />
          <span>Applied to PRD</span>
        </div>
      ) : null}

      {proposal.status === 'discarded' ? (
        <p className="mt-2.5 font-medium text-foreground-muted">Discarded</p>
      ) : null}

      {proposal.status === 'outdated' ? (
        <div className="mt-2.5 space-y-2 rounded-[7px] border border-amber-500/35 bg-amber-500/10 p-2">
          <p className="font-medium text-foreground">Proposal outdated — document changed</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onReviewUpdatedDocument}
              className="text-[11px] font-medium text-accent underline underline-offset-2"
            >
              Review updated document
            </button>
            <button
              type="button"
              onClick={() => onRegenerateProposal(proposal)}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-foreground underline underline-offset-2"
            >
              <RefreshCw className="size-3" aria-hidden="true" />
              <span>Regenerate</span>
            </button>
          </div>
        </div>
      ) : null}

      {proposal.status === 'apply-failed' ? (
        <div className="mt-2.5 space-y-2 rounded-[7px] border border-danger/35 bg-danger-soft/30 p-2">
          <p className="text-danger-text">Couldn&apos;t apply these changes. Please try again.</p>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => onRetryApply(proposal.id)}
            className="h-6 px-2 text-[11px]"
          >
            Retry
          </Button>
        </div>
      ) : null}
    </div>
  )
}
