import { createFileRoute } from '@tanstack/react-router'
import { DesignWorkspacePage } from '@/features/design/design-workspace'
import { ArtifactRouteGuard } from '@/features/projects/components/artifact-route-guard'

export const Route = createFileRoute('/_user/projects/$projectId/design')({
  head: () => ({
    meta: [{ title: 'Design — Specenter' }],
  }),
  component: ProjectDesignRoute,
  // R38.36 §14: optional deep link to one committed screen (Task Inspector).
  validateSearch: (search: Record<string, unknown>): { screen?: string } => ({
    screen:
      typeof search.screen === 'string' && search.screen.length > 0 ? search.screen : undefined,
  }),
})

function ProjectDesignRoute() {
  const { projectId } = Route.useParams()
  const { screen } = Route.useSearch()
  return (
    <ArtifactRouteGuard projectId={projectId} artifact="design">
      <DesignWorkspacePage projectId={projectId} initialScreenId={screen} />
    </ArtifactRouteGuard>
  )
}
