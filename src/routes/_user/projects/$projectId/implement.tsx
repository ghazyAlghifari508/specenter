import { createFileRoute } from '@tanstack/react-router'
import { ImplementPage } from '@/features/project-handoff/components/implement-page'

export const Route = createFileRoute('/_user/projects/$projectId/implement')({
  head: () => ({
    meta: [{ title: 'Implement with AI — Specenter' }],
  }),
  component: ProjectImplementRoute,
})

function ProjectImplementRoute() {
  const { projectId } = Route.useParams()
  return <ImplementPage key={projectId} projectId={projectId} />
}
