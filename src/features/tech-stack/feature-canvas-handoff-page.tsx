import { Link } from '@tanstack/react-router'
import { ArrowLeft, CheckCircle2, Loader2 } from 'lucide-react'
import { PreWorkspaceLayout } from '@/components/layout/pre-workspace/pre-workspace-layout'
import { getButtonClassName } from '@/components/ui/button'
import { MissingDraftRecoveryCard } from '@/features/discovery/components/discovery-recovery-state'
import { useProjectQuery } from '@/features/projects/hooks/use-projects'
import { mockProjectService } from '@/services/mock/projects'
import type { ProjectService } from '@/services/projects'
import { useMockSessionStore } from '@/stores/mock-session'
import { resolveTechnology } from './content/technology-catalog'

export interface FeatureCanvasHandoffPageProps {
  projectId: string
  projectService?: ProjectService
}

export function FeatureCanvasHandoffPage({
  projectId,
  projectService = mockProjectService,
}: FeatureCanvasHandoffPageProps) {
  const user = useMockSessionStore((state) => state.user)
  const ownerId = user?.id ?? 'user_demo'
  const projectQuery = useProjectQuery(ownerId, projectId, projectService)

  if (projectQuery.isLoading) {
    return (
      <PreWorkspaceLayout
        projectLabel="Loading..."
        mode="handoff"
        activeStage="features"
        completedStages={['idea', 'discovery', 'tech-stack']}
        mainClassName="justify-center"
      >
        <div className="flex items-center gap-2 text-[14px] text-foreground-secondary">
          <Loader2 className="size-4 animate-spin text-accent" aria-hidden="true" />
          <span>Loading feature handoff...</span>
        </div>
      </PreWorkspaceLayout>
    )
  }

  const project = projectQuery.data
  if (!project) {
    return (
      <PreWorkspaceLayout
        projectLabel="Project not found"
        mode="handoff"
        activeStage="features"
        completedStages={[]}
        hideStageIndicator
        mainClassName="justify-center"
      >
        <MissingDraftRecoveryCard projectId={projectId} />
      </PreWorkspaceLayout>
    )
  }

  const handoff = project.featureGenerationHandoff

  return (
    <PreWorkspaceLayout
      projectLabel={project.name}
      mode="handoff"
      activeStage="features"
      completedStages={['idea', 'discovery', 'tech-stack']}
      mainClassName="justify-start"
    >
      <section className="w-full max-w-[760px] space-y-5 rounded-[12px] border border-border bg-surface p-6 dark:bg-[#1C1C1C]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-subtle px-2.5 py-0.5 text-[11px] font-medium text-accent-foreground dark:bg-[#0D2C36] dark:text-[#67D8F7]">
            <CheckCircle2 className="size-3.5" aria-hidden="true" />
            F13 Feature Canvas Handoff Boundary
          </span>

          <Link
            to="/app"
            className={getButtonClassName({ variant: 'secondary', size: 'sm', className: 'h-8' })}
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            <span>Back to All projects</span>
          </Link>
        </div>

        <div>
          <h1 className="text-[22px] font-medium tracking-[-0.02em] text-foreground">
            {project.name} &mdash; Ready for Feature Canvas
          </h1>
          <p className="mt-1.5 text-[14px] leading-[1.55] text-foreground-secondary">
            {handoff
              ? `${handoff.seedNodes.length} initial feature hierarchy nodes prepared from confirmed discovery (${handoff.discoveryRevision}) and selected stack (${handoff.stackRevision}).`
              : 'No generated feature seed is stored yet for this project.'}
          </p>
        </div>

        {handoff ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-[10px] border border-border bg-surface-subtle p-4 dark:bg-[#222226]">
              <h2 className="text-[12px] font-medium uppercase tracking-[0.04em] text-foreground-muted">
                Confirmed tech stack ({handoff.selections.length})
              </h2>
              <ul className="mt-2 space-y-1.5 text-[13px]">
                {handoff.categories.map((cat) => {
                  const sel = handoff.selections.find((s) => s.categoryId === cat.id)
                  const tech = sel
                    ? resolveTechnology(sel.technologyId, handoff.customTechnologies)
                    : null
                  return (
                    <li key={cat.id} className="flex justify-between gap-2">
                      <span className="text-foreground-secondary">{cat.name}</span>
                      <span className="font-medium text-foreground">
                        {tech?.name ?? 'Not selected'}
                      </span>
                    </li>
                  )
                })}
              </ul>
            </div>

            <div className="rounded-[10px] border border-border bg-surface-subtle p-4 dark:bg-[#222226]">
              <h2 className="text-[12px] font-medium uppercase tracking-[0.04em] text-foreground-muted">
                Prepared feature modules
              </h2>
              <ul className="mt-2 space-y-1.5 text-[13px]">
                {handoff.seedNodes
                  .filter((node) => node.kind === 'module')
                  .map((mod) => (
                    <li key={mod.id} className="flex items-center justify-between gap-2">
                      <span className="font-medium text-foreground">{mod.title}</span>
                      {mod.subtitle ? (
                        <span className="text-[12px] text-foreground-muted">{mod.subtitle}</span>
                      ) : null}
                    </li>
                  ))}
              </ul>
            </div>
          </div>
        ) : null}

        <div className="flex items-center justify-between border-t border-border/70 pt-4">
          <Link
            to="/projects/$projectId/tech-stack"
            params={{ projectId: project.id }}
            className={getButtonClassName({ variant: 'ghost', size: 'sm' })}
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            <span>Back to tech stack</span>
          </Link>
          <span className="font-mono text-[12px] text-foreground-muted">ID: {project.id}</span>
        </div>
      </section>
    </PreWorkspaceLayout>
  )
}
