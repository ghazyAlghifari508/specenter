import { createFileRoute } from '@tanstack/react-router'
import { ExportPage } from '@/features/project-export/components/export-page'

export const Route = createFileRoute('/_user/projects/$projectId/export')({
  head: () => ({
    meta: [{ title: 'Export project — Specenter' }],
  }),
  component: ProjectExportRoute,
})

function ProjectExportRoute() {
  const { projectId } = Route.useParams()
  return <ExportPage key={projectId} projectId={projectId} />
}
