import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { PlanningStageGuard } from '@/features/planning-reference/planning-reference-page'
import { normalizeTaskViewId, type TaskViewId } from '@/schemas/task'

export const Route = createFileRoute('/_user/projects/$projectId/features')({
  validateSearch: (
    search: Record<string, unknown>,
  ): {
    returnTo?: 'prd' | 'ac' | 'design' | 'tasks'
    view?: TaskViewId
    /** Restores the selected Scope tab across refresh/recovery. */
    scope?: 'map' | 'wireframe'
  } => ({
    returnTo:
      search.returnTo === 'prd' ||
      search.returnTo === 'ac' ||
      search.returnTo === 'design' ||
      search.returnTo === 'tasks'
        ? search.returnTo
        : undefined,
    // R39.1 §18: legacy `list` return links resolve to Phases.
    view: search.view === undefined ? undefined : normalizeTaskViewId(search.view),
    scope: search.scope === 'wireframe' ? 'wireframe' : search.scope === 'map' ? 'map' : undefined,
  }),
  head: () => ({
    meta: [{ title: 'Scope — Specenter' }],
  }),
  component: ProjectFeatureCanvasRoute,
})

function ProjectFeatureCanvasRoute() {
  const { projectId } = Route.useParams()
  const search = Route.useSearch()
  const { returnTo, scope } = search
  const navigate = useNavigate()
  return (
    <PlanningStageGuard
      key={projectId}
      projectId={projectId}
      stage="features"
      from={returnTo}
      initialScopeView={scope}
      onScopeViewPersist={(view) =>
        void navigate({
          to: '/projects/$projectId/features',
          params: { projectId },
          search: { ...search, scope: view },
          replace: true,
        })
      }
    />
  )
}
