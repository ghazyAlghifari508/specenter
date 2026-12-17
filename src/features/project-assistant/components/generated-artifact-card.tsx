import { FileText, ListChecks, PanelsTopLeft, Workflow } from 'lucide-react'
import type { ProjectAssistantArtifactTarget } from '@/schemas/project-assistant'

const CARD_TITLES: Record<ProjectAssistantArtifactTarget, string> = {
  prd: 'Spec generated',
  ac: 'Acceptance criteria generated',
  design: 'Design generated',
  tasks: 'Build plan generated',
}

function ArtifactIcon({ target }: { target: ProjectAssistantArtifactTarget }) {
  const className = 'size-4 shrink-0 text-foreground-secondary'
  if (target === 'prd') return <FileText className={className} aria-hidden="true" />
  if (target === 'ac') return <ListChecks className={className} aria-hidden="true" />
  if (target === 'design') return <PanelsTopLeft className={className} aria-hidden="true" />
  return <Workflow className={className} aria-hidden="true" />
}

export function GeneratedArtifactCard({
  target,
  projectName,
  onView,
}: {
  target: ProjectAssistantArtifactTarget
  projectName: string
  onView: () => void
}) {
  return (
    <div
      data-testid="generated-artifact-card"
      data-artifact-target={target}
      className="flex items-center gap-3 rounded-[9px] border border-border bg-surface-elevated px-3 py-2.5"
    >
      <ArtifactIcon target={target} />
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="truncate text-[13px] leading-[18px] font-medium text-foreground">
          {CARD_TITLES[target]}
        </p>
        {projectName ? (
          <p className="truncate text-[12px] leading-[16px] text-foreground-muted">{projectName}</p>
        ) : null}
      </div>
      <button
        type="button"
        data-testid="generated-artifact-view"
        onClick={onView}
        className="shrink-0 rounded-[6px] px-2 py-1 text-[12px] leading-[16px] font-medium text-accent-text hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-accent"
      >
        View
      </button>
    </div>
  )
}
