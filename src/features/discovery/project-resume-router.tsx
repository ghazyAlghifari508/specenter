import { Link, Navigate } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { SpecenterLogo } from '@/components/brand'
import { getButtonClassName } from '@/components/ui/button'
import { useProjectQuery } from '@/features/projects/hooks/use-projects'
import { WorkspaceBootScreen } from '@/features/workspace-boot/workspace-boot-screen'
import {
  workspaceReferenceRoute,
  type WorkspaceReferenceStage,
} from '@/features/planning-reference/domain/workspace-navigation'
import type { PlanningStage } from '@/schemas/project'
import { mockProjectService } from '@/services/mock/projects'
import type { ProjectService } from '@/services/projects'
import { useMockSessionStore } from '@/stores/mock-session'
import { FeatureCanvasPage } from '@/features/feature-canvas/feature-canvas-page'
import { PrdWorkspacePage } from '@/features/prd/prd-workspace'
import { TechStackPage } from '@/features/tech-stack/tech-stack-page'
import { resolveArtifactAvailability } from '@/features/projects/domain/artifact-availability'
import { DiscoveryPage } from './discovery-page'

export interface ProjectWorkspaceHandoffPageProps {
  projectId: string
  stageParam?: PlanningStage
  projectService?: ProjectService
}

const STAGE_ORDER: readonly PlanningStage[] = [
  'idea',
  'discovery',
  'tech-stack',
  'features',
  'workspace',
]

/**
 * Entry resolver for `/projects/$projectId`. It maps the canonical project
 * stage onto the implemented feature page; the stage pages themselves own their
 * empty, ungenerated, archived, and failure presentations. A validated `stage`
 * search parameter may only re-open an earlier stage than the project has
 * reached, never skip ahead of committed upstream context.
 */
export function ProjectWorkspaceHandoffPage({
  projectId,
  stageParam,
  projectService = mockProjectService,
}: ProjectWorkspaceHandoffPageProps) {
  const user = useMockSessionStore((state) => state.user)
  const ownerId = user?.id ?? 'user_demo'
  const projectQuery = useProjectQuery(ownerId, projectId, projectService)
  const project = projectQuery.data ?? null

  if (projectQuery.isLoading && !project) {
    // Inside the signed-in shell this boundary is already covered by the single
    // continuously mounted workspace boot loader; it only renders when the page
    // is hosted without that shell, and it uses the same branded presentation
    // rather than a separate generic spinner.
    return <WorkspaceBootScreen />
  }

  if (!project && projectQuery.isError) {
    return (
      <div className="flex min-h-screen flex-col bg-background text-foreground">
        <WorkspaceHeader projectLabel="Project unavailable" />
        <main className="mx-auto flex w-full max-w-[640px] flex-1 items-center px-5 py-10">
          <section className="w-full space-y-3 rounded-[12px] border border-border bg-surface p-6">
            <h1 className="text-[20px] leading-[28px] font-medium">Couldn&apos;t load project</h1>
            <p className="text-[14px] leading-[21px] text-foreground-secondary">
              {projectQuery.error.message ||
                'The project could not be retrieved. Your data is safe.'}
            </p>
            <button
              type="button"
              onClick={() => void projectQuery.refetch()}
              className={getButtonClassName({ variant: 'secondary', size: 'sm' })}
            >
              Try again
            </button>
          </section>
        </main>
      </div>
    )
  }

  if (!project) {
    return (
      <div className="flex min-h-screen flex-col bg-background text-foreground">
        <WorkspaceHeader projectLabel="Project not found" />
        <main className="mx-auto flex w-full max-w-[640px] flex-1 items-center px-5 py-10">
          <section className="w-full space-y-3 rounded-[12px] border border-border bg-surface p-6">
            <h1 className="text-[20px] leading-[28px] font-medium">Project not found</h1>
            <p className="text-[14px] leading-[21px] text-foreground-secondary">
              No project matches this address for the current account. It may have been deleted or
              it may belong to another account.
            </p>
            <Link to="/app" className={getButtonClassName({ variant: 'secondary', size: 'sm' })}>
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              <span>Back to All projects</span>
            </Link>
          </section>
        </main>
      </div>
    )
  }

  const actualStage = project.planningStage
  if (actualStage === 'workspace' && stageParam && stageParam !== 'workspace') {
    const referenceStage: WorkspaceReferenceStage = stageParam === 'idea' ? 'discovery' : stageParam
    return (
      <Navigate
        to={workspaceReferenceRoute(referenceStage)}
        params={{ projectId: project.id }}
        replace
      />
    )
  }
  const activeStage =
    stageParam && STAGE_ORDER.indexOf(stageParam) <= STAGE_ORDER.indexOf(actualStage)
      ? stageParam
      : actualStage

  if (activeStage === 'idea' || activeStage === 'discovery') {
    return (
      <DiscoveryPage
        key={project.id}
        projectId={project.id}
        projectService={projectService}
        resumedFromLibrary={Boolean(project.discoveryDraft)}
      />
    )
  }

  if (activeStage === 'tech-stack') {
    return <TechStackPage key={project.id} projectId={project.id} projectService={projectService} />
  }

  if (activeStage === 'features') {
    return (
      <FeatureCanvasPage key={project.id} projectId={project.id} projectService={projectService} />
    )
  }

  // R38.33: a project whose Design is committed but Tasks are not resumes on
  // the Design workspace instead of the Spec. Every other landing is unchanged.
  if (!stageParam) {
    const availability = resolveArtifactAvailability(project)
    if (availability.design && !availability.tasks) {
      return (
        <Navigate to="/projects/$projectId/design" params={{ projectId }} search={{}} replace />
      )
    }
  }

  return <PrdWorkspacePage projectId={project.id} projectService={projectService} />
}

function WorkspaceHeader({ projectLabel }: { projectLabel: string }) {
  return (
    <header className="flex h-[52px] items-center justify-between border-b border-border bg-background px-5">
      <div className="flex min-w-0 items-center gap-2.5 text-[14px] font-medium">
        <SpecenterLogo kind="lockup" size={96} />
        <span className="shrink-0 text-foreground-muted">/</span>
        <span className="truncate text-foreground-secondary">{projectLabel}</span>
      </div>

      <Link
        to="/app"
        className={getButtonClassName({ variant: 'secondary', size: 'sm', className: 'h-8' })}
      >
        <ArrowLeft className="size-3.5" aria-hidden="true" />
        <span>Back to All projects</span>
      </Link>
    </header>
  )
}
