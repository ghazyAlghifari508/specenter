import { createFileRoute } from '@tanstack/react-router'
import { PlanningStageGuard } from '@/features/planning-reference/planning-reference-page'

export const Route = createFileRoute('/_user/projects/$projectId/tech-stack')({
  head: () => ({
    meta: [{ title: 'Tech stack — Specenter' }],
  }),
  component: ProjectTechStackRoute,
})

function ProjectTechStackRoute() {
  const { projectId } = Route.useParams()
  return <PlanningStageGuard key={projectId} projectId={projectId} stage="tech-stack" />
}
