import { ChevronDown, ChevronRight, ExternalLink, PanelLeftClose } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { resolveTechnology } from '@/features/tech-stack/content/technology-catalog'
import { TECH_LOGO_MAP } from '@/features/tech-stack/content/technology-logo-map'
import type { ProjectRecord } from '@/schemas/project'
import { buildUpstreamContextSummary } from '../domain/context-sync'

export interface ProjectContextPanelProps {
  project: ProjectRecord
  onOpenFeatureCanvas: () => void
  onClose: () => void
}

function CollapsibleSection({
  title,
  defaultOpen = true,
  children,
}: {
  title: string
  defaultOpen?: boolean
  children: React.ReactNode
}) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <section className="rounded-[9px] border border-border bg-surface-subtle/60">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="flex w-full items-center justify-between px-3 py-2 text-left text-[14px] leading-5 font-medium text-foreground"
      >
        <span>{title}</span>
        {open ? (
          <ChevronDown className="size-3.5 text-foreground-muted" aria-hidden="true" />
        ) : (
          <ChevronRight className="size-3.5 text-foreground-muted" aria-hidden="true" />
        )}
      </button>
      {open ? <div className="border-t border-border-subtle px-3 py-2.5">{children}</div> : null}
    </section>
  )
}

export function ProjectContextPanel({
  project,
  onOpenFeatureCanvas,
  onClose,
}: ProjectContextPanelProps) {
  const summary = buildUpstreamContextSummary(project)
  const customTech = project.techStackDraft?.customTechnologies ?? {}

  return (
    <div className="flex h-full flex-col overflow-hidden bg-surface text-foreground">
      <div className="flex h-11 shrink-0 items-center justify-between border-b border-border px-3.5">
        <h2 className="text-[15px] leading-[22px] font-medium text-foreground">Project context</h2>
        <button
          type="button"
          aria-label="Close project context sidebar"
          title="Close project context sidebar"
          onClick={onClose}
          className="inline-flex size-7 items-center justify-center rounded-[6px] text-foreground-secondary hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
        >
          <PanelLeftClose className="size-4" aria-hidden="true" />
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
        <CollapsibleSection title="Project idea">
          <p className="text-[13px] leading-5 text-foreground-secondary">{summary.projectIdea}</p>
        </CollapsibleSection>

        <CollapsibleSection title="Discovery answers">
          {summary.discoverySummaryItems.length === 0 ? (
            <p className="text-[13px] text-foreground-muted">
              No confirmed discovery questionnaire items recorded.
            </p>
          ) : (
            <dl className="space-y-2 text-[13px] leading-5">
              {summary.discoverySummaryItems.map((item) => (
                <div key={item.label}>
                  <dt className="font-medium text-foreground">{item.label}</dt>
                  <dd className="text-foreground-secondary">{item.value}</dd>
                </div>
              ))}
            </dl>
          )}
        </CollapsibleSection>

        <CollapsibleSection title="Tech stack">
          {summary.techStackItems.length === 0 ? (
            <p className="text-[13px] text-foreground-muted">
              No technology stack selections persisted.
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {summary.techStackItems.map((item) => {
                const techDef = item.technologyId
                  ? resolveTechnology(item.technologyId, customTech)
                  : undefined
                const logoSrc = techDef?.logoKey ? TECH_LOGO_MAP[techDef.logoKey] : undefined
                return (
                  <span
                    key={item.categoryId}
                    className="inline-flex items-center gap-1.5 rounded-[6px] border border-border bg-surface px-2 py-1 text-[12px] text-foreground"
                  >
                    {logoSrc ? (
                      <img src={logoSrc} alt="" className="size-3.5 shrink-0 object-contain" />
                    ) : null}
                    <span>{techDef?.name ?? item.label}</span>
                  </span>
                )
              })}
            </div>
          )}
        </CollapsibleSection>

        <CollapsibleSection title="Feature hierarchy">
          {summary.featureModules.length === 0 ? (
            <p className="text-[13px] text-foreground-muted">Scope has not been created yet.</p>
          ) : (
            <div className="space-y-2 text-[13px] leading-5">
              {summary.featureModules.map((mod) => (
                <div key={mod.moduleId}>
                  <p className="font-medium text-foreground">{mod.moduleTitle}</p>
                  {mod.features.length > 0 ? (
                    <p className="mt-0.5 text-[12px] text-foreground-secondary">
                      {mod.features.map((f) => f.title).join(' - ')}
                    </p>
                  ) : null}
                </div>
              ))}
            </div>
          )}

          <div className="mt-3 pt-2 border-t border-border-subtle">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={onOpenFeatureCanvas}
              className="w-full justify-center gap-1.5"
            >
              <span>Open Scope</span>
              <ExternalLink className="size-3" aria-hidden="true" />
            </Button>
          </div>
        </CollapsibleSection>
      </div>
    </div>
  )
}
