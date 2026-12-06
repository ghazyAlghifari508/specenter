import { Outlet, createFileRoute } from '@tanstack/react-router'
import { ProjectAssistantProvider } from '@/features/project-assistant/project-assistant-provider'

export const Route = createFileRoute('/_user/projects/$projectId')({
  head: () => ({
    meta: [{ title: 'Project discovery — Specenter' }],
  }),
  component: ProjectIdLayoutRoute,
})

function ProjectIdLayoutRoute() {
  const { projectId } = Route.useParams()
  return (
    <ProjectAssistantProvider key={projectId} projectId={projectId}>
      <Outlet />
    </ProjectAssistantProvider>
  )
}
