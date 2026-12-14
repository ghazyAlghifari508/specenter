import { createFileRoute } from '@tanstack/react-router'
import { ArtifactRouteGuard } from '@/features/projects/components/artifact-route-guard'
import { TaskWorkspacePage } from '@/features/tasks/task-workspace-page'
import { normalizeTaskViewId, type TaskViewId } from '@/schemas/task'

export const Route = createFileRoute('/_user/projects/$projectId/tasks')({
  // R39.1 §18: legacy `list` links resolve to Phases; unknown values fall back
  // to Phases. Valid Map (`canvas`) and Board (`kanban`) intents are preserved.
  validateSearch: (search: Record<string, unknown>): { view?: TaskViewId } => ({
    view: search.view === undefined ? undefined : normalizeTaskViewId(search.view),
  }),
  head: () => ({
    meta: [{ title: 'Build — Specenter' }],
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
