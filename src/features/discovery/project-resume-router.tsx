import { Link } from '@tanstack/react-router'
import { ArrowLeft, Loader2 } from 'lucide-react'
import { BrandMark } from '@/components/shared/brand-mark'
import { getButtonClassName } from '@/components/ui/button'
import { useProjectQuery } from '@/features/projects/hooks/use-projects'
import type { PlanningStage } from '@/schemas/project'
import { mockProjectService } from '@/services/mock/projects'
import type { ProjectService } from '@/services/projects'
import { useMockSessionStore } from '@/stores/mock-session'
import { FeatureCanvasPage } from '@/features/feature-canvas/feature-canvas-page'
import { PrdWorkspacePage } from '@/features/prd/prd-workspace'
import { TechStackPage } from '@/features/tech-stack/tech-stack-page'
import { DiscoveryPage } from './discovery-page'

export interface ProjectWorkspaceHandoffPageProps {
  projectId: string
  stageParam?: PlanningStage
  projectService?: ProjectService
}

export function ProjectWorkspaceHandoffPage({
  projectId,
  stageParam,
  projectService = mockProjectService,
}: ProjectWorkspaceHandoffPageProps) {
  const user = useMockSessionStore((state) => state.user)
  const ownerId = user?.id ?? 'user_demo'
  const projectQuery = useProjectQuery(ownerId, projectId, projectService)
  const project = projectQuery.data ?? null

  if (projectQuery.isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-foreground-secondary">
        <div className="flex items-center gap-2 text-[14px]">
          <Loader2 className="size-4 animate-spin text-accent" aria-hidden="true" />
          <span>Loading project...</span>
        </div>
      </div>
    )
  }

  const activeStage = stageParam ?? project?.planningStage ?? 'workspace'

  if (project && (activeStage === 'idea' || activeStage === 'discovery')) {
    return (
      <DiscoveryPage
        projectId={project.id}
        projectService={projectService}
        resumedFromLibrary={Boolean(project.discoveryDraft)}
      />
    )
  }

  if (project && activeStage === 'tech-stack') {
    return <TechStackPage projectId={project.id} projectService={projectService} />
  }

  if (
    project &&
    activeStage === 'features' &&
    (project.featureCanvasState || project.featureGenerationHandoff)
  ) {
    return <FeatureCanvasPage projectId={project.id} projectService={projectService} />
  }

  if (
    project &&
    activeStage === 'workspace' &&
    (project.prdWorkspaceState ||
      project.initialPrdHandoff ||
      project.planningStage === 'workspace')
  ) {
    return <PrdWorkspacePage projectId={project.id} projectService={projectService} />
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="flex h-[52px] items-center justify-between border-b border-border bg-background px-5">
        <div className="flex items-center gap-2.5 text-[14px] font-medium">
          <BrandMark size={24} />
          <span>Specenter</span>
          <span className="text-foreground-muted">/</span>
          <span className="text-foreground-secondary">{project ? project.name : projectId}</span>
        </div>

        <Link
          to="/app"
          className={getButtonClassName({ variant: 'secondary', size: 'sm', className: 'h-8' })}
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          <span>Back to All projects</span>
        </Link>
      </header>

      <main className="mx-auto max-w-[640px] px-5 py-10">
        <section className="space-y-3 rounded-[12px] border border-border bg-surface p-6 dark:bg-[#1C1C1C]">
          <span className="inline-flex rounded-full bg-accent-subtle px-2.5 py-0.5 text-[11px] font-medium text-accent-foreground dark:bg-[#0D2C36] dark:text-[#67D8F7]">
            F11–F16 Project Resume Boundary
          </span>
          <h1 className="text-[22px] font-medium tracking-[-0.02em]">
            {project ? project.name : 'Project not found'}
          </h1>
          {project ? (
            <>
              <p className="text-[14px] text-foreground-secondary">{project.description}</p>
              <p className="font-mono text-[12px] text-foreground-muted">
                ID: {project.id} &middot; Stage: {activeStage} &middot; Lifecycle:{' '}
                {project.lifecycle}
              </p>
            </>
          ) : (
            <p className="text-[14px] text-foreground-secondary">
              No matching project was found for ID &ldquo;{projectId}&rdquo;.
            </p>
          )}
        </section>
      </main>
    </div>
  )
}
