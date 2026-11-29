import { useState } from 'react'
import { Button } from '@/components/ui/button'
import type { AcVersion } from '@/schemas/ac'

export interface AcHistoryPanelProps {
  versions: AcVersion[]
  selectedVersionId: string | null
  currentRevision: string
  onSelectVersion: (versionId: string | null) => void
  onCompare: (version: AcVersion) => void
  onRestore: (version: AcVersion) => void
  onClose: () => void
}

const SOURCE_LABELS: Record<AcVersion['source'], string> = {
  generated: 'Generated from PRD',
  manual: 'Manual criterion revisions',
  'ai-assisted': 'AI-assisted revision',
  restored: 'Restored version',
}

function formatTimestamp(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return value
  }
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

export function AcHistoryPanel({
  versions,
  selectedVersionId,
  currentRevision,
  onSelectVersion,
  onCompare,
  onRestore,
  onClose,
}: AcHistoryPanelProps) {
  const [confirmRestoreId, setConfirmRestoreId] = useState<string | null>(null)
  const ordered = [...versions].sort((left, right) => right.createdAt.localeCompare(left.createdAt))

  return (
    <div className="flex h-full flex-col" data-testid="ac-version-history">
      <div className="flex h-11 shrink-0 items-center justify-between border-b border-border px-3">
        <span className="text-[12px] font-medium text-foreground">Version History</span>
        <button
          type="button"
          aria-label="Close version history"
          onClick={onClose}
          className="rounded-[5px] p-1 text-foreground-secondary hover:bg-surface-hover"
        >
          Close
        </button>
      </div>
      <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-3">
        <button
          type="button"
          onClick={() => onSelectVersion(null)}
          className={`w-full rounded-[8px] border p-2.5 text-left ${
            selectedVersionId === null
              ? 'border-accent bg-accent-soft'
              : 'border-border bg-surface-elevated'
          }`}
        >
          <p className="text-[12px] font-medium text-foreground">Current version</p>
          <p className="mt-0.5 text-[11px] text-foreground-muted">
            {currentRevision} - Unsaved edits stay in this workspace
          </p>
        </button>
        {ordered.map((version) => (
          <div
            key={version.id}
            className={`rounded-[8px] border p-2.5 ${
              selectedVersionId === version.id
                ? 'border-accent bg-accent-soft'
                : 'border-border bg-surface-elevated'
            }`}
          >
            <button
              type="button"
              onClick={() => onSelectVersion(version.id)}
              className="w-full text-left"
            >
              <p className="text-[12px] font-medium text-foreground">{version.title}</p>
              <p className="mt-0.5 text-[11px] text-foreground-muted">
                {formatTimestamp(version.createdAt)} - {SOURCE_LABELS[version.source]}
              </p>
              <p className="mt-0.5 text-[10px] text-foreground-muted">
                {version.criteria.length} criteria - {version.revision}
              </p>
            </button>
            {selectedVersionId === version.id ? (
              <div className="mt-2 flex flex-wrap gap-2 border-t border-border pt-2">
                <Button size="sm" variant="ghost" onClick={() => onCompare(version)}>
                  Compare with current
                </Button>
                {confirmRestoreId === version.id ? (
                  <>
                    <Button size="sm" variant="secondary" onClick={() => setConfirmRestoreId(null)}>
                      Cancel
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => {
                        setConfirmRestoreId(null)
                        onRestore(version)
                      }}
                    >
                      Confirm restore
                    </Button>
                  </>
                ) : (
                  <Button size="sm" onClick={() => setConfirmRestoreId(version.id)}>
                    Restore this version
                  </Button>
                )}
              </div>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  )
}
