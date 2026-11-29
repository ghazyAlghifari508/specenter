import { Link, useNavigate } from '@tanstack/react-router'
import { CheckCircle2, FileCheck2 } from 'lucide-react'
import { WorkspaceLayout } from '@/components/layout/main-workspace/workspace-layout'
import { getButtonClassName } from '@/components/ui/button'
import { useProjectQuery } from '@/features/projects/hooks/use-projects'
import { mockProjectService } from '@/services/mock/projects'
import type { ProjectService } from '@/services/projects'
import { useMockSessionStore } from '@/stores/mock-session'

export interface AcHandoffPageProps {
  projectId: string
  projectService?: ProjectService
}

export function AcHandoffPage({
  projectId,
  projectService = mockProjectService,
}: AcHandoffPageProps) {
  const user = useMockSessionStore((state) => state.user)
  const ownerId = user?.id ?? 'user_demo'
  const projectQuery = useProjectQuery(ownerId, projectId, projectService)
  const navigate = useNavigate()

  const project = projectQuery.data ?? null
  const result = project?.acceptanceCriteriaGenerationResult ?? null

  if (projectQuery.isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-[14px] text-foreground-secondary">
        Loading acceptance criteria workspace...
      </div>
    )
  }

  if (!project || !result) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background p-6 text-center text-foreground">
        <h1 className="text-[18px] font-medium">Acceptance criteria not generated yet</h1>
        <p className="mt-1.5 max-w-[420px] text-[13px] text-foreground-secondary">
          Return to your PRD workspace and click Generate AC to generate Given/When/Then criteria
          from your committed requirements.
        </p>
        <div className="mt-5 flex gap-2.5">
          <Link
            to="/projects/$projectId/prd"
            params={{ projectId }}
            className={getButtonClassName({ variant: 'primary' })}
          >
            Back to PRD
          </Link>
          <Link to="/app" className={getButtonClassName({ variant: 'secondary' })}>
            Back to All projects
          </Link>
        </div>
      </div>
    )
  }

  return (
    <WorkspaceLayout
      projectName={project.name}
      activeArtifact="ac"
      hasAc={true}
      acNeedsReview={Boolean(project.downstreamArtifactStatus?.acNeedsReview)}
      hasTasks={Boolean(project.taskGraphPreview)}
      tasksNeedsReview={Boolean(project.downstreamArtifactStatus?.tasksNeedsReview)}
      saveState="saved"
      activePanel={null}
      tocOpen={false}
      onTogglePanel={() =>
        void navigate({ to: '/projects/$projectId/prd', params: { projectId: project.id } })
      }
      onClosePanel={() => {}}
      onToggleToc={() => {}}
      onCloseToc={() => {}}
      onSelectArtifact={(artifact) => {
        if (artifact === 'prd') {
          void navigate({ to: '/projects/$projectId/prd', params: { projectId: project.id } })
        }
      }}
      onNavigateFeatureCanvas={() =>
        void navigate({ to: '/projects/$projectId/features', params: { projectId: project.id } })
      }
      onNavigateTechStack={() =>
        void navigate({ to: '/projects/$projectId/tech-stack', params: { projectId: project.id } })
      }
      onNavigateDiscovery={() =>
        void navigate({ to: '/projects/$projectId/discovery', params: { projectId: project.id } })
      }
      onBackToProjects={() => void navigate({ to: '/app' })}
      onOpenExport={() =>
        void navigate({ to: '/projects/$projectId/prd', params: { projectId: project.id } })
      }
    >
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-8">
        <div className="mx-auto max-w-[780px] space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-border bg-surface-elevated p-5">
            <div className="flex items-center gap-3">
              <span className="inline-flex size-9 items-center justify-center rounded-[9px] bg-accent-soft text-accent">
                <FileCheck2 className="size-4.5" aria-hidden="true" />
              </span>
              <div>
                <h1 className="text-[17px] font-medium text-foreground">
                  {project.name} — Acceptance Criteria Seed
                </h1>
                <p className="text-[12px] text-foreground-secondary">
                  {result.criteria.length} generated scenarios linked to PRD revision{' '}
                  {result.sourcePrdRevision}. Full interactive Given/When/Then editing arrives in
                  F15.
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2.5 py-1 text-[11px] font-medium text-accent">
              <CheckCircle2 className="size-3.5" aria-hidden="true" />
              F15 handoff ready
            </span>
          </div>

          <div className="space-y-3">
            {result.criteria.map((c) => (
              <div key={c.id} className="rounded-[10px] border border-border bg-surface p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-surface-selected px-2 py-0.5 font-mono text-[11px] font-medium text-foreground">
                      {c.id}
                    </span>
                    <h2 className="text-[13px] font-medium text-foreground">{c.title}</h2>
                  </div>
                  <span className="text-[11px] text-foreground-muted">{c.moduleTitle}</span>
                </div>
                <dl className="mt-3 grid gap-2 text-[12px] sm:grid-cols-3">
                  <div className="rounded bg-surface-subtle p-2">
                    <dt className="font-semibold text-foreground-muted">GIVEN</dt>
                    <dd className="mt-0.5 text-foreground-secondary">{c.givenText}</dd>
                  </div>
                  <div className="rounded bg-surface-subtle p-2">
                    <dt className="font-semibold text-foreground-muted">WHEN</dt>
                    <dd className="mt-0.5 text-foreground-secondary">{c.whenText}</dd>
                  </div>
                  <div className="rounded bg-surface-subtle p-2">
                    <dt className="font-semibold text-foreground-muted">THEN</dt>
                    <dd className="mt-0.5 text-foreground-secondary">{c.thenText}</dd>
                  </div>
                </dl>
              </div>
            ))}
          </div>
        </div>
      </div>
    </WorkspaceLayout>
  )
}
