import { createFileRoute } from '@tanstack/react-router'
import { FeatureCanvasPage } from '@/features/feature-canvas/feature-canvas-page'

export const Route = createFileRoute('/_user/projects/$projectId/features')({
  head: () => ({
    meta: [{ title: 'Feature Canvas — Specenter' }],
  }),
  component: ProjectFeatureCanvasRoute,
})

function ProjectFeatureCanvasRoute() {
  const { projectId } = Route.useParams()
  return <FeatureCanvasPage projectId={projectId} />
}
