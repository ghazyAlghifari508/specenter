import { createFileRoute } from '@tanstack/react-router'
import { TechStackPage } from '@/features/tech-stack/tech-stack-page'

export const Route = createFileRoute('/_user/projects/$projectId/tech-stack')({
  head: () => ({
    meta: [{ title: 'Tech stack — Specenter' }],
  }),
  component: ProjectTechStackRoute,
})

function ProjectTechStackRoute() {
  const { projectId } = Route.useParams()
  return <TechStackPage key={projectId} projectId={projectId} />
}
