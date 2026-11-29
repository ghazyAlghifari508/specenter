import { createFileRoute } from '@tanstack/react-router'
import { ProjectWorkspaceHandoffPage } from '@/features/discovery/project-resume-router'
import { PlanningStageSchema, type PlanningStage } from '@/schemas/project'

export interface ProjectDestinationSearch {
  stage?: PlanningStage
}

export const Route = createFileRoute('/_user/projects/$projectId/')({
  validateSearch: (search: Record<string, unknown>): ProjectDestinationSearch => {
    const parsedStage = PlanningStageSchema.safeParse(search.stage)
    return parsedStage.success ? { stage: parsedStage.data } : {}
  },
  head: () => ({
    meta: [{ title: 'Project resume — Specenter' }],
  }),
  component: ProjectIndexRoute,
})

function ProjectIndexRoute() {
  const { projectId } = Route.useParams()
  const { stage } = Route.useSearch()
  return <ProjectWorkspaceHandoffPage projectId={projectId} stageParam={stage} />
}
