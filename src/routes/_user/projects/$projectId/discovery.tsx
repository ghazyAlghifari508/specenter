import { createFileRoute } from '@tanstack/react-router'
import { DiscoveryPage } from '@/features/discovery/discovery-page'

export const Route = createFileRoute('/_user/projects/$projectId/discovery')({
  head: () => ({
    meta: [{ title: 'Discovery — Specenter' }],
  }),
  component: ProjectDiscoveryRoute,
})

function ProjectDiscoveryRoute() {
  const { projectId } = Route.useParams()
  return <DiscoveryPage key={projectId} projectId={projectId} />
}
