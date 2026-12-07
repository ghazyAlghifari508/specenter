import { Navigate, useNavigate } from '@tanstack/react-router'
import { Loader2 } from 'lucide-react'
import { ReferencePageNavbar } from '@/components/layout/main-workspace/reference-page-navbar'
import { Button } from '@/components/ui/button'
import { FeatureCanvasPage } from '@/features/feature-canvas/feature-canvas-page'
import { useProjectQuery } from '@/features/projects/hooks/use-projects'
import { mockProjectService } from '@/services/mock/projects'
import type { ProjectService } from '@/services/projects'
import { useMockSessionStore } from '@/stores/mock-session'
import {
  resolveWorkspaceReturnTarget,
  workspaceArtifactRoute,
  type WorkspaceReturnTarget,
} from './domain/workspace-navigation'

export interface FeatureReferencePageProps {
  projectId: string
  from?: WorkspaceReturnTarget
  projectService?: ProjectService
}

/**
 * Read-only Feature Canvas reference route: reuses the existing canvas presentation,
 * but never regenerates features or the initial PRD and never persists layout changes.
 */
export function FeatureReferencePage({
  projectId,
  from,
  projectService = mockProjectService,
}: FeatureReferencePageProps) {
  const user = useMockSessionStore((state) => state.user)
  const ownerId = user?.id ?? 'user_demo'
  const navigate = useNavigate()
  const projectQuery = useProjectQuery(ownerId, projectId, projectService)
  const project = projectQuery.data ?? null

  if (projectQuery.isLoading && !project) {
    return (
      <div className="flex min-h-screen flex-col bg-background text-foreground">
        <ReferencePageNavbar onBack={() => void navigate({ to: '/app' })} />
        <main className="flex flex-1 items-center justify-center">
          <div className="flex items-center gap-2 text-[14px] text-foreground-secondary">
            <Loader2 className="size-4 animate-spin text-accent" aria-hidden="true" />
            <span>Loading feature reference...</span>
          </div>
        </main>
      </div>
    )
  }

  if (!project) {
    return (
      <div className="flex min-h-screen flex-col bg-background text-foreground">
        <ReferencePageNavbar onBack={() => void navigate({ to: '/app' })} />
        <main className="mx-auto flex w-full max-w-[640px] flex-1 items-center px-5 py-10">
          <section className="w-full space-y-3 rounded-[12px] border border-border bg-surface p-6">
            <h1 className="text-[20px] leading-[28px] font-medium">Project not found</h1>
            <p className="text-[14px] leading-[21px] text-foreground-secondary">
              {projectQuery.error?.message ??
                'No project matches this address for the current account.'}
            </p>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => void navigate({ to: '/app' })}
            >
              Back to projects
            </Button>
          </section>
        </main>
      </div>
    )
  }

  if (project.planningStage !== 'workspace') {
    return <Navigate to="/projects/$projectId/features" params={{ projectId }} replace />
  }

  const returnTarget = resolveWorkspaceReturnTarget(project, from)

  return (
    <FeatureCanvasPage
      key={project.id}
      projectId={project.id}
      projectService={projectService}
      referenceMode
      returnTo={returnTarget}
      onReferenceBack={() =>
        void navigate({
          to: workspaceArtifactRoute(returnTarget),
          params: { projectId: project.id },
        })
      }
    />
  )
}
