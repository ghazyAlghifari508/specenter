import { ArrowRight } from 'lucide-react'
import { DesignReleasePreview } from '@/features/changelog/components/design-release-preview'
import type { ReleaseArtworkKind } from '@/features/changelog/release-content'

/**
 * Replaceable Changelog product artwork illustrations (`18285` Light / `35814` Dark).
 * Strictly static visual previews; interactive controls inside CL-PH-03 are non-interactive representations.
 */
export function ChangelogReleaseArtwork({ kind }: { kind: ReleaseArtworkKind }) {
  if (kind === 'design') {
    return <DesignReleasePreview />
  }

  if (kind === 'feature-canvas') {
    return (
      <figure
        aria-label="Preview: Feature Canvas module hierarchy for Fintrack"
        className="my-5 overflow-hidden rounded-[12px] border border-border bg-surface"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-subtle px-4 py-2.5 dark:bg-[#202020]">
          <span className="text-[12px] font-medium text-foreground-secondary">
            Feature Canvas — Fintrack
          </span>
          <span className="text-[12px] text-foreground-muted">Hierarchical modules</span>
        </div>

        <div className="flex flex-col items-center bg-surface p-5 sm:p-6">
          <div className="rounded-[8px] border border-border bg-surface-subtle px-4 py-2 text-[14px] font-medium text-foreground dark:bg-[#202020]">
            Fintrack
          </div>

          <div className="h-4 w-px bg-border-strong" aria-hidden="true" />

          <div className="grid w-full grid-cols-1 gap-3 lg:grid-cols-3">
            {/* Accounts */}
            <div className="space-y-2 rounded-[8px] border border-border bg-surface-subtle p-3.5 dark:bg-[#202020]">
              <p className="text-[13px] font-medium text-foreground">Accounts</p>
              <div className="rounded-[6px] border border-border bg-surface px-3 py-1.5 text-[12px] text-foreground-secondary">
                Sign in
              </div>
              <div className="rounded-[6px] border border-border bg-surface px-3 py-1.5 text-[12px] text-foreground-secondary">
                Register
              </div>
            </div>

            {/* Expenses */}
            <div className="space-y-2 rounded-[8px] border border-[var(--accent)] bg-[#DFF5FD] p-3.5 dark:bg-[#0D2C36]">
              <p className="text-[13px] font-medium text-[#062B36] dark:text-[#67D8F7]">Expenses</p>
              <div className="rounded-[6px] border border-border bg-surface px-3 py-1.5 text-[12px] text-foreground-secondary">
                Add expense
              </div>
              <div className="rounded-[6px] border border-border bg-surface px-3 py-1.5 text-[12px] text-foreground-secondary">
                History
              </div>
            </div>

            {/* Budgets */}
            <div className="space-y-2 rounded-[8px] border border-border bg-surface-subtle p-3.5 dark:bg-[#202020]">
              <p className="text-[13px] font-medium text-foreground">Budgets</p>
              <div className="rounded-[6px] border border-border bg-surface px-3 py-1.5 text-[12px] text-foreground-secondary">
                Monthly budget
              </div>
              <div className="rounded-[6px] border border-border bg-surface px-3 py-1.5 text-[12px] text-foreground-secondary">
                Budget usage
              </div>
            </div>
          </div>
        </div>
        <figcaption className="sr-only">
          CL-PH-01 Feature Canvas illustration showing Fintrack Accounts, Expenses, and Budgets
          modules.
        </figcaption>
      </figure>
    )
  }

  if (kind === 'task-canvas') {
    return (
      <figure
        aria-label="Preview: Task Canvas execution graph with sequential and parallel tasks"
        className="my-5 overflow-hidden rounded-[12px] border border-border bg-surface"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-subtle px-4 py-2.5 dark:bg-[#202020]">
          <span className="text-[12px] font-medium text-foreground-secondary">
            Task Canvas — Execution graph
          </span>
          <span className="text-[12px] text-foreground-muted">4 tasks — dependencies</span>
        </div>

        <div className="flex flex-col items-stretch justify-center gap-3 bg-surface p-5 sm:flex-row sm:items-center sm:gap-4 sm:p-6">
          <div className="rounded-[8px] border border-border bg-surface-subtle px-3.5 py-2.5 dark:bg-[#202020]">
            <p className="font-mono text-[11px] text-foreground-muted">T-01</p>
            <p className="mt-0.5 text-[13px] font-medium text-foreground">Foundation</p>
          </div>

          <ArrowRight
            className="size-4 shrink-0 rotate-90 self-center text-foreground-muted sm:rotate-0"
            aria-hidden="true"
          />

          <div className="flex flex-col gap-2">
            <div className="rounded-[8px] border border-border bg-surface-subtle px-3.5 py-2.5 dark:bg-[#202020]">
              <p className="font-mono text-[11px] text-foreground-muted">T-02</p>
              <p className="mt-0.5 text-[13px] font-medium text-foreground">Authentication</p>
            </div>
            <div className="rounded-[8px] border border-border bg-surface-subtle px-3.5 py-2.5 dark:bg-[#202020]">
              <p className="font-mono text-[11px] text-foreground-muted">T-03</p>
              <p className="mt-0.5 text-[13px] font-medium text-foreground">Data schema</p>
            </div>
          </div>

          <ArrowRight
            className="size-4 shrink-0 rotate-90 self-center text-foreground-muted sm:rotate-0"
            aria-hidden="true"
          />

          <div className="rounded-[8px] border border-[var(--accent)] bg-[#DFF5FD] px-3.5 py-2.5 dark:bg-[#0D2C36]">
            <p className="font-mono text-[11px] text-[#088BB2] dark:text-[#67D8F7]">T-04</p>
            <p className="mt-0.5 text-[13px] font-medium text-[#062B36] dark:text-[#67D8F7]">
              Expense tracking
            </p>
          </div>
        </div>
        <figcaption className="sr-only">
          CL-PH-02 Task Canvas dependency graph showing T-01 Foundation followed by parallel tasks
          T-02 and T-03, leading into T-04 Expense tracking.
        </figcaption>
      </figure>
    )
  }

  return (
    <figure
      aria-label="Preview: AI-assisted document diff review"
      className="my-5 overflow-hidden rounded-[12px] border border-border bg-surface"
    >
      <div className="border-b border-border bg-surface-subtle px-4 py-2.5 dark:bg-[#202020]">
        <span className="text-[12px] font-medium text-foreground-secondary">
          Product requirements / Review changes
        </span>
      </div>

      <div className="space-y-2.5 bg-surface p-4 sm:p-5">
        <div className="rounded-[6px] bg-[var(--diff-remove-bg)] px-3.5 py-2.5 font-mono text-[13px] text-[var(--diff-remove-text)]">
          − Record individual expenses.
        </div>
        <div className="rounded-[6px] bg-[var(--diff-add-bg)] px-3.5 py-2.5 font-mono text-[13px] text-[var(--diff-add-text)]">
          + Record individual and recurring expenses.
        </div>

        {/* Non-interactive representation per F07 section 10 */}
        <div aria-hidden="true" className="flex items-center justify-end gap-2 pt-1.5">
          <span className="rounded-[6px] border border-border bg-surface px-3 py-1.5 text-[12px] font-medium text-foreground">
            Discard
          </span>
          <span className="rounded-[6px] bg-accent px-3 py-1.5 text-[12px] font-medium text-accent-foreground">
            Apply
          </span>
        </div>
      </div>
      <figcaption className="sr-only">
        CL-PH-03 Document diff illustration comparing removed and added scope lines with visual
        Discard and Apply labels.
      </figcaption>
    </figure>
  )
}
