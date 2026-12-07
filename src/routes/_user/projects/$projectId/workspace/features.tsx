import { createFileRoute } from '@tanstack/react-router'
import {
  parseWorkspaceReturnTarget,
  type WorkspaceReturnTarget,
} from '@/features/planning-reference/domain/workspace-navigation'
import { FeatureReferencePage } from '@/features/planning-reference/feature-reference-page'

export const Route = createFileRoute('/_user/projects/$projectId/workspace/features')({
  validateSearch: (search: Record<string, unknown>): { from?: WorkspaceReturnTarget } => ({
    from: parseWorkspaceReturnTarget(search.from),
  }),
  head: () => ({
    meta: [{ title: 'Feature Canvas — Specenter' }],
  }),
  component: ProjectWorkspaceFeatureReferenceRoute,
})

function ProjectWorkspaceFeatureReferenceRoute() {
  const { projectId } = Route.useParams()
  const { from } = Route.useSearch()
  return (
    <FeatureReferencePage
      key={`${projectId}:${from ?? 'default'}`}
      projectId={projectId}
      from={from}
    />
  )
}
