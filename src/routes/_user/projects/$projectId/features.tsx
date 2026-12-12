import { createFileRoute } from '@tanstack/react-router'
import { PlanningStageGuard } from '@/features/planning-reference/planning-reference-page'

export const Route = createFileRoute('/_user/projects/$projectId/features')({
  validateSearch: (
    search: Record<string, unknown>,
  ): {
    returnTo?: 'prd' | 'ac' | 'design' | 'tasks'
    view?: 'canvas' | 'list' | 'kanban'
  } => ({
    returnTo:
      search.returnTo === 'prd' ||
      search.returnTo === 'ac' ||
      search.returnTo === 'design' ||
      search.returnTo === 'tasks'
        ? search.returnTo
        : undefined,
    view:
      search.view === 'canvas' || search.view === 'list' || search.view === 'kanban'
        ? search.view
        : undefined,
  }),
  head: () => ({
    meta: [{ title: 'Feature Canvas — Specenter' }],
  }),
  component: ProjectFeatureCanvasRoute,
})

function ProjectFeatureCanvasRoute() {
  const { projectId } = Route.useParams()
  const { returnTo } = Route.useSearch()
  return (
    <PlanningStageGuard key={projectId} projectId={projectId} stage="features" from={returnTo} />
  )
}
