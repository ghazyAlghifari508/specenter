import { GitCompareArrows } from 'lucide-react'
import { Button } from '@/components/ui/button'

export interface ArtifactHistoryActionsProps {
  versionTitle: string
  isRestoring?: boolean
  onCompare: () => void
  onRestore: () => void
}

export function ArtifactHistoryActions({
  versionTitle,
  isRestoring = false,
  onCompare,
  onRestore,
}: ArtifactHistoryActionsProps) {
  return (
    <header className="flex min-h-11 shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2 sm:px-6">
      <h2 className="min-w-0 truncate text-[13px] font-medium text-foreground">{versionTitle}</h2>
      <div className="flex shrink-0 items-center gap-1.5">
        <Button type="button" size="sm" variant="secondary" onClick={onCompare}>
          <GitCompareArrows className="size-3.5" aria-hidden="true" />
          Compare
        </Button>
        <Button
          type="button"
          size="sm"
          variant="primary"
          disabled={isRestoring}
          onClick={onRestore}
        >
          {isRestoring ? 'Restoring…' : 'Restore'}
        </Button>
      </div>
    </header>
  )
}
