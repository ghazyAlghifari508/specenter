import { createFileRoute } from '@tanstack/react-router'
import { DesignWorkspacePage } from '@/features/design/design-workspace'
import { ArtifactRouteGuard } from '@/features/projects/components/artifact-route-guard'

export const Route = createFileRoute('/_user/projects/$projectId/design')({
  head: () => ({
    meta: [{ title: 'Design — Specenter' }],
  }),
  component: ProjectDesignRoute,
})

function ProjectDesignRoute() {
  const { projectId } = Route.useParams()
  return (
    <ArtifactRouteGuard projectId={projectId} artifact="design">
      <DesignWorkspacePage projectId={projectId} />
    </ArtifactRouteGuard>
  )
}
