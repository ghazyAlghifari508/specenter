import { Link, useNavigate } from '@tanstack/react-router'
import { ArrowLeft, CheckCircle2, FileText, Layers } from 'lucide-react'
import { BrandMark } from '@/components/shared/brand-mark'
import { getButtonClassName } from '@/components/ui/button'
import { useProjectQuery } from '@/features/projects/hooks/use-projects'
import { mockProjectService } from '@/services/mock/projects'
import type { ProjectService } from '@/services/projects'
import { useMockSessionStore } from '@/stores/mock-session'

export interface PrdHandoffPageProps {
  projectId: string
  projectService?: ProjectService
}

export function PrdHandoffPage({
  projectId,
  projectService = mockProjectService,
}: PrdHandoffPageProps) {
  const user = useMockSessionStore((state) => state.user)
  const ownerId = user?.id ?? 'user_demo'
  const projectQuery = useProjectQuery(ownerId, projectId, projectService)
  const navigate = useNavigate()

  if (projectQuery.isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-[14px] text-foreground-secondary">
        Loading PRD workspace...
      </div>
    )
  }

  const project = projectQuery.data ?? null
  const handoff = project?.initialPrdHandoff ?? null

  if (!project || !handoff) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background p-6 text-center text-foreground">
        <h1 className="text-[18px] font-medium">PRD seed not generated yet</h1>
        <p className="mt-1.5 max-w-[420px] text-[13px] text-foreground-secondary">
          Complete your hierarchy on the Feature Canvas and click Generate PRD to create the initial
          PRD sections.
        </p>
        <div className="mt-5 flex gap-2.5">
          <Link
            to="/projects/$projectId/features"
            params={{ projectId }}
            className={getButtonClassName({ variant: 'primary' })}
          >
            Open Feature Canvas
          </Link>
          <Link to="/app" className={getButtonClassName({ variant: 'secondary' })}>
            Back to All projects
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="flex h-[50px] items-center justify-between border-b border-border bg-surface px-5">
        <div className="flex min-w-0 items-center gap-2 text-[14px]">
          <Link to="/app" className="inline-flex items-center gap-2 font-medium">
            <BrandMark size={22} />
            <span>Specenter</span>
          </Link>
          <span className="text-foreground-muted">/</span>
          <span className="truncate font-medium text-foreground-secondary">
            {handoff.projectName}
          </span>
        </div>

        <button
          type="button"
          onClick={() =>
            void navigate({
              to: '/projects/$projectId/features',
              params: { projectId: project.id },
            })
          }
          className={getButtonClassName({ variant: 'secondary', size: 'sm' })}
        >
          <ArrowLeft className="mr-1.5 size-3.5" aria-hidden="true" />
          Back to Feature Canvas
        </button>
      </header>

      <main className="mx-auto max-w-[820px] px-5 py-8">
        <div className="rounded-[14px] border border-border bg-surface-elevated p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex size-9 items-center justify-center rounded-[9px] bg-accent-soft text-accent">
                <FileText className="size-4.5" aria-hidden="true" />
              </span>
              <div>
                <h1 className="text-[18px] font-medium text-foreground">
                  {handoff.projectName} — Initial PRD
                </h1>
                <p className="text-[12px] text-foreground-secondary">{handoff.summary}</p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-2.5 py-1 text-[11px] font-medium text-accent">
              <CheckCircle2 className="size-3.5" aria-hidden="true" />
              PRD handoff ready
            </span>
          </div>

          <div className="mt-5 flex flex-wrap gap-3 border-t border-border pt-4 text-[12px] text-foreground-secondary">
            <span className="inline-flex items-center gap-1.5">
              <Layers className="size-3.5 text-foreground-muted" aria-hidden="true" />
              {handoff.sections.length} structured sections
            </span>
            <span>|</span>
            <span>{handoff.featureTraceability.length} traced features</span>
          </div>
        </div>

        <div className="mt-6 space-y-4">
          {handoff.sections.map((section) => (
            <section
              key={section.id}
              className="rounded-[12px] border border-border bg-surface p-5"
            >
              <h2 className="text-[15px] font-medium text-foreground">{section.heading}</h2>
              <p className="mt-2 whitespace-pre-line text-[13px] leading-[20px] text-foreground-secondary">
                {section.content}
              </p>
            </section>
          ))}
        </div>
      </main>
    </div>
  )
}
