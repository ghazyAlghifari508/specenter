import { createFileRoute } from '@tanstack/react-router'
import { PrdWorkspacePage } from '@/features/prd/prd-workspace'

export const Route = createFileRoute('/_user/projects/$projectId/prd')({
  head: () => ({
    meta: [{ title: 'PRD Workspace — Specenter' }],
  }),
  component: ProjectPrdWorkspaceRoute,
})

function ProjectPrdWorkspaceRoute() {
  const { projectId } = Route.useParams()
  return <PrdWorkspacePage projectId={projectId} />
}
