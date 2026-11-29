import { Link } from '@tanstack/react-router'
import { ArrowLeft, CheckCircle2, Loader2 } from 'lucide-react'
import { PreWorkspaceLayout } from '@/components/layout/pre-workspace/pre-workspace-layout'
import { getButtonClassName } from '@/components/ui/button'
import { useProjectQuery } from '@/features/projects/hooks/use-projects'
import { mockProjectService } from '@/services/mock/projects'
import type { ProjectService } from '@/services/projects'
import { useMockSessionStore } from '@/stores/mock-session'
import { MissingDraftRecoveryCard } from './components/discovery-recovery-state'

export interface TechStackHandoffPageProps {
  projectId: string
  projectService?: ProjectService
}

export function TechStackHandoffPage({
  projectId,
  projectService = mockProjectService,
}: TechStackHandoffPageProps) {
  const user = useMockSessionStore((state) => state.user)
  const ownerId = user?.id ?? 'user_demo'
  const projectQuery = useProjectQuery(ownerId, projectId, projectService)

  if (projectQuery.isLoading) {
    return (
      <PreWorkspaceLayout
        projectLabel="Loading..."
        mode="handoff"
        activeStage="tech-stack"
        completedStages={['idea', 'discovery']}
        mainClassName="justify-center"
      >
        <div className="flex items-center gap-2 text-[14px] text-foreground-secondary">
          <Loader2 className="size-4 animate-spin text-accent" aria-hidden="true" />
          <span>Loading project context...</span>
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
        activeStage="tech-stack"
        completedStages={[]}
        hideStageIndicator
        mainClassName="justify-center"
      >
        <MissingDraftRecoveryCard projectId={projectId} />
      </PreWorkspaceLayout>
    )
  }

  const confirmed = project.confirmedDiscovery

  return (
    <PreWorkspaceLayout
      projectLabel={project.name}
      mode="handoff"
      activeStage="tech-stack"
      completedStages={['idea', 'discovery']}
      onExit={() => {}}
      mainClassName="justify-start"
    >
      <section className="w-full max-w-[700px] space-y-5 rounded-[12px] border border-border bg-surface p-6 dark:bg-[#1C1C1C]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-subtle px-2.5 py-0.5 text-[11px] font-medium text-accent-foreground dark:bg-[#0D2C36] dark:text-[#67D8F7]">
            <CheckCircle2 className="size-3.5" aria-hidden="true" />
            F12 Tech Stack Handoff Boundary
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
            {project.name} &mdash; Ready for Tech Stack selection
          </h1>
          <p className="mt-1.5 text-[14px] leading-[1.55] text-foreground-secondary">
            {confirmed ? confirmed.ideaText : project.description}
          </p>
        </div>

        {confirmed ? (
          <div className="space-y-2 rounded-[10px] border border-border bg-surface-subtle p-4 dark:bg-[#222222]">
            <h2 className="text-[12px] font-medium uppercase tracking-[0.04em] text-foreground-muted">
              Confirmed discovery context ({confirmed.items.length} items)
            </h2>
            <dl className="mt-2 space-y-2 text-[13px]">
              {confirmed.items.map((item) => (
                <div key={item.questionId} className="flex flex-col gap-0.5 sm:flex-row sm:gap-3">
                  <dt className="min-w-[160px] shrink-0 font-medium text-foreground-secondary">
                    {item.sectionTitle}:
                  </dt>
                  <dd className="text-foreground">{item.displayValue}</dd>
                </div>
              ))}
            </dl>
          </div>
        ) : (
          <p className="text-[13px] text-foreground-muted">
            Discovery confirmation saved on stage {project.planningStage}.
          </p>
        )}

        <div className="flex items-center justify-between border-t border-border/70 pt-4">
          <Link
            to="/projects/$projectId/discovery"
            params={{ projectId: project.id }}
            className={getButtonClassName({ variant: 'ghost', size: 'sm' })}
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            <span>Back to discovery</span>
          </Link>
          <span className="font-mono text-[12px] text-foreground-muted">ID: {project.id}</span>
        </div>
      </section>
    </PreWorkspaceLayout>
  )
}
