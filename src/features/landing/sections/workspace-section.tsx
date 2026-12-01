import { Check, Download, GitBranch, History, Link2, PenLine } from 'lucide-react'
import { PublicContainer } from '@/components/layout/public/public-container'

/**
 * Workspace Capabilities overview (`bg-surface`) featuring 6 miniature workspace modules.
 */
export function WorkspaceSection() {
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
            The rest of the workspace
          </h2>
          <p className="mt-3 text-[16px] leading-[1.6] text-foreground-secondary md:text-[17px]">
            Small things that make a plan survive contact with a real project.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-2 lg:mt-12 lg:grid-cols-3">
          {/* 1. Version history */}
          <article className="rounded-[12px] border border-border bg-background p-5">
            <div className="flex items-center gap-2 text-[15px] font-medium text-foreground">
              <History className="size-4 text-foreground-secondary" aria-hidden="true" />
              <h3>Version history</h3>
            </div>
            <div className="mt-4 space-y-2 rounded-[8px] border border-border bg-surface p-3 text-[12px]">
              <div className="flex items-center justify-between text-foreground">
                <span className="font-medium">v3 — scope update</span>
                <span className="font-mono text-[11px] text-foreground-muted">2m</span>
              </div>
              <div className="flex items-center justify-between text-foreground-secondary">
                <span>v2 — tasks reordered</span>
                <span className="font-mono text-[11px] text-foreground-muted">1h</span>
              </div>
              <div className="flex items-center justify-between text-foreground-muted">
                <span>v1 — first plan</span>
                <span className="font-mono text-[11px]">1d</span>
              </div>
            </div>
          </article>

          {/* 2. Manual editing */}
          <article className="rounded-[12px] border border-border bg-background p-5">
            <div className="flex items-center gap-2 text-[15px] font-medium text-foreground">
              <PenLine className="size-4 text-foreground-secondary" aria-hidden="true" />
              <h3>Manual editing</h3>
            </div>
            <div className="mt-4 space-y-2 rounded-[8px] border border-border bg-surface p-3 text-[12px]">
              <div className="flex items-center justify-between rounded-[6px] border border-[var(--accent)] bg-accent-subtle/40 px-2.5 py-1.5 text-foreground">
                <span className="font-medium">Habit log</span>
                <span className="font-mono text-[10px] text-accent-text">Editing</span>
              </div>
              <div className="rounded-[6px] border border-border-subtle px-2.5 py-1.5 text-foreground-secondary">
                Streak counter
              </div>
            </div>
          </article>

          {/* 3. Autosave and drafts */}
          <article className="rounded-[12px] border border-border bg-background p-5">
            <div className="flex items-center gap-2 text-[15px] font-medium text-foreground">
              <Check className="size-4 text-success" aria-hidden="true" />
              <h3>Autosave and drafts</h3>
            </div>
            <div className="mt-4 flex min-h-[82px] flex-col justify-between rounded-[8px] border border-border bg-surface p-3 text-[12px]">
              <div className="flex items-center justify-between">
                <span className="text-foreground">Product scope</span>
                <span className="size-2 rounded-full bg-success" aria-hidden="true" />
              </div>
              <p className="font-mono text-[11px] text-foreground-muted">Saved 4 seconds ago</p>
            </div>
          </article>

          {/* 4. Artifact export */}
          <article className="rounded-[12px] border border-border bg-background p-5">
            <div className="flex items-center gap-2 text-[15px] font-medium text-foreground">
              <Download className="size-4 text-foreground-secondary" aria-hidden="true" />
              <h3>Artifact export</h3>
            </div>
            <div className="mt-4 space-y-1.5 rounded-[8px] border border-border bg-surface p-3 font-mono text-[12px] text-foreground-secondary">
              <div className="flex items-center justify-between">
                <span>prd.md</span>
                <span className="text-[11px] text-accent-text">Ready</span>
              </div>
              <div className="flex items-center justify-between">
                <span>tasks/01-schema.md</span>
                <span className="text-[11px] text-accent-text">Ready</span>
              </div>
            </div>
          </article>

          {/* 5. Project library */}
          <article className="rounded-[12px] border border-border bg-background p-5">
            <div className="flex items-center gap-2 text-[15px] font-medium text-foreground">
              <GitBranch className="size-4 text-foreground-secondary" aria-hidden="true" />
              <h3>Project library</h3>
            </div>
            <div className="mt-4 space-y-2 rounded-[8px] border border-border bg-surface p-3 text-[12px]">
              <div className="flex items-center justify-between text-foreground">
                <span className="font-medium">Habit tracker</span>
                <span className="rounded bg-surface-subtle px-1.5 py-0.5 font-mono text-[11px] text-foreground-secondary">
                  v3
                </span>
              </div>
              <div className="flex items-center justify-between text-foreground-secondary">
                <span>Meal planner</span>
                <span className="rounded bg-surface-subtle px-1.5 py-0.5 font-mono text-[11px] text-foreground-muted">
                  v1
                </span>
              </div>
            </div>
          </article>

          {/* 6. Traceability */}
          <article className="rounded-[12px] border border-border bg-background p-5">
            <div className="flex items-center gap-2 text-[15px] font-medium text-foreground">
              <Link2 className="size-4 text-foreground-secondary" aria-hidden="true" />
              <h3>Traceability</h3>
            </div>
            <div className="mt-4 flex min-h-[82px] flex-col justify-between rounded-[8px] border border-border bg-surface p-3 text-[12px]">
              <span className="font-medium text-foreground">Habit log</span>
              <span className="inline-flex w-fit rounded-[6px] border border-border-subtle bg-surface-subtle px-2 py-1 font-mono text-[11px] text-accent-text">
                → AC-01, T-02
              </span>
            </div>
          </article>
        </div>
      </PublicContainer>
    </section>
  )
}
