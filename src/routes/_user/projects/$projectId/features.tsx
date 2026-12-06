import { createFileRoute } from '@tanstack/react-router'
import { FeatureCanvasPage } from '@/features/feature-canvas/feature-canvas-page'

export const Route = createFileRoute('/_user/projects/$projectId/features')({
  validateSearch: (
    search: Record<string, unknown>,
  ): {
    returnTo?: 'prd' | 'ac' | 'tasks'
    view?: 'canvas' | 'list' | 'kanban'
  } => ({
    returnTo:
      search.returnTo === 'prd' || search.returnTo === 'ac' || search.returnTo === 'tasks'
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
  const { returnTo, view } = Route.useSearch()
  return (
    <FeatureCanvasPage
      key={projectId}
      projectId={projectId}
      returnTo={returnTo}
      returnTaskView={view}
    />
  )
}
