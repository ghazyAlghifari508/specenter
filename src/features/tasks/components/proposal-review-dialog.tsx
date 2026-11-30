import { useState } from 'react'
import { AlertTriangle, Check, GitBranch, Minus, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { cn } from '@/lib/cn'
import {
  computeGraphReview,
  computeTaskDetailsDiff,
  validateTaskPlanProposal,
} from '../domain/task-proposal'
import { useTaskWorkspaceStore } from '../store/task-workspace-store'

export interface ProposalReviewDialogProps {
  proposalId: string | null
  onOpenChange: (open: boolean) => void
}

export function ProposalReviewDialog({ proposalId, onOpenChange }: ProposalReviewDialogProps) {
  const workspace = useTaskWorkspaceStore((state) => state.workspace)
  const apply = useTaskWorkspaceStore((state) => state.applyProposal)
  const discard = useTaskWorkspaceStore((state) => state.discardProposal)
  const proposal = workspace?.proposals.find((item) => item.id === proposalId)
  const [tab, setTab] = useState<'graph' | 'details'>('graph')
  if (!workspace || !proposal) {
    return null
  }
  const validation = validateTaskPlanProposal(workspace, proposal)
  const details = computeTaskDetailsDiff(workspace, proposal)
  const graph = computeGraphReview(workspace, proposal)
  const byId = new Map(workspace.tasks.map((task) => [task.id, task]))

  function applyProposal() {
    if (apply(proposal!.id)) {
      onOpenChange(false)
    }
  }

  return (
    <Dialog open={Boolean(proposalId)} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] w-[680px] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Review proposed task changes</DialogTitle>
          <DialogDescription>{proposal.instruction}</DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap gap-2 text-[11px]">
          <SummaryPill label="Added" value={proposal.summary.added} tone="success" />
          <SummaryPill label="Replaced" value={proposal.summary.replaced} tone="accent" />
          <SummaryPill label="Modified" value={proposal.summary.modified} />
          <SummaryPill label="Removed" value={proposal.summary.removed} tone="danger" />
          <SummaryPill label="Dependency changes" value={proposal.summary.dependencyChanges} />
        </div>

        <div
          role="tablist"
          aria-label="Proposal review mode"
          className="flex gap-1 border-b border-border"
        >
          {(
            [
              ['graph', 'Graph changes'],
              ['details', 'Task details'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={cn(
                '-mb-px border-b-2 px-3 py-1.5 text-[12px]',
                tab === id
                  ? 'border-accent text-foreground'
                  : 'border-transparent text-foreground-muted hover:text-foreground',
              )}
            >
              {label}
            </button>
          ))}
        </div>

        {!validation.valid ? (
          <div className="flex items-start gap-2 rounded-[8px] border border-danger/30 bg-danger-subtle p-2.5 text-[12px] text-danger-text">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {validation.reason}
          </div>
        ) : null}

        <section className={tab === 'details' ? '' : 'hidden'}>
          <h3 className="mb-1.5 text-[11px] font-medium uppercase tracking-[0.06em] text-foreground-muted">
            Task details
          </h3>
          <div className="space-y-2">
            {details.map((row) => (
              <div
                key={`${row.taskId}-${row.kind}`}
                className="rounded-[8px] border border-border bg-surface p-2.5"
              >
                <div className="flex items-center gap-2">
                  <ChangeKind kind={row.kind} />
                  <span className="font-mono text-[10px] text-foreground-muted">
                    {row.displayId}
                  </span>
                  <span className="truncate text-[12px] font-medium text-foreground">
                    {row.title}
                  </span>
                </div>
                {row.fields.length === 0 ? (
                  <p className="mt-1.5 text-[11px] text-foreground-muted">No field changes.</p>
                ) : (
                  <ul className="mt-1.5 space-y-1 text-[11px]">
                    {row.fields.map((field) => (
                      <li key={field.field} className="flex flex-col gap-0.5">
                        <span className="text-foreground-muted">{field.field}</span>
                        <span className="line-through text-foreground-muted">
                          {field.before || '—'}
                        </span>
                        <span className="text-foreground">{field.after || '—'}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </section>

        <section className={tab === 'graph' ? '' : 'hidden'}>
          <h3 className="mb-1.5 flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.06em] text-foreground-muted">
            <GitBranch className="size-3.5" aria-hidden="true" />
            Affected graph
          </h3>
          <div className="mb-1.5 grid grid-cols-2 gap-2 text-[10px] uppercase tracking-[0.06em] text-foreground-muted">
            <span>Before</span>
            <span>After</span>
          </div>
          <div className="rounded-[8px] border border-border bg-surface p-2.5 text-[11px]">
            <p className="text-foreground-secondary">
              {graph.nodes.length} affected tasks — {graph.edges.length} affected relationships
            </p>
            <ul className="mt-2 space-y-1">
              {graph.edges.map((edge) => (
                <li
                  key={`${edge.source}-${edge.target}-${edge.state}`}
                  className="flex items-center gap-2"
                >
                  <span
                    className={cn(
                      'inline-flex size-4 items-center justify-center rounded',
                      edge.state === 'added'
                        ? 'bg-success-subtle text-success-text'
                        : edge.state === 'removed'
                          ? 'bg-danger-subtle text-danger-text'
                          : 'bg-surface-hover text-foreground-muted',
                    )}
                  >
                    {edge.state === 'added' ? (
                      <Plus className="size-3" />
                    ) : edge.state === 'removed' ? (
                      <Minus className="size-3" />
                    ) : (
                      <Check className="size-3" />
                    )}
                  </span>
                  <span className="text-foreground-secondary">
                    {byId.get(edge.source)?.displayId ?? edge.source} →{' '}
                    {byId.get(edge.target)?.displayId ??
                      proposal.changes.find((change) => change.targetTaskId === edge.target)?.task
                        ?.displayId ??
                      edge.target}
                  </span>
                  <span className="text-foreground-muted">{edge.state}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <DialogFooter>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              discard(proposal.id)
              onOpenChange(false)
            }}
          >
            Discard
          </Button>
          <Button size="sm" disabled={!validation.valid} onClick={applyProposal}>
            Apply changes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function SummaryPill({
  label,
  value,
  tone,
}: {
  label: string
  value: number
  tone?: 'success' | 'accent' | 'danger'
}) {
  return (
    <span
      className={cn(
        'rounded-full border border-border-subtle px-2 py-0.5 text-foreground-secondary',
        tone === 'success' && 'text-success-text',
        tone === 'accent' && 'text-accent-text',
        tone === 'danger' && 'text-danger-text',
      )}
    >
      {value} {label}
    </span>
  )
}

function ChangeKind({ kind }: { kind: string }) {
  const icon =
    kind === 'add' ? (
      <Plus className="size-3 text-success-text" />
    ) : kind === 'remove' ? (
      <Minus className="size-3 text-danger-text" />
    ) : (
      <Check className="size-3 text-accent-text" />
    )
  return (
    <span className="inline-flex items-center gap-1 text-[10px] text-foreground-muted">
      {icon}
      {kind}
    </span>
  )
}
