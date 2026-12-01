import { useId, useState } from 'react'
import { PublicContainer } from '@/components/layout/public/public-container'
import { cn } from '@/lib/cn'

type CapabilityId = 'resume' | 'review' | 'progress'

interface Capability {
  id: CapabilityId
  label: string
  detail: string
}

const CAPABILITIES: readonly Capability[] = [
  {
    id: 'resume',
    label: 'Resume your plan',
    detail: 'Reopen a project and land back on the artifact you were working on.',
  },
  {
    id: 'review',
    label: 'Review your specifications',
    detail: 'Read the PRD, acceptance criteria, and task list side by side.',
  },
  {
    id: 'progress',
    label: 'Track implementation progress',
    detail: 'Follow task status as your coding agent works through the plan.',
  },
] as const

const PROJECT_NAV = [
  'Campus Equipment',
  'Meal planner',
  'Tattoo studio booking',
] as const

function WorkspacePreview({ capability }: { capability: CapabilityId }) {
  return (
    <div className="overflow-hidden rounded-[10px] border border-border bg-surface">
      <div className="flex items-center justify-between gap-3 border-b border-border-subtle px-3.5 py-2.5">
        <span className="text-[12px] font-medium text-foreground">Campus Equipment</span>
        <span className="font-mono text-[11px] text-foreground-muted">Saved</span>
      </div>

      <div className="grid grid-cols-1 divide-y divide-border-subtle sm:grid-cols-[152px_minmax(0,1fr)] sm:divide-x sm:divide-y-0">
        <div className="bg-sidebar p-3">
          <p className="text-[10px] font-medium uppercase tracking-[0.06em] text-foreground-muted">
            Projects
          </p>
          <ul className="mt-2 space-y-0.5">
            {PROJECT_NAV.map((project, index) => (
              <li
                key={project}
                className={cn(
                  'truncate rounded-[5px] px-2 py-1 text-[11px]',
                  index === 0
                    ? 'bg-surface font-medium text-foreground'
                    : 'text-foreground-secondary',
                )}
              >
                {project}
              </li>
            ))}
          </ul>
        </div>

        <div className="min-h-[184px] p-3.5">
          {capability === 'resume' ? (
            <div>
              <p className="text-[12px] font-medium text-foreground">Continue where you left off</p>
              <div className="mt-2.5 space-y-1.5">
                {[
                  ['PRD', '2. Product scope', true],
                  ['Acceptance criteria', '17 criteria', false],
                  ['Tasks', '10 tasks', false],
                ].map(([label, detail, active]) => (
                  <div
                    key={String(label)}
                    className={cn(
                      'flex items-center justify-between rounded-[6px] border px-2.5 py-1.5 text-[11px]',
                      active
                        ? 'border-[var(--accent)] bg-accent-subtle/40 text-foreground'
                        : 'border-border text-foreground-secondary',
                    )}
                  >
                    <span>{label}</span>
                    <span className="text-foreground-muted">{detail}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {capability === 'review' ? (
            <div>
              <p className="text-[12px] font-medium text-foreground">2. Product scope</p>
              <p className="mt-1.5 text-[11px] leading-[1.55] text-foreground-secondary">
                Campus equipment can be reserved per student, with lab gear returned by the due
                date.
              </p>
              <div className="mt-2.5 space-y-1">
                {['AC-01 · Reserve equipment', 'T-02 · Reservation flow'].map((line) => (
                  <p
                    key={line}
                    className="rounded-[5px] bg-surface-subtle px-2 py-1 font-mono text-[10px] text-foreground-secondary"
                  >
                    {line}
                  </p>
                ))}
              </div>
            </div>
          ) : null}

          {capability === 'progress' ? (
            <div>
              <div className="flex items-center justify-between text-[11px]">
                <p className="font-medium text-foreground">Implementation</p>
                <p className="font-mono text-foreground-muted">3 / 10 done</p>
              </div>
              <div
                className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-secondary"
                aria-hidden="true"
              >
                <div className="h-full w-[30%] rounded-full bg-accent" />
              </div>
              <div className="mt-2.5 space-y-1">
                {[
                  ['T-01', 'Equipment schema', 'done'],
                  ['T-02', 'Reservation flow', 'doing'],
                  ['T-03', 'Return reminders', 'to do'],
                ].map(([id, label, state]) => (
                  <div
                    key={id}
                    className="flex items-center justify-between rounded-[5px] border border-border px-2 py-1 text-[11px]"
                  >
                    <span className="flex items-center gap-1.5 text-foreground">
                      <span className="font-mono text-[10px] text-foreground-muted">{id}</span>
                      {label}
                    </span>
                    <span className="text-foreground-muted">{state}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}

/**
 * Workspace capabilities: one coherent workspace composition with accessible
 * capability switching, replacing the previous six generic cards.
 */
export function WorkspaceSection() {
  const [activeId, setActiveId] = useState<CapabilityId>('resume')
  const baseId = useId()

  return (
    <section
      aria-labelledby="workspace-section-heading"
      className="border-t border-border-subtle bg-surface-subtle py-16 md:py-20 lg:py-24"
    >
      <PublicContainer>
        <div className="max-w-[620px]">
          <h2
            id="workspace-section-heading"
            className="text-[28px] font-normal leading-[1.2] tracking-[-0.02em] text-foreground md:text-[34px] lg:text-[38px]"
          >
            Keep your plan organized as your project evolves
          </h2>
          <p className="mt-3 text-[16px] leading-[1.6] text-foreground-secondary md:text-[17px]">
            Manage project details, review your specifications, and keep track of implementation
            progress in one workspace.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-8 lg:mt-12 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-12">
          <WorkspacePreview capability={activeId} />

          <div>
            <div role="tablist" aria-label="Workspace capabilities" className="space-y-1">
              {CAPABILITIES.map((capability) => {
                const isActive = capability.id === activeId
                return (
                  <button
                    key={capability.id}
                    type="button"
                    role="tab"
                    id={`${baseId}-tab-${capability.id}`}
                    aria-selected={isActive}
                    aria-controls={`${baseId}-panel`}
                    tabIndex={isActive ? 0 : -1}
                    onClick={() => setActiveId(capability.id)}
                    className={cn(
                      'w-full cursor-pointer border-l-2 py-2.5 pl-3.5 text-left transition-colors duration-150 motion-reduce:transition-none',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]',
                      isActive
                        ? 'border-[var(--accent)] text-foreground'
                        : 'border-transparent text-foreground-secondary hover:border-border-strong hover:text-foreground',
                    )}
                  >
                    <span className="block text-[15px] leading-[1.4]">{capability.label}</span>
                    {isActive ? (
                      <span className="mt-1 block text-[13px] leading-[1.5] text-foreground-secondary">
                        {capability.detail}
                      </span>
                    ) : null}
                  </button>
                )
              })}
            </div>

            <div
              role="tabpanel"
              id={`${baseId}-panel`}
              aria-labelledby={`${baseId}-tab-${activeId}`}
              className="sr-only"
            >
              {CAPABILITIES.find((capability) => capability.id === activeId)?.detail}
            </div>
          </div>
        </div>
      </PublicContainer>
    </section>
  )
}
