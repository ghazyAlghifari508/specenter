import { Link, useNavigate } from '@tanstack/react-router'
import { Plus, Search, X } from 'lucide-react'
import { useState } from 'react'
import { useDashboardState } from '@/components/layout/user/dashboard-context'
import { getButtonClassName } from '@/components/ui/button'
import { useToast } from '@/components/ui/toast'
import type { ProjectLifecycle, ProjectRecord } from '@/schemas/project'
import type { ProjectService } from '@/services/projects'
import { serverProjectService } from '@/services/project-client'
import { useSessionStore } from '@/stores/session'
import { DeleteProjectDialog } from './components/delete-project-dialog'
import { ProjectCard } from './components/project-card'
import { ProjectLimitDialog } from './components/project-limit-dialog'
import {
  EmptyArchiveState,
  EmptyProjectLibraryState,
  NoSearchResultsState,
  ProjectLibraryErrorState,
  ProjectSkeletonGrid,
} from './components/project-library-states'
import { RenameProjectDialog } from './components/rename-project-dialog'
import { SortDropdown } from './components/sort-dropdown'
import {
  useArchiveProjectMutation,
  useDeleteProjectMutation,
  useProjectsQuery,
  useRestoreProjectMutation,
  useRenameProjectMutation,
} from './hooks/use-projects'
import { useProjectCreationLimit } from './hooks/use-project-creation-limit'
import {
  filterProjects,
  formatProjectCount,
  resolveProjectOpenPath,
  sortProjects,
} from './project-library-utils'

interface ProjectLibraryPageProps {
  mode: 'all' | 'archived'
  projectService?: ProjectService
}

export function ProjectLibraryPage({
  mode,
  projectService = serverProjectService,
}: ProjectLibraryPageProps) {
  const navigate = useNavigate()
  const toast = useToast()
  const user = useSessionStore((state) => state.user)
  const { searchQuery, setSearchQuery, clearSearch, sortBy, setSortBy } = useDashboardState()

  const ownerId = user?.id ?? ''
  const lifecycle: ProjectLifecycle = mode === 'archived' ? 'archived' : 'active'

  const projectsQuery = useProjectsQuery(ownerId, projectService)
  const { projectLimit, isLimitReached } = useProjectCreationLimit(ownerId, projectService)
  const [limitDialogOpen, setLimitDialogOpen] = useState(false)
  const renameMutation = useRenameProjectMutation(ownerId, projectService)
  const archiveMutation = useArchiveProjectMutation(ownerId, projectService)
  const restoreMutation = useRestoreProjectMutation(ownerId, projectService)
  const deleteMutation = useDeleteProjectMutation(ownerId, projectService)

  const [renameTarget, setRenameTarget] = useState<ProjectRecord | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<ProjectRecord | null>(null)

  const allProjects = projectsQuery.data ?? []
  const collectionProjects = allProjects.filter((item) => item.lifecycle === lifecycle)
  const trimmedSearch = searchQuery.trim()
  const hasActiveSearch = trimmedSearch.length > 0
  const filteredProjects = filterProjects(allProjects, { lifecycle, searchQuery })
  const visibleProjects = sortProjects(filteredProjects, sortBy)

  const pageHeading = hasActiveSearch
    ? 'Search results'
    : mode === 'archived'
      ? 'Archived'
      : 'All projects'

  const countLabel = hasActiveSearch
    ? `${formatProjectCount(visibleProjects.length)} found for "${trimmedSearch}"`
    : formatProjectCount(visibleProjects.length)

  const isCollectionBusy =
    renameMutation.isPending ||
    archiveMutation.isPending ||
    restoreMutation.isPending ||
    deleteMutation.isPending

  function handleOpenProject(project: ProjectRecord) {
    if (project.lifecycle !== 'active') {
      return
    }
    const target = resolveProjectOpenPath(project)
    void navigate({
      to: target.to,
      params: target.params,
      search: target.search,
    })
  }

  async function handleConfirmRename(projectId: string, nextName: string): Promise<boolean> {
    try {
      await renameMutation.mutateAsync({
        projectId,
        name: nextName,
        expectedRevision: renameTarget?.revision,
      })
      setRenameTarget(null)
      toast.add({
        title: 'Project renamed.',
        timeout: 5000,
      })
      return true
    } catch {
      return false
    }
  }

  async function handleUndoArchive(archivedId: string) {
    try {
      const latestRecord = await projectService.getProject({
        ownerId,
        projectId: archivedId,
      })
      if (!latestRecord || latestRecord.lifecycle !== 'archived') {
        return
      }
      await restoreMutation.mutateAsync({
        projectId: archivedId,
        expectedRevision: latestRecord.revision,
      })
      toast.add({
        title: 'Project restored.',
        timeout: 5000,
      })
    } catch {
      toast.add({
        type: 'error',
        title: "Couldn't update project.",
        timeout: 5000,
      })
    }
  }

  async function handleArchiveProject(project: ProjectRecord) {
    if (isCollectionBusy) {
      return
    }
    try {
      const archived = await archiveMutation.mutateAsync({
        projectId: project.id,
        expectedRevision: project.revision,
      })
      toast.add({
        title: 'Project archived.',
        timeout: 7000,
        actionProps: {
          children: 'Undo',
          'aria-label': `Undo archiving ${project.name}`,
          onClick: () => {
            void handleUndoArchive(archived.id)
          },
        },
      })
    } catch {
      toast.add({
        type: 'error',
        title: "Couldn't update project.",
        timeout: 5000,
      })
    }
  }

  async function handleRestoreProject(project: ProjectRecord) {
    if (isCollectionBusy) {
      return
    }
    try {
      await restoreMutation.mutateAsync({
        projectId: project.id,
        expectedRevision: project.revision,
      })
      toast.add({
        title: 'Project restored.',
        timeout: 5000,
      })
    } catch {
      toast.add({
        type: 'error',
        title: "Couldn't update project.",
        timeout: 5000,
      })
    }
  }

  async function handleConfirmDelete(projectId: string): Promise<boolean> {
    try {
      await deleteMutation.mutateAsync({
        projectId,
        expectedRevision: deleteTarget?.revision,
      })
      setDeleteTarget(null)
      toast.add({
        title: 'Project deleted.',
        timeout: 5000,
      })
      return true
    } catch {
      return false
    }
  }

  const showToolbarSearchAndSort =
    !projectsQuery.isLoading && !projectsQuery.isError && collectionProjects.length > 0

  return (
    <div className="flex flex-col gap-4 md:gap-4.5">
      <div className="flex min-h-[36px] items-center justify-between gap-3">
        <h1 className="text-[22px] font-medium leading-[28px] tracking-[-0.02em] text-foreground md:text-[24px] md:leading-[30px]">
          {pageHeading}
        </h1>

        {mode === 'all' ? (
          isLimitReached && projectLimit ? (
            <button
              type="button"
              aria-disabled="true"
              onClick={() => setLimitDialogOpen(true)}
              className={getButtonClassName({
                variant: 'primary',
                size: 'sm',
                className: 'h-9 cursor-not-allowed px-3 opacity-50 hover:bg-accent md:px-3.5',
              })}
            >
              <Plus className="size-4" aria-hidden="true" />
              <span className="hidden md:inline">Create project</span>
              <span className="md:hidden">New</span>
            </button>
          ) : (
            <Link
              to="/projects/new"
              className={getButtonClassName({
                variant: 'primary',
                size: 'sm',
                className: 'h-9 px-3 md:px-3.5',
              })}
            >
              <Plus className="size-4" aria-hidden="true" />
              <span className="hidden md:inline">Create project</span>
              <span className="md:hidden">New</span>
            </Link>
          )
        ) : null}
      </div>

      {showToolbarSearchAndSort ? (
        <>
          <div className="md:hidden">
            <div className="flex h-9 items-center gap-2 rounded-[8px] border border-border bg-surface px-3 focus-within:border-accent dark:bg-[#1C1C1C]">
              <Search className="size-4 shrink-0 text-foreground-muted" aria-hidden="true" />
              <input
                type="search"
                aria-label="Search projects mobile"
                placeholder="Search projects"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                className="w-full min-w-0 bg-transparent text-[13px] text-foreground placeholder:text-foreground-muted focus:outline-none [&::-webkit-search-cancel-button]:hidden"
              />
              {searchQuery.length > 0 ? (
                <button
                  type="button"
                  aria-label="Clear mobile search"
                  onClick={clearSearch}
                  className="inline-flex size-5 shrink-0 items-center justify-center rounded-[4px] text-foreground-secondary hover:bg-surface-hover hover:text-foreground"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              ) : null}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <p className="order-2 text-[13px] text-foreground-secondary md:order-1">{countLabel}</p>
            <div className="order-1 md:order-2">
              <SortDropdown value={sortBy} onChange={setSortBy} />
            </div>
          </div>
        </>
      ) : null}

      {projectsQuery.isLoading ? (
        <ProjectSkeletonGrid />
      ) : projectsQuery.isError ? (
        <ProjectLibraryErrorState onRetry={() => void projectsQuery.refetch()} />
      ) : collectionProjects.length === 0 ? (
        mode === 'archived' ? (
          <EmptyArchiveState />
        ) : (
          <EmptyProjectLibraryState />
        )
      ) : visibleProjects.length === 0 ? (
        <NoSearchResultsState onClearSearch={clearSearch} />
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {visibleProjects.map((project) => (
            <ProjectCard
              key={project.id}
              project={project}
              isBusy={isCollectionBusy}
              onOpen={handleOpenProject}
              onRename={setRenameTarget}
              onArchive={(target) => void handleArchiveProject(target)}
              onRestore={(target) => void handleRestoreProject(target)}
              onDelete={setDeleteTarget}
            />
          ))}
        </div>
      )}

      <RenameProjectDialog
        project={renameTarget}
        open={renameTarget !== null}
        isPending={renameMutation.isPending}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setRenameTarget(null)
          }
        }}
        onSubmitRename={handleConfirmRename}
      />

      <DeleteProjectDialog
        project={deleteTarget}
        open={deleteTarget !== null}
        isPending={deleteMutation.isPending}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setDeleteTarget(null)
          }
        }}
        onConfirmDelete={handleConfirmDelete}
      />

      {projectLimit ? (
        <ProjectLimitDialog
          limit={projectLimit}
          open={limitDialogOpen && isLimitReached}
          onOpenChange={setLimitDialogOpen}
        />
      ) : null}
    </div>
  )
}
