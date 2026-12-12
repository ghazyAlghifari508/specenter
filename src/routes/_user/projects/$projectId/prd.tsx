import { createFileRoute } from '@tanstack/react-router'
import { ArtifactRouteGuard } from '@/features/projects/components/artifact-route-guard'
import { PrdWorkspacePage } from '@/features/prd/prd-workspace'

export const Route = createFileRoute('/_user/projects/$projectId/prd')({
  validateSearch: (search: Record<string, unknown>): { section?: string } => ({
    section: typeof search.section === 'string' ? search.section : undefined,
  }),
  head: () => ({
    meta: [{ title: 'Spec Workspace — Specenter' }],
  }),
  component: ProjectPrdWorkspaceRoute,
})

function ProjectPrdWorkspaceRoute() {
  const { projectId } = Route.useParams()
  const { section } = Route.useSearch()
  return (
    <ArtifactRouteGuard projectId={projectId} artifact="prd">
      <PrdWorkspacePage projectId={projectId} targetSectionId={section} />
    </ArtifactRouteGuard>
  )
}
