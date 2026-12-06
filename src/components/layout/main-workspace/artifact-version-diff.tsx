import { useMemo, useState, type ReactNode } from 'react'
import { ArrowRight, X } from 'lucide-react'
import { cn } from '@/lib/cn'

export interface ArtifactVersionDiffChange {
  id: string
  kind: 'added' | 'removed' | 'modified'
  before: string[]
  after: string[]
}

export interface ArtifactVersionDiffSection {
  id: string
  heading: string
  changes: ArtifactVersionDiffChange[]
}

export interface ArtifactVersionDiffProps {
  historicalLabel: string
  sections: readonly ArtifactVersionDiffSection[]
  onClose: () => void
}

type TokenOperation = { kind: 'same' | 'added' | 'removed'; value: string }

function diffTokens(before: string, after: string): TokenOperation[] | null {
  const left = before.match(/\s+|[^\s]+/g) ?? []
  const right = after.match(/\s+|[^\s]+/g) ?? []
  if (left.length * right.length > 40_000) return null

  const rows = Array.from({ length: left.length + 1 }, () => new Uint16Array(right.length + 1))
  for (let leftIndex = left.length - 1; leftIndex >= 0; leftIndex -= 1) {
    for (let rightIndex = right.length - 1; rightIndex >= 0; rightIndex -= 1) {
      rows[leftIndex]![rightIndex] =
        left[leftIndex] === right[rightIndex]
          ? rows[leftIndex + 1]![rightIndex + 1]! + 1
          : Math.max(rows[leftIndex + 1]![rightIndex]!, rows[leftIndex]![rightIndex + 1]!)
    }
  }

  const operations: TokenOperation[] = []
  let leftIndex = 0
  let rightIndex = 0
  while (leftIndex < left.length || rightIndex < right.length) {
    if (
      leftIndex < left.length &&
      rightIndex < right.length &&
      left[leftIndex] === right[rightIndex]
    ) {
      operations.push({ kind: 'same', value: left[leftIndex]! })
      leftIndex += 1
      rightIndex += 1
    } else if (
      leftIndex < left.length &&
      (rightIndex >= right.length ||
        rows[leftIndex + 1]![rightIndex]! >= rows[leftIndex]![rightIndex + 1]!)
    ) {
      operations.push({ kind: 'removed', value: left[leftIndex]! })
      leftIndex += 1
    } else {
      operations.push({ kind: 'added', value: right[rightIndex]! })
      rightIndex += 1
    }
  }
  return operations
}

function ModifiedText({
  before,
  after,
  side,
}: {
  before: string
  after: string
  side: 'before' | 'after'
}) {
  const operations = diffTokens(before, after)
  if (!operations) {
    return (
      <span className="min-w-0 whitespace-pre-wrap break-words">
        {side === 'before' ? before : after}
      </span>
    )
  }
  return (
    <span className="min-w-0 whitespace-pre-wrap break-words">
      {operations.map((operation, index) => {
        if (side === 'before' && operation.kind === 'added') return null
        if (side === 'after' && operation.kind === 'removed') return null
        if (operation.kind === 'removed') {
          return (
            <del key={index} className="rounded-[2px] bg-diff-remove-bg text-diff-remove-text">
              {operation.value}
            </del>
          )
        }
        if (operation.kind === 'added') {
          return (
            <ins
              key={index}
              className="rounded-[2px] bg-diff-add-bg text-diff-add-text no-underline"
            >
              {operation.value}
            </ins>
          )
        }
        return <span key={index}>{operation.value}</span>
      })}
    </span>
  )
}

function UnifiedLine({
  marker,
  value,
  tone,
}: {
  marker: '+' | '−'
  value: ReactNode
  tone: 'added' | 'removed'
}) {
  return (
    <div
      className={cn(
        'grid min-w-0 grid-cols-[14px_minmax(0,1fr)] gap-1.5 px-3 py-1.5 text-[13px] leading-[20px]',
        tone === 'added'
          ? 'bg-diff-add-bg text-diff-add-text'
          : 'bg-diff-remove-bg text-diff-remove-text',
      )}
    >
      <span aria-hidden="true" className="select-none font-mono font-semibold">
        {marker}
      </span>
      {value}
    </div>
  )
}

export function ArtifactVersionDiff({
  historicalLabel,
  sections,
  onClose,
}: ArtifactVersionDiffProps) {
  const [view, setView] = useState<'unified' | 'split'>('unified')
  const changedSections = useMemo(
    () => sections.filter((section) => section.changes.length > 0),
    [sections],
  )

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-surface">
      <header className="flex min-h-14 shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5 sm:px-6">
        <div className="min-w-0">
          <h2 className="text-[14px] font-medium text-foreground">Compare versions</h2>
          <p className="flex min-w-0 items-center gap-1 text-[12px] text-foreground-secondary">
            <span className="truncate">{historicalLabel}</span>
            <ArrowRight className="size-3 shrink-0" aria-hidden="true" />
            <span className="shrink-0">Current version</span>
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <div className="inline-flex rounded-[7px] bg-surface-subtle p-0.5">
            {(['unified', 'split'] as const).map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={view === option}
                onClick={() => setView(option)}
                className={cn(
                  'rounded-[5px] px-2 py-1 text-[11px] font-medium capitalize transition-colors focus-visible:outline-2 focus-visible:outline-accent',
                  view === option
                    ? 'bg-surface-selected text-foreground'
                    : 'text-foreground-secondary hover:text-foreground',
                )}
              >
                {option}
              </button>
            ))}
          </div>
          <button
            type="button"
            aria-label="Close comparison"
            onClick={onClose}
            className="inline-flex size-7 items-center justify-center rounded-[6px] text-foreground-secondary hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      <main className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
        <div className="mx-auto w-full max-w-[960px] space-y-5">
          {changedSections.length === 0 ? (
            <section className="py-10 text-center">
              <h3 className="text-[14px] font-medium text-foreground">No changes</h3>
              <p className="mt-1 text-[12px] text-foreground-secondary">
                This version contains the same content as the current version.
              </p>
            </section>
          ) : (
            changedSections.map((section) => (
              <section
                key={section.id}
                className="min-w-0 border-b border-border pb-5 last:border-b-0"
              >
                <h3 className="mb-2 text-[14px] font-medium text-foreground">{section.heading}</h3>
                {view === 'unified' ? (
                  <div className="space-y-1">
                    {section.changes.map((change) => {
                      const count = Math.max(change.before.length, change.after.length)
                      return Array.from({ length: count }, (_, index) => {
                        const before = change.before[index]
                        const after = change.after[index]
                        if (
                          change.kind === 'modified' &&
                          before !== undefined &&
                          after !== undefined
                        ) {
                          return (
                            <div key={`${change.id}-${index}`} className="space-y-0.5">
                              <UnifiedLine
                                marker="−"
                                tone="removed"
                                value={<ModifiedText before={before} after={after} side="before" />}
                              />
                              <UnifiedLine
                                marker="+"
                                tone="added"
                                value={<ModifiedText before={before} after={after} side="after" />}
                              />
                            </div>
                          )
                        }
                        if (
                          before !== undefined &&
                          (change.kind === 'removed' || after === undefined)
                        ) {
                          return (
                            <UnifiedLine
                              key={`${change.id}-${index}-removed`}
                              marker="−"
                              tone="removed"
                              value={
                                <span className="min-w-0 whitespace-pre-wrap break-words">
                                  {before}
                                </span>
                              }
                            />
                          )
                        }
                        if (after !== undefined) {
                          return (
                            <UnifiedLine
                              key={`${change.id}-${index}-added`}
                              marker="+"
                              tone="added"
                              value={
                                <span className="min-w-0 whitespace-pre-wrap break-words">
                                  {after}
                                </span>
                              }
                            />
                          )
                        }
                        return null
                      })
                    })}
                  </div>
                ) : (
                  <div className="min-w-0 overflow-x-auto rounded-[8px] border border-border">
                    <div className="grid min-w-[520px] grid-cols-2 border-b border-border bg-surface-subtle text-[11px] font-medium text-foreground-secondary">
                      <h4 className="border-r border-border px-3 py-2">{historicalLabel}</h4>
                      <h4 className="px-3 py-2">Current version</h4>
                    </div>
                    <div className="min-w-[520px] divide-y divide-border-subtle">
                      {section.changes.map((change) => {
                        const count = Math.max(change.before.length, change.after.length)
                        return Array.from({ length: count }, (_, index) => {
                          const before = change.before[index]
                          const after = change.after[index]
                          return (
                            <div key={`${change.id}-${index}`} className="grid grid-cols-2">
                              <div
                                className={cn(
                                  'min-w-0 border-r border-border px-3 py-2 text-[12px] leading-[19px] whitespace-pre-wrap break-words',
                                  before !== undefined && change.kind !== 'added'
                                    ? 'bg-diff-remove-bg text-diff-remove-text'
                                    : 'text-foreground-muted',
                                )}
                              >
                                {before ?? '—'}
                              </div>
                              <div
                                className={cn(
                                  'min-w-0 px-3 py-2 text-[12px] leading-[19px] whitespace-pre-wrap break-words',
                                  after !== undefined && change.kind !== 'removed'
                                    ? 'bg-diff-add-bg text-diff-add-text'
                                    : 'text-foreground-muted',
                                )}
                              >
                                {after ?? '—'}
                              </div>
                            </div>
                          )
                        })
                      })}
                    </div>
                  </div>
                )}
              </section>
            ))
          )}
        </div>
      </main>
    </div>
  )
}
