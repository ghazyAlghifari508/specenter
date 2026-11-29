import { ArrowLeft } from 'lucide-react'
import { BrandMark } from '@/components/shared/brand-mark'

export interface ProjectHandoffTopbarProps {
  projectName: string
  backLabel?: string
  onBack: () => void
}

/** Dedicated 52px topbar for Implement with AI and Export Project routes. */
export function ProjectHandoffTopbar({
  projectName,
  backLabel = 'Back to workspace',
  onBack,
}: ProjectHandoffTopbarProps) {
  return (
    <header className="shrink-0 border-b border-border bg-surface">
      <div className="flex h-[52px] items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-2 text-[13px]">
          <BrandMark size={22} />
          <span className="hidden font-medium text-foreground sm:inline">Specenter</span>
          <span className="text-foreground-muted" aria-hidden="true">
            /
          </span>
          <span className="truncate font-medium text-foreground">{projectName}</span>
        </div>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-[6px] px-2 py-1.5 text-[12px] text-foreground-secondary transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          {backLabel}
        </button>
      </div>
    </header>
  )
}
