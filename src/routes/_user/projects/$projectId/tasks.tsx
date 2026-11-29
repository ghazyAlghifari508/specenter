import { createFileRoute } from '@tanstack/react-router'
import { TasksHandoffPage } from '@/features/ac/tasks-handoff-page'

export const Route = createFileRoute('/_user/projects/$projectId/tasks')({
  head: () => ({
    meta: [{ title: 'Tasks — Specenter' }],
  }),
  component: ProjectTasksRoute,
})

function ProjectTasksRoute() {
  const { projectId } = Route.useParams()
  return <TasksHandoffPage projectId={projectId} />
}
