import { createFileRoute } from '@tanstack/react-router'
import { PlanningStageGuard } from '@/features/planning-reference/planning-reference-page'

export const Route = createFileRoute('/_user/projects/$projectId/discovery')({
  head: () => ({
    meta: [{ title: 'Discovery — Specenter' }],
  }),
  component: ProjectDiscoveryRoute,
})

function ProjectDiscoveryRoute() {
  const { projectId } = Route.useParams()
  return <PlanningStageGuard key={projectId} projectId={projectId} stage="discovery" />
}
