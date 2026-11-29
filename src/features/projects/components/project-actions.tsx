import { ArrowUpRight, Archive, ChevronDown, Pencil, RotateCcw, Trash2 } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { ProjectRecord } from '@/schemas/project'

interface ProjectActionsMenuProps {
  project: ProjectRecord
  isBusy?: boolean
  onOpen: (project: ProjectRecord) => void
  onRename: (project: ProjectRecord) => void
  onArchive: (project: ProjectRecord) => void
  onRestore: (project: ProjectRecord) => void
  onDelete: (project: ProjectRecord) => void
}

export function ProjectActionsMenu({
  project,
  isBusy = false,
  onOpen,
  onRename,
  onArchive,
  onRestore,
  onDelete,
}: ProjectActionsMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Actions for ${project.name}`}
        disabled={isBusy}
        className="inline-flex h-[26px] shrink-0 items-center gap-1 rounded-[6px] border border-border-subtle bg-surface px-2 text-[11.5px] font-medium text-foreground-secondary transition-colors hover:bg-surface-hover hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#1C1C1C] focus-visible:outline-2 focus-visible:outline-accent"
      >
        <span>Actions</span>
        <ChevronDown className="size-3 text-foreground-muted" aria-hidden="true" />
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" sideOffset={6} className="w-[172px]">
        {project.lifecycle === 'active' ? (
          <>
            <DropdownMenuItem onClick={() => onOpen(project)}>
              <ArrowUpRight className="size-[15px] text-foreground-secondary" aria-hidden="true" />
              <span>Open</span>
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onRename(project)}>
              <Pencil className="size-[15px] text-foreground-secondary" aria-hidden="true" />
              <span>Rename</span>
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onArchive(project)}>
              <Archive className="size-[15px] text-foreground-secondary" aria-hidden="true" />
              <span>Archive</span>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem destructive onClick={() => onDelete(project)}>
              <Trash2 className="size-[15px]" aria-hidden="true" />
              <span>Delete</span>
            </DropdownMenuItem>
          </>
        ) : (
          <>
            <DropdownMenuItem onClick={() => onRestore(project)}>
              <RotateCcw className="size-[15px] text-foreground-secondary" aria-hidden="true" />
              <span>Restore</span>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem destructive onClick={() => onDelete(project)}>
              <Trash2 className="size-[15px]" aria-hidden="true" />
              <span>Delete</span>
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
