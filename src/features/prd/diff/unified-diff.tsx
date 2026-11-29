import { AlertTriangle, RefreshCw, X } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/cn'
import type { PrdProposal } from '@/schemas/prd'
import type { PrdDiffResult } from './document-diff'
import { SideBySideDiff } from './side-by-side-diff'

export type DiffReviewProps =
  | {
      mode: 'proposal'
      proposal: PrdProposal
      diff: PrdDiffResult
      isOutdated: boolean
      isApplying: boolean
      onClose: () => void
      onDiscard: (proposalId: string) => void
      onApply: (proposalId: string) => void
      onRegenerate: (proposal: PrdProposal) => void
    }
  | {
      mode: 'version-comparison'
      versionLabel: string
      diff: PrdDiffResult
      isRestoring: boolean
      onClose: () => void
      onRestoreVersion: () => void
    }

export function DiffReviewSurface(props: DiffReviewProps) {
  const [viewMode, setViewMode] = useState<'unified' | 'side-by-side'>('unified')
  const [selectedSectionId, setSelectedSectionId] = useState<string | null>(
    props.diff.changedSections[0]?.sectionId ?? null,
  )

  const changedCount = props.diff.changedSections.length
  const isProposal = props.mode === 'proposal'
  const showOutdated = isProposal && (props.isOutdated || props.proposal.status === 'outdated')
  const showApplyError = isProposal && props.proposal.status === 'apply-failed'

  return (
    <div
      data-testid="prd-diff-review"
      className="flex min-h-0 flex-1 flex-col overflow-hidden bg-surface"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5 sm:px-6">
        <div className="min-w-0">
          <h2 className="text-[14px] font-medium text-foreground">
            {isProposal
              ? 'Review proposed changes'
              : `Comparing ${props.versionLabel} with current version`}
          </h2>
          <p className="text-[12px] text-foreground-secondary">
            {changedCount} {changedCount === 1 ? 'section' : 'sections'} modified
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => setViewMode((prev) => (prev === 'unified' ? 'side-by-side' : 'unified'))}
            className="hidden h-7 px-2.5 text-[12px] sm:inline-flex"
          >
            {viewMode === 'unified' ? 'Side-by-side' : 'Unified view'}
          </Button>
          <button
            type="button"
            aria-label="Close review"
            onClick={props.onClose}
            className="inline-flex h-7 items-center gap-1 rounded-[6px] px-2 text-[12px] font-medium text-foreground-secondary hover:bg-surface-hover hover:text-foreground"
          >
            <span>Close</span>
            <X className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Outdated / Apply Error Banner */}
      {showOutdated ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-[12px] sm:px-6"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="size-4 shrink-0 text-amber-500" aria-hidden="true" />
            <span className="font-medium text-foreground">
              Proposal outdated — document changed
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" size="sm" variant="secondary" onClick={props.onClose}>
              Review updated document
            </Button>
            {isProposal ? (
              <Button
                type="button"
                size="sm"
                variant="primary"
                onClick={() => props.onRegenerate(props.proposal)}
                className="gap-1.5"
              >
                <RefreshCw className="size-3" aria-hidden="true" />
                <span>Regenerate</span>
              </Button>
            ) : null}
          </div>
        </div>
      ) : showApplyError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 border-b border-danger/35 bg-danger-soft/25 px-4 py-2 text-[12px] sm:px-6"
        >
          <span className="font-medium text-danger-text">
            Couldn&apos;t apply these changes. Please try again.
          </span>
        </div>
      ) : null}

      {/* Changed Sections Rail + Diff Body */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {props.diff.changedSections.length > 0 ? (
          <nav
            aria-label="Changed sections"
            className="hidden w-[210px] shrink-0 overflow-y-auto border-r border-border p-3 md:block"
          >
            <p className="mb-2 px-2 text-[11px] font-medium text-foreground-muted">
              Changed sections
            </p>
            <div className="space-y-0.5">
              {props.diff.changedSections.map((sec) => {
                const active = selectedSectionId === sec.sectionId
                return (
                  <button
                    key={sec.sectionId}
                    type="button"
                    onClick={() => setSelectedSectionId(sec.sectionId)}
                    className={cn(
                      'flex w-full items-center rounded-[6px] px-2 py-1.5 text-left text-[12px] transition-colors',
                      active
                        ? 'bg-surface-selected font-medium text-foreground'
                        : 'text-foreground-secondary hover:bg-surface-hover hover:text-foreground',
                    )}
                  >
                    <span className="truncate">{sec.heading}</span>
                  </button>
                )
              })}
            </div>
          </nav>
        ) : null}

        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="mx-auto max-w-[820px]">
            {props.diff.changedSections.length === 0 ? (
              <div className="rounded-[10px] border border-border bg-surface-subtle p-6 text-center text-[13px] text-foreground-secondary">
                No differences detected between these versions.
              </div>
            ) : viewMode === 'side-by-side' ? (
              <SideBySideDiff
                changedSections={props.diff.changedSections}
                activeSectionId={selectedSectionId}
                originalLabel={isProposal ? 'Original document' : `${props.versionLabel}`}
                proposedLabel={isProposal ? 'Proposed document' : 'Current version'}
              />
            ) : (
              <div className="space-y-4">
                {props.diff.changedSections.map((sec) => (
                  <section
                    key={sec.sectionId}
                    data-diff-section={sec.sectionId}
                    className="overflow-hidden rounded-[10px] border border-border bg-surface"
                  >
                    <header className="flex items-center justify-between border-b border-border bg-surface-subtle px-3.5 py-2">
                      <h3 className="text-[13px] font-medium text-foreground">{sec.heading}</h3>
                      <span className="rounded bg-surface-selected px-1.5 py-0.5 text-[10px] font-medium uppercase text-foreground-secondary">
                        {sec.status}
                      </span>
                    </header>

                    <div className="divide-y divide-border-subtle p-3 text-[13px] leading-[20px]">
                      {sec.changes
                        .filter((change) => change.kind !== 'unchanged')
                        .map((change, idx) => (
                          <div
                            key={idx}
                            className={cn(
                              'my-1 rounded-[7px] px-3 py-2',
                              change.kind === 'added'
                                ? 'bg-diff-add-bg text-diff-add-text'
                                : 'bg-diff-remove-bg text-diff-remove-text',
                            )}
                          >
                            {change.lines.map((line, lIdx) => (
                              <div key={lIdx} className="flex items-start gap-2">
                                <span
                                  aria-label={change.kind === 'added' ? 'Added' : 'Removed'}
                                  className="select-none font-mono font-semibold"
                                >
                                  {change.kind === 'added' ? '+' : '−'}
                                </span>
                                <span className="min-w-0 flex-1 break-words">{line}</span>
                              </div>
                            ))}
                          </div>
                        ))}
                    </div>
                  </section>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Footer Actions */}
      <div className="flex shrink-0 items-center justify-end gap-2.5 border-t border-border bg-surface px-4 py-3 sm:px-6">
        {isProposal ? (
          <>
            <Button
              type="button"
              variant="secondary"
              disabled={props.isApplying}
              onClick={() => props.onDiscard(props.proposal.id)}
            >
              Discard
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={showOutdated || props.isApplying}
              onClick={() => props.onApply(props.proposal.id)}
            >
              {props.isApplying ? 'Applying...' : showApplyError ? 'Retry' : 'Apply changes'}
            </Button>
          </>
        ) : (
          <>
            <Button type="button" variant="secondary" onClick={props.onClose}>
              Back to preview
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={props.isRestoring}
              onClick={props.onRestoreVersion}
            >
              {props.isRestoring ? 'Restoring...' : 'Restore this version'}
            </Button>
          </>
        )}
      </div>
    </div>
  )
}
