import { createFileRoute } from '@tanstack/react-router'
import { AcHandoffPage } from '@/features/prd/ac-handoff-page'

export const Route = createFileRoute('/_user/projects/$projectId/ac')({
  head: () => ({
    meta: [{ title: 'Acceptance Criteria — Specenter' }],
  }),
  component: ProjectAcHandoffRoute,
})

function ProjectAcHandoffRoute() {
  const { projectId } = Route.useParams()
  return <AcHandoffPage projectId={projectId} />
}
