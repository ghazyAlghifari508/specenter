import { ArrowUp, FileText } from 'lucide-react'
import type { HelpGuide } from '@/features/help/content/help-center-content'

/**
 * Static, non-interactive previews of the real Specenter surfaces used in the
 * Help Center guides. They mirror the composer card, the PRD editor column, and
 * the Markdown export list, with readable example content instead of skeletons.
 */
function ComposerPreview() {
  return (
    <div aria-hidden="true" className="flex h-full w-full flex-col justify-center">
      <div className="rounded-[10px] border border-border bg-surface p-3 shadow-[var(--shadow-composer)]">
        <p className="text-[11.5px] leading-[1.6] text-foreground">
          An expense tracker for freelancers: log income and expenses, set a monthly budget, and see
          what is left to invoice.
        </p>
        <div className="mt-3 flex items-center justify-between gap-2">
          <span className="text-[10px] text-foreground-muted">New project</span>
          <span className="inline-flex size-6 items-center justify-center rounded-[5px] bg-accent text-accent-foreground">
            <ArrowUp className="size-3" strokeWidth={2.5} />
          </span>
        </div>
      </div>
    </div>
  )
}

function PrdPreview() {
  return (
    <div
      aria-hidden="true"
      className="flex h-full w-full flex-col overflow-hidden rounded-[6px] border border-border bg-surface px-3.5 py-3 text-left"
    >
      <p className="text-[11.5px] font-semibold tracking-[-0.01em] text-foreground">Fintrack</p>
      <p className="mt-0.5 text-[9.5px] text-foreground-secondary">Product Requirements Document</p>

      <div className="mt-2.5 border-t border-border-subtle pt-2.5">
        <p className="text-[10px] font-medium text-foreground">1. Product overview</p>
        <p className="mt-1 text-[9.5px] leading-[1.55] text-foreground-secondary">
          A private workspace for freelancers to record income and expenses, set monthly budgets,
          and review spending without connecting a bank account.
        </p>

        <p className="mt-2 text-[10px] font-medium text-foreground">2. Target users</p>
        <ul className="mt-1 space-y-0.5 text-[9.5px] leading-[1.5] text-foreground-secondary">
          <li>Freelancers with irregular monthly income</li>
          <li>Individuals tracking day-to-day expenses</li>
        </ul>
      </div>
    </div>
  )
}

const EXPORTED_FILES = ['prd.md', 'acceptance-criteria.md', 'tasks/'] as const
const CODING_AGENTS = ['Claude Code', 'Codex', 'Cursor'] as const

function ExportPreview() {
  return (
    <div aria-hidden="true" className="flex h-full w-full flex-col justify-center gap-1.5">
      {EXPORTED_FILES.map((file) => (
        <div
          key={file}
          className="flex items-center justify-between gap-3 rounded-[6px] border border-border-subtle bg-surface px-2.5 py-1.5"
        >
          <span className="flex min-w-0 items-center gap-1.5">
            <FileText className="size-3 shrink-0 text-foreground-secondary" />
            <span className="truncate font-mono text-[10px] font-medium text-foreground">
              {file}
            </span>
          </span>
          <span className="shrink-0 text-[9px] text-foreground-muted">Markdown</span>
        </div>
      ))}

      <div className="mt-1 flex flex-wrap gap-1">
        {CODING_AGENTS.map((agent) => (
          <span
            key={agent}
            className="rounded-[4px] border border-border-subtle px-1.5 py-0.5 text-[9px] leading-[1.3] text-foreground-secondary"
          >
            {agent}
          </span>
        ))}
      </div>
    </div>
  )
}

export function HelpGuidePreview({ kind }: { kind: HelpGuide['preview'] }) {
  switch (kind) {
    case 'composer':
      return <ComposerPreview />
    case 'prd':
      return <PrdPreview />
    case 'export':
      return <ExportPreview />
  }
}
