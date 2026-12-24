import { Navigate, useNavigate } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { ReferencePageNavbar } from '@/components/layout/main-workspace/reference-page-navbar'
import { Button } from '@/components/ui/button'
import { DiscoveryPage } from '@/features/discovery/discovery-page'
import { FeatureCanvasPage } from '@/features/feature-canvas/feature-canvas-page'
import { TechStackPage } from '@/features/tech-stack/tech-stack-page'
import { useProjectQuery } from '@/features/projects/hooks/use-projects'
import { serverProjectService } from '@/services/project-client'
import type { ProjectService } from '@/services/projects'
import { useSessionStore } from '@/stores/session'
import { GenerationStateScreen } from '@/components/brand'
import {
  planningStageRoute,
  resolveWorkspaceReturnTarget,
  workspaceArtifactRoute,
  workspaceReferenceRoute,
  type WorkspaceReferenceStage,
  type WorkspaceReturnTarget,
} from './domain/workspace-navigation'

export interface PlanningReferencePageProps {
  projectId: string
  kind: Exclude<WorkspaceReferenceStage, 'features'>
  from?: WorkspaceReturnTarget
  projectService?: ProjectService
}

/**
 * Read-only workspace reference for Discovery Summary and Tech Stack. It reuses the
 * exact pre-planning page components in their `reference` mode so the approved UI,
 * cards, icons and typography stay identical; only editing and generation are disabled.
 */
export function PlanningReferencePage({
  projectId,
  kind,
  from,
  projectService = serverProjectService,
}: PlanningReferencePageProps) {
  const user = useSessionStore((state) => state.user)
  const ownerId = user?.id ?? 'user_demo'
  const navigate = useNavigate()
  const projectQuery = useProjectQuery(ownerId, projectId, projectService)
  const project = projectQuery.data ?? null

  if (projectQuery.isLoading && !project) {
    return <GenerationStateScreen label="Loading reference" />
  }

  if (!project) {
    return (
      <ReferenceShell onBack={() => void navigate({ to: '/app' })}>
        <ReferenceUnavailable
          message={
            projectQuery.error?.message ??
            'No project matches this address for the current account. It may have been deleted or it may belong to another account.'
          }
          onBack={() => void navigate({ to: '/app' })}
        />
      </ReferenceShell>
    )
  }

  if (project.planningStage !== 'workspace') {
    return <Navigate to={planningStageRoute(kind)} params={{ projectId: project.id }} replace />
  }

  const returnTarget = resolveWorkspaceReturnTarget(project, from)
  const onReferenceBack = () =>
    void navigate({
      to: workspaceArtifactRoute(returnTarget),
      params: { projectId: project.id },
    })

  return kind === 'discovery' ? (
    <DiscoveryPage
      key={project.id}
      projectId={project.id}
      projectService={projectService}
      mode="reference"
      onReferenceBack={onReferenceBack}
    />
  ) : (
    <TechStackPage
      key={project.id}
      projectId={project.id}
      projectService={projectService}
      mode="reference"
      onReferenceBack={onReferenceBack}
    />
  )
}

/** Redirects completed projects from editable planning routes to the reference route. */
export function PlanningStageGuard({
  projectId,
  stage,
  from,
  initialScopeView,
  onScopeViewPersist,
  projectService = serverProjectService,
}: {
  projectId: string
  stage: WorkspaceReferenceStage
  from?: WorkspaceReturnTarget
  initialScopeView?: 'map' | 'wireframe'
  onScopeViewPersist?: (view: 'map' | 'wireframe') => void
  projectService?: ProjectService
}) {
  const user = useSessionStore((state) => state.user)
  const ownerId = user?.id ?? 'user_demo'
  const navigate = useNavigate()
  const projectQuery = useProjectQuery(ownerId, projectId, projectService)
  const project = projectQuery.data ?? null

  if (project?.planningStage === 'workspace') {
    return (
      <Navigate
        to={workspaceReferenceRoute(stage)}
        params={{ projectId }}
        search={from ? { from } : {}}
        replace
      />
    )
  }

  if (projectQuery.isLoading && !project) {
    return <GenerationStateScreen label="Loading reference" />
  }

  if (!project) {
    return (
      <div className="flex min-h-screen flex-col bg-background text-foreground">
        <ReferencePageNavbar onBack={() => void navigate({ to: '/app' })} />
        <main className="mx-auto flex w-full max-w-[640px] flex-1 items-center px-5 py-10">
          <ReferenceUnavailable
            message={
              projectQuery.error?.message ??
              'No project matches this address for the current account.'
            }
            onBack={() => void navigate({ to: '/app' })}
          />
        </main>
      </div>
    )
  }

  return (
    <PlanningStagePage
      projectId={project.id}
      stage={stage}
      projectService={projectService}
      initialScopeView={initialScopeView}
      onScopeViewPersist={onScopeViewPersist}
    />
  )
}

function PlanningStagePage({
  projectId,
  stage,
  projectService,
  initialScopeView,
  onScopeViewPersist,
}: {
  projectId: string
  stage: WorkspaceReferenceStage
  projectService: ProjectService
  initialScopeView?: 'map' | 'wireframe'
  onScopeViewPersist?: (view: 'map' | 'wireframe') => void
}) {
  if (stage === 'discovery') {
    return <DiscoveryPage key={projectId} projectId={projectId} projectService={projectService} />
  }
  if (stage === 'tech-stack') {
    return <TechStackPage key={projectId} projectId={projectId} projectService={projectService} />
  }
  return (
    <FeatureCanvasPage
      key={projectId}
      projectId={projectId}
      projectService={projectService}
      initialScopeView={initialScopeView}
      onScopeViewPersist={onScopeViewPersist}
    />
  )
}

function ReferenceShell({ onBack, children }: { onBack: () => void; children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <ReferencePageNavbar onBack={onBack} />
      <main className="mx-auto flex w-full max-w-[720px] flex-1 flex-col px-5 py-10">
        {children}
      </main>
    </div>
  )
}

function ReferenceUnavailable({ message, onBack }: { message: string; onBack: () => void }) {
  return (
    <section className="w-full max-w-[560px] space-y-3 rounded-[12px] border border-border bg-surface p-6">
      <h1 className="text-[20px] leading-[28px] font-medium">Project not found</h1>
      <p className="text-[14px] leading-[21px] text-foreground-secondary">{message}</p>
      <Button type="button" variant="secondary" size="sm" onClick={onBack}>
        Back to projects
      </Button>
    </section>
  )
}
