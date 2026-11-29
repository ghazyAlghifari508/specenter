import { ArrowUp, FileText } from 'lucide-react'
import type { ArticleIllustrationKey } from '@/features/help/content/article-bodies'

/**
 * Replaceable FigCraft product illustrations for "Create your first project" (`17183` / `34975`):
 * - PH-01: New Project Composer (`16402` / `34185`)
 * - PH-02: Fintrack Feature Canvas (`16422` / `34205`)
 * - PH-03: Planning Artifacts Preview (`16464` / `34247`)
 */
export function HelpArticleIllustration({ kind }: { kind: ArticleIllustrationKey }) {
  if (kind === 'ph-01') {
    return (
      <figure
        aria-label="Example: New Project Composer displaying a personal finance app prompt"
        className="my-5 overflow-hidden rounded-[8px] border border-border bg-surface"
      >
        <div className="border-b border-border bg-surface-subtle px-4 py-2.5 dark:bg-[#202020]">
          <p className="text-[12px] font-medium text-foreground-secondary">
            Specenter / New project
          </p>
        </div>
        <div className="bg-background px-5 py-7 sm:px-8 sm:py-9">
          <div className="mx-auto max-w-[520px] text-center">
            <p className="text-[20px] font-normal tracking-[-0.02em] text-foreground sm:text-[22px]">
              What are you building?
            </p>
            <div className="mt-4 rounded-[10px] border border-border bg-surface p-4 text-left">
              <p className="text-[14px] leading-[1.55] text-foreground">
                A personal finance app that helps users track daily expenses and manage monthly
                budgets.
              </p>
              <div className="mt-4 flex justify-end">
                <span className="inline-flex items-center gap-1.5 rounded-[6px] bg-accent px-3.5 py-2 text-[13px] font-medium text-accent-foreground">
                  <span>Start planning</span>
                  <ArrowUp className="size-3.5" aria-hidden="true" />
                </span>
              </div>
            </div>
          </div>
        </div>
        <figcaption className="sr-only">
          PH-01 New Project Composer preview showing the Fintrack prompt example.
        </figcaption>
      </figure>
    )
  }

  if (kind === 'ph-02') {
    return (
      <figure
        aria-label="Example: Fintrack Feature Canvas module hierarchy"
        className="my-5 overflow-hidden rounded-[8px] border border-border bg-surface"
      >
        <div className="flex items-center justify-between border-b border-border bg-surface-subtle px-4 py-2.5 dark:bg-[#202020]">
          <span className="text-[12px] font-medium text-foreground-secondary">
            Fintrack — Feature Canvas
          </span>
          <span className="font-mono text-[11px] text-foreground-muted">3 modules</span>
        </div>

        <div className="flex flex-col items-start gap-4 bg-surface p-5 md:flex-row md:items-center">
          {/* Root */}
          <div className="shrink-0 rounded-[8px] border border-accent bg-[#DFF5FD] px-4 py-2.5 dark:bg-[#0D2C36]">
            <p className="text-[13px] font-medium text-[#062B36] dark:text-[#67D8F7]">Fintrack</p>
            <p className="text-[11px] text-[#088BB2] dark:text-[#67D8F7]">Personal finance</p>
          </div>

          {/* Horizontal connector cue on tablet/desktop */}
          <svg
            aria-hidden="true"
            viewBox="0 0 28 110"
            className="hidden h-[110px] w-7 shrink-0 stroke-border-strong md:block"
            fill="none"
          >
            <path d="M0 55 H14 M14 14 V96 M14 14 H28 M14 55 H28 M14 96 H28" strokeWidth="1.25" />
          </svg>

          {/* 3 Modules + subfeatures */}
          <div className="w-full flex-1 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-border bg-surface-subtle px-3.5 py-2.5 dark:bg-[#202020]">
              <span className="text-[13px] font-medium text-foreground">Accounts</span>
              <div className="flex flex-wrap gap-1.5">
                <span className="rounded-[4px] border border-border bg-surface px-2 py-0.5 text-[12px] text-foreground-secondary">
                  Sign in
                </span>
                <span className="rounded-[4px] border border-border bg-surface px-2 py-0.5 text-[12px] text-foreground-secondary">
                  Register
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-border bg-surface-subtle px-3.5 py-2.5 dark:bg-[#202020]">
              <span className="text-[13px] font-medium text-foreground">Expenses</span>
              <div className="flex flex-wrap gap-1.5">
                <span className="rounded-[4px] border border-border bg-surface px-2 py-0.5 text-[12px] text-foreground-secondary">
                  Add expense
                </span>
                <span className="rounded-[4px] border border-border bg-surface px-2 py-0.5 text-[12px] text-foreground-secondary">
                  Transaction history
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-border bg-surface-subtle px-3.5 py-2.5 dark:bg-[#202020]">
              <span className="text-[13px] font-medium text-foreground">Budgets</span>
              <div className="flex flex-wrap gap-1.5">
                <span className="rounded-[4px] border border-border bg-surface px-2 py-0.5 text-[12px] text-foreground-secondary">
                  Set monthly budget
                </span>
                <span className="rounded-[4px] border border-border bg-surface px-2 py-0.5 text-[12px] text-foreground-secondary">
                  View budget usage
                </span>
              </div>
            </div>
          </div>
        </div>
        <figcaption className="sr-only">
          PH-02 Fintrack Feature Canvas hierarchy showing Accounts, Expenses, and Budgets modules.
        </figcaption>
      </figure>
    )
  }

  return (
    <figure
      aria-label="Example: Exported Markdown planning artifacts"
      className="my-5 rounded-[8px] border border-border bg-surface p-4 sm:p-5"
    >
      <p className="text-[12px] text-foreground-muted">Exported planning artifacts (Markdown)</p>
      <div className="mt-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-border-subtle bg-surface-subtle px-3.5 py-2.5 dark:bg-[#202020]">
          <div className="flex items-center gap-2.5">
            <FileText className="size-4 text-foreground-secondary" aria-hidden="true" />
            <span className="font-mono text-[13px] font-medium text-foreground">prd.md</span>
          </div>
          <span className="text-[12px] text-foreground-secondary">
            Product Requirements Document for Fintrack
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-border-subtle bg-surface-subtle px-3.5 py-2.5 dark:bg-[#202020]">
          <div className="flex items-center gap-2.5">
            <FileText className="size-4 text-foreground-secondary" aria-hidden="true" />
            <span className="font-mono text-[13px] font-medium text-foreground">
              acceptance-criteria.md
            </span>
          </div>
          <span className="text-[12px] text-foreground-secondary">
            Given / When / Then scenarios per feature
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-border-subtle bg-surface-subtle px-3.5 py-2.5 dark:bg-[#202020]">
          <div className="flex items-center gap-2.5">
            <FileText className="size-4 text-foreground-secondary" aria-hidden="true" />
            <span className="font-mono text-[13px] font-medium text-foreground">tasks/</span>
          </div>
          <span className="text-[12px] text-foreground-secondary">
            Ordered implementation tasks with dependencies
          </span>
        </div>
      </div>
      <figcaption className="sr-only">
        PH-03 Preview of exported prd.md, acceptance-criteria.md, and tasks/ artifacts.
      </figcaption>
    </figure>
  )
}
