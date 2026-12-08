import { createFileRoute } from '@tanstack/react-router'
import { ArtifactRouteGuard } from '@/features/projects/components/artifact-route-guard'
import { TaskWorkspacePage } from '@/features/tasks/task-workspace-page'

export const Route = createFileRoute('/_user/projects/$projectId/tasks')({
  validateSearch: (search: Record<string, unknown>): { view?: 'canvas' | 'list' | 'kanban' } => ({
    view:
      search.view === 'canvas' || search.view === 'list' || search.view === 'kanban'
        ? search.view
        : undefined,
  }),
  head: () => ({
    meta: [{ title: 'Tasks — Specenter' }],
  }),
  component: ProjectTasksRoute,
})

function ProjectTasksRoute() {
  const { projectId } = Route.useParams()
  const { view } = Route.useSearch()
  return (
    <ArtifactRouteGuard projectId={projectId} artifact="tasks">
      <TaskWorkspacePage projectId={projectId} initialView={view} />
    </ArtifactRouteGuard>
  )
}
