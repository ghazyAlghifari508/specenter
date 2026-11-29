import { Button } from '@/components/ui/button'
import { getAcFieldLabel } from '@/features/ac/domain/diff'
import type { AcChange, AcProposal } from '@/schemas/ac'

export interface ProposalDiffReviewProps {
  proposal?: AcProposal | null
  changes?: AcChange[]
  heading?: string
  summary?: string
  readOnly?: boolean
  onApply?: () => void
  onDiscard?: () => void
  onRestore?: () => void
  onClose: () => void
}

function displayValue(value: unknown): string {
  if (Array.isArray(value)) {
    return value.length > 0 ? value.join(', ') : '-'
  }
  if (value === null || value === undefined || value === '') {
    return '-'
  }
  return String(value)
}

function ScenarioBody({ criterion }: { criterion: AcChange['after'] }) {
  if (!criterion) {
    return null
  }
  return (
    <div className="mt-2 space-y-1.5 text-[12px] leading-[18px] text-foreground-secondary">
      <p>
        <span className="font-medium text-foreground-muted">GIVEN </span>
        {criterion.givenText}
      </p>
      {criterion.additionalConditions
        .filter((condition) => condition.phase === 'given')
        .map((condition) => (
          <p key={condition.id}>
            <span className="font-medium text-foreground-muted">AND </span>
            {condition.text}
          </p>
        ))}
      <p>
        <span className="font-medium text-foreground-muted">WHEN </span>
        {criterion.whenText}
      </p>
      {criterion.additionalConditions
        .filter((condition) => condition.phase === 'when')
        .map((condition) => (
          <p key={condition.id}>
            <span className="font-medium text-foreground-muted">AND </span>
            {condition.text}
          </p>
        ))}
      <p>
        <span className="font-medium text-foreground-muted">THEN </span>
        {criterion.thenText}
      </p>
      {criterion.additionalConditions
        .filter((condition) => condition.phase === 'then')
        .map((condition) => (
          <p key={condition.id}>
            <span className="font-medium text-foreground-muted">AND </span>
            {condition.text}
          </p>
        ))}
      <p className="pt-1 text-[11px] text-foreground-muted">
        Feature: {criterion.featureId ?? 'unassigned'} - Source:{' '}
        {criterion.sourceRequirementIds.length > 0
          ? criterion.sourceRequirementIds.join(', ')
          : 'unlinked'}
      </p>
    </div>
  )
}

export function ProposalDiffReview({
  proposal,
  changes,
  heading = 'Review proposed changes',
  summary,
  readOnly = false,
  onApply,
  onDiscard,
  onRestore,
  onClose,
}: ProposalDiffReviewProps) {
  const items = changes ?? proposal?.changes ?? []
  const changeSummary =
    summary ??
    (() => {
      const added = items.filter((change) => change.kind === 'add').length
      const modified = items.filter((change) => change.kind === 'modify').length
      const removed = items.filter((change) => change.kind === 'remove').length
      const groups = new Set(
        items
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
    })()

  return (
    <div className="flex h-full flex-col" data-testid="ac-diff-review">
      <div className="flex h-11 shrink-0 items-center justify-between gap-3 border-b border-border px-4">
        <div className="min-w-0">
          <h2 className="text-[13px] font-medium text-foreground">{heading}</h2>
          <p className="truncate text-[11px] text-foreground-muted">{changeSummary}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="shrink-0 rounded-[6px] px-2 py-1 text-[12px] text-foreground-secondary hover:bg-surface-hover"
        >
          Close
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {items.length === 0 ? (
          <p className="text-[12px] text-foreground-secondary">No structural differences.</p>
        ) : null}
        {items.map((change) => (
          <section
            key={`${change.kind}-${change.criterionId}`}
            className="rounded-[10px] border border-border bg-surface-elevated p-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[12px] font-medium text-foreground">
                {change.criterionId} - {change.after?.title ?? change.before?.title ?? ''}
              </h3>
              <span
                className={
                  change.kind === 'remove'
                    ? 'rounded bg-diff-remove-bg px-1.5 py-0.5 text-[10px] text-diff-remove-text'
                    : change.kind === 'add'
                      ? 'rounded bg-diff-add-bg px-1.5 py-0.5 text-[10px] text-diff-add-text'
                      : 'rounded bg-surface-muted px-1.5 py-0.5 text-[10px] text-foreground-secondary'
                }
              >
                {change.kind === 'add'
                  ? '+ New criterion'
                  : change.kind === 'remove'
                    ? '- Removed criterion'
                    : 'Modified'}
              </span>
            </div>

            {change.kind === 'add' || change.kind === 'remove' ? (
              <ScenarioBody criterion={change.after ?? change.before} />
            ) : null}

            {change.kind === 'modify'
              ? change.fieldChanges.map((fieldChange) => (
                  <div
                    key={fieldChange.field}
                    className="mt-2 rounded-[7px] border border-border px-2.5 py-2"
                  >
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-foreground-muted">
                      {getAcFieldLabel(fieldChange.field)}
                    </p>
                    <p className="mt-1 text-[12px] text-diff-remove-text">
                      - {displayValue(fieldChange.before)}
                    </p>
                    <p className="text-[12px] text-diff-add-text">
                      + {displayValue(fieldChange.after)}
                    </p>
                  </div>
                ))
              : null}
          </section>
        ))}
      </div>

      <div className="flex shrink-0 justify-end gap-2 border-t border-border px-4 py-3">
        {readOnly ? (
          <>
            <Button variant="secondary" onClick={onClose}>
              Close
            </Button>
            {onRestore ? <Button onClick={onRestore}>Restore this version</Button> : null}
          </>
        ) : (
          <>
            <Button variant="secondary" onClick={onDiscard}>
              Discard
            </Button>
            <Button onClick={onApply}>Apply changes</Button>
          </>
        )}
      </div>
    </div>
  )
}
