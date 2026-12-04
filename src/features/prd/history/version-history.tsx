import { X } from 'lucide-react'
import { cn } from '@/lib/cn'
import type { PrdVersion, PrdVersionSource } from '@/schemas/prd'

export interface VersionHistoryPanelProps {
  versions: readonly PrdVersion[]
  selectedVersionId: string | null
  onSelectCurrent: () => void
  onSelectVersion: (versionId: string) => void
  onClose: () => void
}

function getSourceLabel(source: PrdVersionSource): string {
  switch (source) {
    case 'generated':
      return 'Generated PRD'
    case 'ai-assisted':
      return 'AI-assisted revision'
    case 'restored':
      return 'Restored version'
    default:
      return 'Manual changes'
  }
}

export function formatVersionTimestamp(isoString: string): string {
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) {
    return isoString
  }
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

function formatDateHeading(isoString: string): string {
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) {
    return 'Earlier'
  }
  const today = new Date()
  if (
    date.getFullYear() === today.getFullYear() &&
    date.getMonth() === today.getMonth() &&
    date.getDate() === today.getDate()
  ) {
    return 'Today'
  }
  return date.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })
}

export function VersionHistoryPanel({
  versions,
  selectedVersionId,
  onSelectCurrent,
  onSelectVersion,
  onClose,
}: VersionHistoryPanelProps) {
  const ordered = [...versions].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  )

  return (
    <div className="flex h-full flex-col overflow-hidden bg-surface text-foreground">
      <div className="flex h-11 shrink-0 items-center justify-between border-b border-border px-3.5">
        <h2 className="text-[13px] font-medium text-foreground">Version History</h2>
        <button
          type="button"
          aria-label="Close version history"
          onClick={onClose}
          className="inline-flex size-7 items-center justify-center rounded-[6px] text-foreground-secondary hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3">
        {/* Current live document entry */}
        <div>
          <button
            type="button"
            onClick={onSelectCurrent}
            className={cn(
              'flex w-full flex-col rounded-[8px] border px-3 py-2 text-left transition-colors',
              selectedVersionId === null
                ? 'border-accent bg-accent-soft/20'
                : 'border-border bg-surface-subtle hover:bg-surface-hover',
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] font-medium text-foreground">Current version</span>
              <span className="rounded bg-surface-selected px-1.5 py-0.5 text-[10px] font-medium text-foreground-secondary">
                Live
              </span>
            </div>
            <span className="mt-0.5 text-[11px] text-foreground-secondary">
              Current read-only document
            </span>
          </button>
        </div>

        {/* Immutable snapshots grouped chronologically */}
        <div className="space-y-1.5">
          {ordered.map((version, idx) => {
            const dateHeader = formatDateHeading(version.createdAt)
            const prevHeader = idx > 0 ? formatDateHeading(ordered[idx - 1]!.createdAt) : null
            const showDateHeader = dateHeader !== prevHeader
            const isSelected = selectedVersionId === version.id

            return (
              <div key={version.id}>
                {showDateHeader ? (
                  <p className="mt-2 mb-1.5 px-1 text-[11px] font-medium text-foreground-muted">
                    {dateHeader}
                  </p>
                ) : null}
                <button
                  type="button"
                  onClick={() => onSelectVersion(version.id)}
                  className={cn(
                    'flex w-full flex-col rounded-[8px] border px-3 py-2 text-left transition-colors',
                    isSelected
                      ? 'border-accent bg-accent-soft/20'
                      : 'border-border-subtle bg-surface hover:bg-surface-hover',
                  )}
                >
                  <span className="truncate text-[12px] font-medium text-foreground">
                    {version.title}
                  </span>
                  <span className="mt-0.5 text-[11px] text-foreground-secondary">
                    {formatVersionTimestamp(version.createdAt)} - {getSourceLabel(version.source)}
                  </span>
                </button>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
