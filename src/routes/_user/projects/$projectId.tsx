import { Outlet, createFileRoute } from '@tanstack/react-router'
import { GenerationFailureNotices } from '@/features/generation/components/generation-notices'
import { GenerationWorkflowBoundary } from '@/features/generation/generation-workflow'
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
      <GenerationWorkflowBoundary projectId={projectId}>
        <Outlet />
        <GenerationFailureNotices projectId={projectId} />
      </GenerationWorkflowBoundary>
    </ProjectAssistantProvider>
  )
}
