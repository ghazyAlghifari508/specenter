import { Link } from '@tanstack/react-router'
import { FileText } from 'lucide-react'
import type { ProjectRecord } from '@/schemas/project'
import { formatProjectMetadataLabel, resolveProjectOpenPath } from '../project-library-utils'
import { ProjectActionsMenu } from './project-actions'
import { ProjectCardPreview } from './project-preview'

interface ProjectCardProps {
  project: ProjectRecord
  isBusy?: boolean
  onOpen: (project: ProjectRecord) => void
  onRename: (project: ProjectRecord) => void
  onArchive: (project: ProjectRecord) => void
  onRestore: (project: ProjectRecord) => void
  onDelete: (project: ProjectRecord) => void
}

export function ProjectCard({
  project,
  isBusy = false,
  onOpen,
  onRename,
  onArchive,
  onRestore,
  onDelete,
}: ProjectCardProps) {
  const metadataLabel = formatProjectMetadataLabel(project)
  const openRoute = resolveProjectOpenPath(project)

  return (
    <article className="group relative flex flex-col gap-1.5 rounded-[12px] border border-border bg-surface p-2.5 transition-colors hover:border-border-strong dark:bg-[#1C1C1C]">
      <ProjectCardPreview project={project} />

      <div className="flex h-[44px] items-center justify-between gap-2 rounded-[8px] border border-border-subtle bg-surface px-3 dark:bg-[#1C1C1C]">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <FileText className="size-[15px] shrink-0 text-foreground-secondary" aria-hidden="true" />
          {project.lifecycle === 'active' ? (
            <Link
              to={openRoute.to}
              params={openRoute.params}
              search={openRoute.search}
              className="min-w-0 flex-1 truncate text-[13px] font-medium text-foreground after:absolute after:inset-0 after:z-0 after:rounded-[12px] focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-accent"
            >
              {project.name}
            </Link>
          ) : (
            <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-foreground">
              {project.name}
            </span>
          )}
        </div>

        <div className="relative z-10 flex shrink-0 items-center gap-2">
          <span className="whitespace-nowrap text-[12px] text-foreground-muted">
            {metadataLabel}
          </span>
          <ProjectActionsMenu
            project={project}
            isBusy={isBusy}
            onOpen={onOpen}
            onRename={onRename}
            onArchive={onArchive}
            onRestore={onRestore}
            onDelete={onDelete}
          />
        </div>
      </div>
    </article>
  )
}
