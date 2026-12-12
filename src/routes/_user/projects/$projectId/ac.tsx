import { createFileRoute } from '@tanstack/react-router'
import { AcWorkspacePage } from '@/features/ac/ac-workspace'
import { ArtifactRouteGuard } from '@/features/projects/components/artifact-route-guard'

export const Route = createFileRoute('/_user/projects/$projectId/ac')({
  validateSearch: (
    search: Record<string, unknown>,
  ): { criterion?: string; generateTasks?: string } => ({
    criterion: typeof search.criterion === 'string' ? search.criterion : undefined,
    generateTasks: typeof search.generateTasks === 'string' ? search.generateTasks : undefined,
  }),
  head: () => ({
    meta: [{ title: 'Acceptance Criteria — Specenter' }],
  }),
  component: ProjectAcRoute,
})

function ProjectAcRoute() {
  const { projectId } = Route.useParams()
  const { criterion, generateTasks } = Route.useSearch()
  return (
    <ArtifactRouteGuard projectId={projectId} artifact="ac">
      <AcWorkspacePage
        projectId={projectId}
        targetCriterionId={criterion}
        generateTasksOnMount={generateTasks === 'true'}
      />
    </ArtifactRouteGuard>
  )
}
