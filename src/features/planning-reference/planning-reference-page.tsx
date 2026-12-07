import { Navigate, useNavigate } from '@tanstack/react-router'
import { Loader2 } from 'lucide-react'
import { useMemo, type ReactNode } from 'react'
import { ReferencePageNavbar } from '@/components/layout/main-workspace/reference-page-navbar'
import { Button } from '@/components/ui/button'
import { DiscoveryPage } from '@/features/discovery/discovery-page'
import { FeatureCanvasPage } from '@/features/feature-canvas/feature-canvas-page'
import { resolveTechnology } from '@/features/tech-stack/content/technology-catalog'
import { TechStackPage } from '@/features/tech-stack/tech-stack-page'
import { TechnologyLogo } from '@/features/tech-stack/components/technology-logo'
import { useProjectQuery } from '@/features/projects/hooks/use-projects'
import { mockProjectService } from '@/services/mock/projects'
import type { ProjectService } from '@/services/projects'
import { useMockSessionStore } from '@/stores/mock-session'
import type { ConfirmedDiscoveryContext } from '@/schemas/discovery'
import type { ProjectRecord } from '@/schemas/project'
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

export function PlanningReferencePage({
  projectId,
  kind,
  from,
  projectService = mockProjectService,
}: PlanningReferencePageProps) {
  const user = useMockSessionStore((state) => state.user)
  const ownerId = user?.id ?? 'user_demo'
  const navigate = useNavigate()
  const projectQuery = useProjectQuery(ownerId, projectId, projectService)
  const project = projectQuery.data ?? null

  if (projectQuery.isLoading && !project) {
    return (
      <ReferenceShell onBack={() => void navigate({ to: '/app' })}>
        <div className="flex items-center gap-2 py-16 text-[14px] text-foreground-secondary">
          <Loader2 className="size-4 animate-spin text-accent" aria-hidden="true" />
          <span>Loading reference page...</span>
        </div>
      </ReferenceShell>
    )
  }

  if (!project) {
    return (
      <ReferenceShell onBack={() => void navigate({ to: '/app' })}>
        <section className="w-full max-w-[560px] space-y-3 rounded-[12px] border border-border bg-surface p-6">
          <h1 className="text-[20px] leading-[28px] font-medium">Project not found</h1>
          <p className="text-[14px] leading-[21px] text-foreground-secondary">
            {projectQuery.error?.message ??
              'No project matches this address for the current account. It may have been deleted or it may belong to another account.'}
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
      </ReferenceShell>
    )
  }

  if (project.planningStage !== 'workspace') {
    return <Navigate to={planningStageRoute(kind)} params={{ projectId: project.id }} replace />
  }

  const returnTarget = resolveWorkspaceReturnTarget(project, from)

  return (
    <ReferenceShell
      onBack={() =>
        void navigate({
          to: workspaceArtifactRoute(returnTarget),
          params: { projectId: project.id },
        })
      }
    >
      {kind === 'discovery' ? (
        <DiscoverySummaryContent project={project} />
      ) : (
        <TechStackSummaryContent project={project} />
      )}
    </ReferenceShell>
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

interface DiscoveryGroup {
  sectionTitle: string
  items: ConfirmedDiscoveryContext['items']
}

function groupDiscoveryItems(discovery: ConfirmedDiscoveryContext): DiscoveryGroup[] {
  const groups: DiscoveryGroup[] = []
  for (const item of discovery.items) {
    const existing = groups.find((group) => group.sectionTitle === item.sectionTitle)
    if (existing) existing.items.push(item)
    else groups.push({ sectionTitle: item.sectionTitle, items: [item] })
  }
  return groups
}

function DiscoverySummaryContent({ project }: { project: ProjectRecord }) {
  const discovery = project.confirmedDiscovery ?? null
  const groups = useMemo(() => (discovery ? groupDiscoveryItems(discovery) : []), [discovery])

  return (
    <div className="w-full">
      <h1 className="text-[22px] leading-[30px] font-[550] tracking-[-0.015em] text-foreground">
        Discovery Summary
      </h1>
      <p className="mt-1.5 text-[14px] leading-[22px] text-foreground-secondary">
        Review the confirmed project decisions.
      </p>

      {!discovery || groups.length === 0 ? (
        <p className="mt-8 text-[14px] leading-[22px] text-foreground-secondary">
          No confirmed Discovery answers are recorded for this project yet.
        </p>
      ) : (
        <div className="mt-8 space-y-7">
          {groups.map((group) => (
            <section key={group.sectionTitle} aria-label={group.sectionTitle}>
              <h2 className="text-[12px] leading-[18px] font-medium tracking-[0.06em] text-foreground-muted uppercase">
                {group.sectionTitle}
              </h2>
              <dl className="mt-2 space-y-3.5">
                {group.items.map((item) => (
                  <div key={`${item.code}-${item.questionId}`}>
                    <dt className="text-[14px] leading-[21px] text-foreground-secondary">
                      {item.prompt}
                    </dt>
                    <dd className="mt-1 text-[14px] leading-[22px] text-foreground">
                      {item.displayValue}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}

function TechStackSummaryContent({ project }: { project: ProjectRecord }) {
  const draft = project.techStackDraft ?? null
  const entries = useMemo(() => {
    if (!draft) return []
    return draft.categories.flatMap((category) => {
      const selection = draft.selections.find((item) => item.categoryId === category.id)
      if (!selection?.technologyId) return []
      const technology = resolveTechnology(selection.technologyId, draft.customTechnologies)
      if (!technology) return []
      return [
        {
          categoryId: category.id,
          categoryName: category.name,
          technology,
          detail: selection.rationale.trim() || technology.shortDescription,
        },
      ]
    })
  }, [draft])

  return (
    <div className="w-full">
      <h1 className="text-[22px] leading-[30px] font-[550] tracking-[-0.015em] text-foreground">
        Tech Stack
      </h1>
      <p className="mt-1.5 text-[14px] leading-[22px] text-foreground-secondary">
        Technologies selected for this project.
      </p>

      {entries.length === 0 ? (
        <p className="mt-8 text-[14px] leading-[22px] text-foreground-secondary">
          No confirmed technology selections are recorded for this project yet.
        </p>
      ) : (
        <ul className="mt-8 space-y-5">
          {entries.map((entry) => (
            <li key={entry.categoryId} className="flex items-start gap-3">
              <TechnologyLogo technology={entry.technology} size={36} />
              <div className="min-w-0">
                <p className="text-[12px] leading-[18px] font-medium text-foreground-muted">
                  {entry.categoryName}
                </p>
                <p className="text-[15px] leading-[22px] font-medium text-foreground">
                  {entry.technology.name}
                </p>
                <p className="mt-0.5 text-[13px] leading-[20px] text-foreground-secondary">
                  {entry.detail}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** Redirects completed projects from editable planning routes to the reference route. */
export function PlanningStageGuard({
  projectId,
  stage,
  from,
  projectService = mockProjectService,
}: {
  projectId: string
  stage: WorkspaceReferenceStage
  from?: WorkspaceReturnTarget
  projectService?: ProjectService
}) {
  const user = useMockSessionStore((state) => state.user)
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
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-foreground-secondary">
        <div className="flex items-center gap-2 text-[14px]">
          <Loader2 className="size-4 animate-spin text-accent" aria-hidden="true" />
          <span>Loading project...</span>
        </div>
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

  return <PlanningStagePage projectId={project.id} stage={stage} projectService={projectService} />
}

function PlanningStagePage({
  projectId,
  stage,
  projectService,
}: {
  projectId: string
  stage: WorkspaceReferenceStage
  projectService: ProjectService
}) {
  if (stage === 'discovery') {
    return <DiscoveryPage key={projectId} projectId={projectId} projectService={projectService} />
  }
  if (stage === 'tech-stack') {
    return <TechStackPage key={projectId} projectId={projectId} projectService={projectService} />
  }
  return <FeatureCanvasPage key={projectId} projectId={projectId} projectService={projectService} />
}
