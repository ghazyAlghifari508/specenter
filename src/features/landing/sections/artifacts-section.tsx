import { Pause, Play } from 'lucide-react'
import { useMemo, useState } from 'react'
import { PublicContainer } from '@/components/layout/public/public-container'
import { LANDING_ANCHOR_IDS } from '@/components/layout/public/public-navigation'
import { FeatureCanvasIllustration } from '@/features/landing/artifacts/feature-canvas-illustration'
import { ArtifactPlaybackProvider } from '@/features/landing/artifacts/sequence'
import { useDocumentVisible } from '@/features/landing/lib/use-document-visible'
import { useInView } from '@/features/landing/lib/use-in-view'
import { usePrefersReducedMotion } from '@/features/landing/lib/use-prefers-reduced-motion'
import { cn } from '@/lib/cn'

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
        <p className="rounded-[5px] bg-surface-subtle px-2 py-1.5 text-[11px] leading-[1.5] text-foreground">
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
              task.state === 'active' ? 'border-[var(--accent)]' : 'border-border',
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
      <p className="mt-2 text-[10px] text-foreground-muted">T-03 depends on T-02</p>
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
    preview: FeatureCanvasIllustration,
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
 * Four planning artifacts from one illustrative Expense Tracker project, each
 * showing an animated miniature of the product surface it describes.
 */
export function ArtifactsSection() {
  const prefersReducedMotion = usePrefersReducedMotion()
  const documentVisible = useDocumentVisible()
  const { ref: gridRef, inView } = useInView<HTMLDivElement>({ threshold: 0.05 })
  const [paused, setPaused] = useState(false)

  const playback = useMemo(
    () => ({ active: inView && documentVisible, paused, reducedMotion: prefersReducedMotion }),
    [documentVisible, inView, paused, prefersReducedMotion],
  )
  const ambientPaused = paused || prefersReducedMotion || !playback.active

  return (
    <section
      aria-labelledby="artifacts-section-heading"
      className={cn(
        'border-t border-border-subtle bg-surface-subtle py-16 md:py-20 lg:py-24',
        ambientPaused && 'artifacts-paused',
      )}
    >
      <PublicContainer>
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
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
          {prefersReducedMotion ? null : (
            <button
              type="button"
              onClick={() => setPaused((value) => !value)}
              className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-full border border-border bg-surface px-3 py-1.5 text-[12px] font-medium text-foreground-secondary transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent sm:self-auto"
            >
              {paused ? (
                <Play className="size-3" aria-hidden="true" />
              ) : (
                <Pause className="size-3" aria-hidden="true" />
              )}
              {paused ? 'Play animations' : 'Pause animations'}
            </button>
          )}
        </div>

        <div ref={gridRef} className="mt-10 lg:mt-12">
          <ArtifactPlaybackProvider value={playback}>
            <div className="grid grid-cols-1 gap-x-8 gap-y-10 md:grid-cols-2 lg:gap-x-12 lg:gap-y-12">
              {ARTIFACTS.map((artifact, index) => {
                const Preview = artifact.preview
                return (
                  <article
                    key={artifact.id}
                    id={artifact.anchor}
                    className={cn('reveal-on-view scroll-mt-24', index % 2 === 1 ? 'lg:mt-10' : '')}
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
          </ArtifactPlaybackProvider>
        </div>
      </PublicContainer>
    </section>
  )
}
