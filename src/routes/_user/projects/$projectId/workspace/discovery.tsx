import { createFileRoute } from '@tanstack/react-router'
import {
  parseWorkspaceReturnTarget,
  type WorkspaceReturnTarget,
} from '@/features/planning-reference/domain/workspace-navigation'
import { PlanningReferencePage } from '@/features/planning-reference/planning-reference-page'

export const Route = createFileRoute('/_user/projects/$projectId/workspace/discovery')({
  validateSearch: (search: Record<string, unknown>): { from?: WorkspaceReturnTarget } => ({
    from: parseWorkspaceReturnTarget(search.from),
  }),
  head: () => ({
    meta: [{ title: 'Discovery Summary — Specenter' }],
  }),
  component: ProjectWorkspaceDiscoveryReferenceRoute,
})

function ProjectWorkspaceDiscoveryReferenceRoute() {
  const { projectId } = Route.useParams()
  const { from } = Route.useSearch()
  return (
    <PlanningReferencePage
      key={`${projectId}:${from ?? 'default'}`}
      projectId={projectId}
      kind="discovery"
      from={from}
    />
  )
}
