import { createFileRoute } from '@tanstack/react-router'
import { PrdWorkspacePage } from '@/features/prd/prd-workspace'

export const Route = createFileRoute('/_user/projects/$projectId/prd')({
  validateSearch: (search: Record<string, unknown>): { section?: string } => ({
    section: typeof search.section === 'string' ? search.section : undefined,
  }),
  head: () => ({
    meta: [{ title: 'PRD Workspace — Specenter' }],
  }),
  component: ProjectPrdWorkspaceRoute,
})

function ProjectPrdWorkspaceRoute() {
  const { projectId } = Route.useParams()
  const { section } = Route.useSearch()
  return <PrdWorkspacePage projectId={projectId} targetSectionId={section} />
}
