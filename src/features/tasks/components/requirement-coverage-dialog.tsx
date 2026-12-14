import { Fragment, useState } from 'react'
import { ChevronDown, ChevronRight, ExternalLink } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { cn } from '@/lib/cn'
import {
  COVERAGE_STATE_INDICATORS,
  type CoverageArtifactKind,
  type CoverageCell,
  type CoverageEvidenceItem,
  type CoverageFeatureRow,
  type CoverageSourceTarget,
  type RequirementCoverageModel,
} from '../domain/requirement-coverage'

/**
 * R39.5 (§5, §6, §12, §28) — Requirement Coverage dialog.
 *
 * A read-only inspection surface over the committed planning artifacts: it
 * opens no write path, acknowledges nothing, and preserves the Build context
 * behind it (view, selection, viewport) because source navigation is the only
 * way out. Coverage ≠ readiness ≠ progress; the dialog never presents
 * structural references as implementation success.
 */

export interface RequirementCoverageDialogProps {
  open: boolean
  model: RequirementCoverageModel | null
  onOpenChange: (open: boolean) => void
  onNavigate: (target: CoverageSourceTarget) => void
}

const ARTIFACT_COLUMNS: Array<{ kind: CoverageArtifactKind; label: string }> = [
  { kind: 'spec', label: 'Spec' },
  { kind: 'ac', label: 'AC' },
  { kind: 'design', label: 'Design' },
  { kind: 'build', label: 'Build' },
]

const STATE_STYLES: Record<CoverageCell['state'], string> = {
  linked: 'text-success-text',
  missing: 'text-foreground-secondary',
  'not-applicable': 'text-foreground-secondary',
  'not-generated': 'text-foreground-secondary',
  unavailable: 'text-warning-text',
  'needs-review': 'text-warning-text',
}

function EvidenceButton({
  item,
  onNavigate,
}: {
  item: CoverageEvidenceItem
  onNavigate: (target: CoverageSourceTarget) => void
}) {
  const relationSuffix =
    item.relation === 'indirect'
      ? ' (indirect)'
      : item.relation === 'verification-only'
        ? ' (verification only)'
        : ''
  const label = `${item.label}${relationSuffix}`
  const target = item.target
  const content = (
    <>
      <span className="min-w-0 truncate">{label}</span>
      {item.target ? (
        <ExternalLink className="size-3 shrink-0 opacity-60" aria-hidden="true" />
      ) : null}
    </>
  )
  const className =
    'inline-flex max-w-full items-center gap-1.5 rounded-[6px] px-2 py-1 text-left text-[12px] leading-[17px] text-foreground transition-colors hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-accent'
  return (
    <li className="min-w-0">
      {target ? (
        <button
          type="button"
          className={className}
          title={item.note ?? item.label}
          aria-label={`Open ${label}${item.note ? ` — ${item.note}` : ''}`}
          onClick={() => onNavigate(target)}
        >
          {content}
        </button>
      ) : (
        <span className={className} title={item.note ?? item.label}>
          {content}
        </span>
      )}
      {item.note ? (
        <p className="pl-2 text-[11px] leading-[15px] text-foreground-secondary">{item.note}</p>
      ) : null}
    </li>
  )
}

function CellIndicator({
  featureTitle,
  artifactLabel,
  cell,
  expanded,
  onToggle,
}: {
  featureTitle: string
  artifactLabel: string
  cell: CoverageCell
  expanded: boolean
  onToggle: () => void
}) {
  const indicator = COVERAGE_STATE_INDICATORS[cell.state]
  const accessibleLabel = `${featureTitle}: ${artifactLabel} — ${indicator.label}${cell.note ? `. ${cell.note}` : ''}`
  const content = (
    <>
      <span aria-hidden="true" className={cn('text-[13px] leading-none', STATE_STYLES[cell.state])}>
        {indicator.symbol}
      </span>
      <span className="sr-only">{accessibleLabel}</span>
    </>
  )
  const tooltip = cell.note ?? `${artifactLabel}: ${indicator.label}`
  if (cell.evidence.length > 0) {
    return (
      <button
        type="button"
        className="inline-flex min-w-9 items-center justify-center rounded-[6px] px-2 py-1 transition-colors hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-accent"
        aria-label={accessibleLabel}
        aria-expanded={expanded}
        title={tooltip}
        onClick={onToggle}
      >
        {content}
      </button>
    )
  }
  return (
    <span
      className="inline-flex min-w-9 items-center justify-center px-2 py-1"
      aria-label={accessibleLabel}
      title={tooltip}
    >
      {content}
    </span>
  )
}

function FeatureEvidence({
  row,
  onNavigate,
}: {
  row: CoverageFeatureRow
  onNavigate: (target: CoverageSourceTarget) => void
}) {
  const artifactCells: Array<{ label: string; cell: CoverageCell }> = [
    { label: 'Spec', cell: row.spec },
    { label: 'Acceptance Criteria', cell: row.ac },
    { label: 'Design', cell: row.design },
    { label: 'Build', cell: row.build },
  ]
  return (
    <div className="grid gap-3 px-3 py-3 sm:grid-cols-2 lg:grid-cols-4">
      {artifactCells.map(({ label, cell }) => (
        <div key={label} className="min-w-0">
          <p className="mb-1 text-[11px] font-medium tracking-wide text-foreground-secondary uppercase">
            {label} — {COVERAGE_STATE_INDICATORS[cell.state].label}
          </p>
          {cell.note ? (
            <p className="mb-1 text-[11px] leading-[15px] text-foreground-secondary">{cell.note}</p>
          ) : null}
          {cell.evidence.length > 0 ? (
            <ul className="flex flex-col gap-0.5">
              {cell.evidence.map((item) => (
                <EvidenceButton key={item.id} item={item} onNavigate={onNavigate} />
              ))}
            </ul>
          ) : (
            <p className="text-[12px] text-foreground-secondary">No linked evidence.</p>
          )}
        </div>
      ))}
      {row.criterionEvidence.length > 0 ? (
        <div className="min-w-0 sm:col-span-2 lg:col-span-4">
          <p className="mb-1 text-[11px] font-medium tracking-wide text-foreground-secondary uppercase">
            Acceptance criteria detail
          </p>
          <ul className="flex flex-col gap-0.5">
            {row.criterionEvidence.map((entry) => (
              <EvidenceButton
                key={entry.criterionId}
                item={{
                  id: `criterion:${entry.criterionId}`,
                  label: `${entry.displayId} — ${entry.title}`,
                  relation: entry.indirect ? 'indirect' : 'direct',
                  note: entry.hasImplementationReference
                    ? 'Has an implementation task reference'
                    : entry.verificationOnly
                      ? 'Only verification tasks reference this criterion'
                      : 'No Build task references this criterion',
                  target: { artifact: 'ac', criterionId: entry.criterionId },
                }}
                onNavigate={onNavigate}
              />
            ))}
          </ul>
        </div>
      ) : null}
      {row.subfeatures.length > 0 ? (
        <div className="min-w-0 sm:col-span-2 lg:col-span-4">
          <p className="mb-1 text-[11px] font-medium tracking-wide text-foreground-secondary uppercase">
            Subfeatures
          </p>
          <ul className="flex flex-col gap-1">
            {row.subfeatures.map((subfeature) => (
              <li key={subfeature.subfeatureId} className="text-[12px] text-foreground">
                <span className="font-medium">{subfeature.title}</span>
                <span className="text-foreground-secondary">
                  {' '}
                  — Build:{' '}
                  {subfeature.buildState === 'linked'
                    ? 'linked'
                    : subfeature.buildState === 'missing'
                      ? 'missing'
                      : 'unavailable'}
                </span>
                {subfeature.buildEvidence.length > 0 ? (
                  <ul className="mt-0.5 flex flex-col gap-0.5 pl-2">
                    {subfeature.buildEvidence.map((item) => (
                      <EvidenceButton key={item.id} item={item} onNavigate={onNavigate} />
                    ))}
                  </ul>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  )
}

export function RequirementCoverageDialog({
  open,
  model,
  onOpenChange,
  onNavigate,
}: RequirementCoverageDialogProps) {
  const [filter, setFilter] = useState<'all' | 'gaps'>('all')
  const [expandedFeatureId, setExpandedFeatureId] = useState<string | null>(null)

  const visibleGroups = (model?.groups ?? [])
    .map((group) => ({
      ...group,
      features: filter === 'gaps' ? group.features.filter((row) => row.hasGap) : group.features,
    }))
    .filter((group) => group.features.length > 0)

  const handleNavigate = (target: CoverageSourceTarget) => {
    onNavigate(target)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="!w-[920px] !max-w-[calc(100vw-2rem)] !max-h-[88dvh] !gap-3 overflow-hidden p-5">
        <DialogHeader>
          <DialogTitle className="!text-[18px] !leading-6 !font-semibold">
            Requirement coverage
          </DialogTitle>
          <DialogDescription>
            {model?.summary.summaryText ?? 'Requirement coverage cannot be calculated yet.'} This
            checks planning relationships, not implementation results.
          </DialogDescription>
        </DialogHeader>

        {model?.status === 'unavailable' ? (
          <div className="rounded-[8px] border border-border bg-surface px-4 py-3 text-[13px] text-foreground-secondary">
            {model.unavailableReason ??
              'Scope coverage cannot be calculated because the confirmed feature hierarchy is unavailable for this project.'}
          </div>
        ) : model ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <SegmentedControl
                ariaLabel="Coverage feature filter"
                size="sm"
                value={filter}
                onValueChange={setFilter}
                options={[
                  { value: 'all', label: 'All features' },
                  { value: 'gaps', label: 'With gaps' },
                ]}
              />
              <p className="text-[12px] text-foreground-secondary">
                <span aria-hidden="true">
                  ✓ Linked · — Missing · N/A Not applicable · · Not generated · ? Unavailable · !
                  Needs review
                </span>
              </p>
            </div>

            {model.revisionNotices.length > 0 ? (
              <ul className="flex flex-col gap-1 rounded-[8px] border border-warning/30 bg-warning-subtle px-3 py-2 text-[12px] text-warning-text">
                {model.revisionNotices.map((notice) => (
                  <li key={notice}>{notice}</li>
                ))}
              </ul>
            ) : null}

            <div className="min-h-0 flex-1 overflow-auto rounded-[8px] border border-border">
              <table className="w-full min-w-[560px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-border bg-surface text-[11px] font-medium tracking-wide text-foreground-secondary uppercase">
                    <th scope="col" className="px-3 py-2">
                      Feature
                    </th>
                    {ARTIFACT_COLUMNS.map((column) => (
                      <th key={column.kind} scope="col" className="w-[92px] px-2 py-2 text-center">
                        {column.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {visibleGroups.map((group) => (
                    <Fragment key={`group:${group.moduleId ?? 'unassigned'}`}>
                      <tr className="bg-surface">
                        <td
                          colSpan={5}
                          className="px-3 py-1.5 text-[11px] font-medium tracking-wide text-foreground-secondary uppercase"
                        >
                          {group.moduleTitle}
                        </td>
                      </tr>
                      {group.features.map((row) => {
                        const expanded = expandedFeatureId === row.featureId
                        const toggle = () => setExpandedFeatureId(expanded ? null : row.featureId)
                        return (
                          <Fragment key={row.featureId}>
                            <tr className="border-t border-border">
                              <th scope="row" className="px-2 py-1.5">
                                <button
                                  type="button"
                                  className="inline-flex max-w-full items-center gap-1.5 rounded-[6px] px-1 py-1 text-left text-[13px] font-medium text-foreground transition-colors hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-accent"
                                  aria-expanded={expanded}
                                  aria-label={`${row.title}${row.fullyLinked ? ' — fully linked' : ' — has planning gaps'}`}
                                  onClick={toggle}
                                >
                                  {expanded ? (
                                    <ChevronDown
                                      className="size-4 shrink-0 text-foreground-secondary"
                                      aria-hidden="true"
                                    />
                                  ) : (
                                    <ChevronRight
                                      className="size-4 shrink-0 text-foreground-secondary"
                                      aria-hidden="true"
                                    />
                                  )}
                                  <span className="min-w-0 truncate">{row.title}</span>
                                </button>
                              </th>
                              {ARTIFACT_COLUMNS.map((column) => (
                                <td key={column.kind} className="px-2 py-1.5 text-center">
                                  <CellIndicator
                                    featureTitle={row.title}
                                    artifactLabel={column.label}
                                    cell={row[column.kind]}
                                    expanded={expanded}
                                    onToggle={toggle}
                                  />
                                </td>
                              ))}
                            </tr>
                            {expanded ? (
                              <tr
                                key={`evidence:${row.featureId}`}
                                className="border-t border-border bg-surface"
                              >
                                <td colSpan={5} className="p-0">
                                  <FeatureEvidence row={row} onNavigate={handleNavigate} />
                                </td>
                              </tr>
                            ) : null}
                          </Fragment>
                        )
                      })}
                    </Fragment>
                  ))}
                  {visibleGroups.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-3 py-6 text-center text-[13px] text-foreground-secondary"
                      >
                        {filter === 'gaps'
                          ? 'No features with planning gaps.'
                          : 'No included features are available to evaluate.'}
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>

            {model.excludedConflicts.length > 0 ? (
              <section aria-label="Excluded capability conflicts" className="shrink-0">
                <h3 className="mb-1 text-[12px] font-medium text-foreground">Boundary conflicts</h3>
                <ul className="flex flex-col gap-1 text-[12px] text-foreground-secondary">
                  {model.excludedConflicts.map((conflict) => (
                    <li key={conflict.exclusionId}>{conflict.message}</li>
                  ))}
                </ul>
              </section>
            ) : null}

            <section aria-label="Planning gaps" className="max-h-[22dvh] shrink-0 overflow-auto">
              <h3 className="mb-1 text-[12px] font-medium text-foreground">Planning gaps</h3>
              {model.gaps.length > 0 ? (
                <ul className="flex flex-col gap-1 text-[12px] text-foreground-secondary">
                  {model.gaps.map((gap) => (
                    <li key={gap.id}>
                      <span className="font-medium text-foreground">{gap.title}</span> —{' '}
                      {gap.message}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[12px] text-foreground-secondary">
                  No planning gaps detected in the committed artifacts.
                </p>
              )}
            </section>
          </>
        ) : null}

        <DialogFooter className="pt-0">
          <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
