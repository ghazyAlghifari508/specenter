import { createFileRoute } from '@tanstack/react-router'
import { AcWorkspacePage } from '@/features/ac/ac-workspace'

export const Route = createFileRoute('/_user/projects/$projectId/ac')({
  head: () => ({
    meta: [{ title: 'Acceptance Criteria — Specenter' }],
  }),
  component: ProjectAcRoute,
})

function ProjectAcRoute() {
  const { projectId } = Route.useParams()
  return <AcWorkspacePage projectId={projectId} />
}
