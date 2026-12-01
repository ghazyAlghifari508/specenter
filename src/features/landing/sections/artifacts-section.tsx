import { PublicContainer } from '@/components/layout/public/public-container'
import { LANDING_ANCHOR_IDS } from '@/components/layout/public/public-navigation'
import { useInView } from '@/features/landing/lib/use-in-view'
import { usePrefersReducedMotion } from '@/features/landing/lib/use-prefers-reduced-motion'
import { cn } from '@/lib/cn'

function FeatureCanvasPreview() {
  return (
    <div className="rounded-[10px] border border-border-subtle bg-[var(--canvas-background)] p-4">
      <div className="flex items-center gap-2.5 rounded-[7px] border border-border bg-surface px-3 py-2">
        <span className="size-1.5 rounded-full bg-accent" aria-hidden="true" />
        <span className="text-[12px] font-medium text-foreground">Expense tracker</span>
      </div>

      <svg viewBox="0 0 200 22" className="my-1 h-5 w-full" fill="none" aria-hidden="true">
        <path d="M100 0V10M34 10H166M34 10V20M100 10V20M166 10V20" stroke="var(--canvas-edge)" />
      </svg>

      <div className="grid grid-cols-3 gap-2">
        {['Expenses', 'Budgets', 'Reports'].map((module, index) => (
          <div
            key={module}
            className={cn(
              'rounded-[7px] border bg-surface px-2 py-1.5 text-center text-[11px]',
              index === 0
                ? 'border-[var(--accent)] font-medium text-foreground'
                : 'border-border text-foreground-secondary',
            )}
          >
            {module}
          </div>
        ))}
      </div>

      <div className="mt-2 grid grid-cols-3 gap-2">
        {['Recurring', 'Categories', 'Export'].map((feature) => (
          <div
            key={feature}
            className="rounded-[6px] border border-dashed border-border-strong px-2 py-1 text-center text-[10px] text-foreground-muted"
          >
            {feature}
          </div>
        ))}
      </div>
    </div>
  )
}

function PrdPreview() {
  return (
    <div className="rounded-[10px] border border-border-subtle bg-surface p-4">
      <div className="flex items-baseline justify-between">
        <span className="font-mono text-[11px] text-foreground-muted">prd.md</span>
        <span className="font-mono text-[10px] text-foreground-muted">v4</span>
      </div>
      <p className="mt-2.5 text-[13px] font-medium text-foreground">2. Product scope</p>
      <div className="mt-2 space-y-1.5">
        <p className="rounded-[5px] bg-surface-subtle px-2 py-1.5 text-[11px] leading-[1.5] text-foreground-secondary">
          Track expenses with categories, budgets, and monthly reports.
        </p>
        <p className="rounded-[5px] border-l-2 border-[var(--accent)] bg-accent-subtle/50 px-2 py-1.5 text-[11px] leading-[1.5] text-foreground">
          Recurring expenses are recorded automatically at the start of each period.
        </p>
      </div>
      <div className="mt-2.5 space-y-1">
        {['3. User flows', '4. Data model'].map((line) => (
          <p key={line} className="text-[11px] text-foreground-muted">
            {line}
          </p>
        ))}
      </div>
    </div>
  )
}

function AcceptancePreview() {
  return (
    <div className="rounded-[10px] border border-border-subtle bg-surface p-4">
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-foreground-muted">Linked to — Recurring expenses</span>
        <span className="font-mono text-foreground-secondary">2</span>
      </div>
      <div className="mt-2.5 space-y-2">
        <div className="rounded-[7px] border border-border px-2.5 py-2">
          <p className="font-mono text-[10px] text-foreground-muted">AC-01</p>
          <p className="mt-1 text-[11px] leading-[1.45] text-foreground-secondary">
            Given a monthly cadence, when the period starts, then one expense is recorded.
          </p>
        </div>
        <div className="rounded-[7px] border border-border px-2.5 py-2">
          <p className="font-mono text-[10px] text-foreground-muted">AC-02</p>
          <p className="mt-1 text-[11px] leading-[1.45] text-foreground-secondary">
            Given an edited cadence, then future occurrences follow the new schedule.
          </p>
        </div>
      </div>
    </div>
  )
}

function TaskCanvasPreview() {
  return (
    <div className="rounded-[10px] border border-border-subtle bg-[var(--canvas-background)] p-4">
      <div className="space-y-2">
        {[
          { id: 'T-01', label: 'Expense schema', state: 'done' },
          { id: 'T-02', label: 'Recurring scheduler', state: 'active' },
          { id: 'T-03', label: 'Budget rollups', state: 'blocked' },
        ].map((task) => (
          <div
            key={task.id}
            className={cn(
              'flex items-center justify-between gap-2 rounded-[7px] border bg-surface px-2.5 py-1.5',
              task.state === 'active'
                ? 'border-[var(--accent)]'
                : 'border-border',
            )}
          >
            <span className="flex items-center gap-2 text-[11px] text-foreground">
              <span className="font-mono text-[10px] text-foreground-muted">{task.id}</span>
              {task.label}
            </span>
            <span className="font-mono text-[10px] text-foreground-muted">
              {task.state === 'done' ? 'done' : task.state === 'active' ? 'doing' : 'blocked'}
            </span>
          </div>
        ))}
      </div>
      <p className="mt-2 text-[10px] text-foreground-muted">
        T-03 depends on T-02
      </p>
    </div>
  )
}

const ARTIFACTS = [
  {
    id: 'feature-canvas',
    anchor: LANDING_ANCHOR_IDS.featureCanvas,
    eyebrow: '01',
    title: 'Feature Canvas',
    copy: 'Organize what your app needs into modules, features, and subfeatures.',
    preview: FeatureCanvasPreview,
  },
  {
    id: 'prd',
    anchor: LANDING_ANCHOR_IDS.productRequirements,
    eyebrow: '02',
    title: 'Product requirements',
    copy: 'Define the requirements and expected behavior in a structured specification.',
    preview: PrdPreview,
  },
  {
    id: 'acceptance',
    anchor: LANDING_ANCHOR_IDS.acceptanceCriteria,
    eyebrow: '03',
    title: 'Acceptance criteria',
    copy: 'Describe the conditions each feature must satisfy.',
    preview: AcceptancePreview,
  },
  {
    id: 'tasks',
    anchor: LANDING_ANCHOR_IDS.taskCanvas,
    eyebrow: '04',
    title: 'Task Canvas',
    copy: 'Break the plan into implementation tasks and dependencies.',
    preview: TaskCanvasPreview,
  },
] as const

/**
 * Four planning artifacts as one connected composition: a single idea at the
 * top, then four editorial panels carrying real product previews.
 */
export function ArtifactsSection() {
  const prefersReducedMotion = usePrefersReducedMotion()
  const { ref: gridRef, inView } = useInView<HTMLDivElement>({
    threshold: 0.1,
    triggerOnce: true,
    fallbackInView: true,
  })

  const revealed = inView || prefersReducedMotion

  return (
    <section
      aria-labelledby="artifacts-section-heading"
      className="border-t border-border-subtle bg-surface-subtle py-16 md:py-20 lg:py-24"
    >
      <PublicContainer>
        <div className="max-w-[620px]">
          <h2
            id="artifacts-section-heading"
            className="text-[28px] font-normal leading-[1.2] tracking-[-0.02em] text-foreground md:text-[34px] lg:text-[38px]"
          >
            Four planning artifacts, generated from one idea
          </h2>
          <p className="mt-3 text-[16px] leading-[1.6] text-foreground-secondary md:text-[17px]">
            Each one is editable, versioned, and written to be read by a coding agent.
          </p>
        </div>

        <div ref={gridRef} className="mt-10 lg:mt-12">
          {/* Origin */}
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1.5 text-[12px] font-medium text-foreground">
              <span className="size-1.5 rounded-full bg-accent" aria-hidden="true" />
              One project idea
            </span>
            <span
              aria-hidden="true"
              className={cn(
                'h-px flex-1 transition-colors duration-700 motion-reduce:transition-none',
                revealed ? 'bg-accent/40' : 'bg-border',
              )}
            />
          </div>

          <div className="mt-6 grid grid-cols-1 gap-x-8 gap-y-10 md:grid-cols-2 lg:mt-8 lg:gap-x-12 lg:gap-y-12">
            {ARTIFACTS.map((artifact, index) => {
              const Preview = artifact.preview
              return (
                <article
                  key={artifact.id}
                  id={artifact.anchor}
                  style={{
                    transitionDelay: prefersReducedMotion ? '0ms' : `${index * 90}ms`,
                  }}
                  className={cn(
                    'scroll-mt-24 border-t border-border pt-5 transition-[opacity,transform] duration-500 ease-out motion-reduce:transition-none',
                    index % 2 === 1 ? 'lg:mt-10' : '',
                    revealed ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0',
                  )}
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <h3 className="text-[19px] font-normal leading-[1.3] tracking-[-0.015em] text-foreground">
                      {artifact.title}
                    </h3>
                    <span className="font-mono text-[11px] text-foreground-muted">
                      {artifact.eyebrow}
                    </span>
                  </div>
                  <p className="mt-1.5 max-w-[380px] text-[14px] leading-[1.55] text-foreground-secondary">
                    {artifact.copy}
                  </p>
                  <div className="mt-4">
                    <Preview />
                  </div>
                </article>
              )
            })}
          </div>
        </div>
      </PublicContainer>
    </section>
  )
}
