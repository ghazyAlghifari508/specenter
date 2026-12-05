import { ArrowLeft, FolderKanban, History, MessageSquare } from 'lucide-react'
import { AccountDropdown } from '@/components/layout/user/account-dropdown'
import { cn } from '@/lib/cn'

export type WorkspacePanelId = 'ai' | 'context' | 'history' | null

export interface WorkspaceRailProps {
  activePanel: WorkspacePanelId
  onTogglePanel: (panel: Exclude<WorkspacePanelId, null>) => void
  onBackToProjects: () => void
  showProjectContext?: boolean
}

export function WorkspaceRail({
  activePanel,
  onTogglePanel,
  onBackToProjects,
  showProjectContext = true,
}: WorkspaceRailProps) {
  const navItems: Array<{
    id: Exclude<WorkspacePanelId, null>
    label: string
    icon: typeof MessageSquare
  }> = [
    { id: 'ai', label: 'AI Assistant', icon: MessageSquare },
    ...(showProjectContext
      ? [{ id: 'context' as const, label: 'Project Context', icon: FolderKanban }]
      : []),
    { id: 'history', label: 'Version History', icon: History },
  ]

  return (
    <aside
      aria-label="Workspace tools"
      className="hidden h-full w-[50px] shrink-0 flex-col items-center justify-between border-r border-border bg-surface py-3 md:flex"
    >
      <div className="flex flex-col items-center gap-2">
        {navItems.map((item) => {
          const Icon = item.icon
          const active = activePanel === item.id
          return (
            <button
              key={item.id}
              type="button"
              aria-label={item.label}
              title={item.label}
              aria-pressed={active}
              onClick={() => onTogglePanel(item.id)}
              className={cn(
                'inline-flex size-8 items-center justify-center rounded-[8px] transition-colors focus-visible:outline-2 focus-visible:outline-accent',
                active
                  ? 'bg-accent-soft text-accent'
                  : 'text-foreground-secondary hover:bg-surface-hover hover:text-foreground',
              )}
            >
              <Icon className="size-4" aria-hidden="true" />
            </button>
          )
        })}
      </div>

      <div className="flex flex-col items-center gap-2">
        <button
          type="button"
          aria-label="Back to projects"
          title="Back to projects"
          onClick={onBackToProjects}
          className="inline-flex size-8 items-center justify-center rounded-[8px] text-foreground-secondary transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
        </button>

        <AccountDropdown compact />
      </div>
    </aside>
  )
}
