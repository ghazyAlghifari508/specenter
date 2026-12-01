import { Link } from '@tanstack/react-router'
import { ArrowUpRight, Download, ListChecks, PenLine, Sparkles, Wand2 } from 'lucide-react'
import { PublicContainer } from '@/components/layout/public/public-container'
import { AI_USAGE_OPERATIONS } from '@/features/pricing/pricing-content'
import { cn } from '@/lib/cn'

function renderOperationIcon(id: string, consumesAiUsage: boolean) {
  const iconClass = cn(
    'size-3.5',
    consumesAiUsage ? 'text-accent-text dark:text-[#67D8F7]' : 'text-foreground-secondary',
  )
  switch (id) {
    case 'feature-spec-gen':
      return <Sparkles className={iconClass} aria-hidden="true" />
    case 'task-gen':
      return <ListChecks className={iconClass} aria-hidden="true" />
    case 'ai-revisions':
      return <Wand2 className={iconClass} aria-hidden="true" />
    case 'manual-editing':
      return <PenLine className={iconClass} aria-hidden="true" />
    default:
      return <Download className={iconClass} aria-hidden="true" />
  }
}

/**
 * AI Usage Explanation band (`bg-surface`) distinguishing AI-consuming operations from zero-usage manual actions.
 */
export function UsageSection() {
  return (
    <section
      aria-labelledby="ai-usage-heading"
      className="border-t border-border-subtle bg-surface-subtle py-14 md:py-16 lg:py-20"
    >
      <PublicContainer>
        <div className="overflow-hidden rounded-[12px] border border-border bg-surface lg:grid lg:grid-cols-[390px_1fr]">
          {/* Left explanatory panel */}
          <div className="flex flex-col justify-between border-b border-border bg-background p-6 sm:p-8 lg:border-r lg:border-b-0">
            <div>
              <p className="text-[12px] font-medium uppercase tracking-[0.06em] text-accent-text dark:text-[#67D8F7]">
                Usage
              </p>
              <h2
                id="ai-usage-heading"
                className="mt-2.5 text-[28px] font-normal leading-[1.2] tracking-[-0.02em] text-foreground md:text-[32px]"
              >
                AI usage
              </h2>
              <p className="mt-3 text-[15px] leading-[1.6] text-foreground-secondary">
                Your plan includes a monthly AI usage allowance for generating planning artifacts
                and running revisions. Manual editing, document exports, and manual task management
                do not consume AI usage.
              </p>
            </div>

            <div className="mt-6 pt-2">
              <Link
                to="/help"
                className="inline-flex items-center gap-1.5 text-[13px] font-medium text-foreground transition-colors hover:text-accent-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                <span>AI usage guide</span>
                <ArrowUpRight className="size-3.5 text-foreground-secondary" aria-hidden="true" />
              </Link>
            </div>
          </div>

          {/* Right compact rows (no individual cards, clean horizontal dividers) */}
          <ul className="divide-y divide-border">
            {AI_USAGE_OPERATIONS.map((operation) => (
              <li
                key={operation.id}
                className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-5"
              >
                <div className="flex items-start gap-3">
                  <span
                    className={cn(
                      'mt-0.5 inline-flex size-[26px] shrink-0 items-center justify-center rounded-[6px]',
                      operation.consumesAiUsage
                        ? 'bg-accent-subtle dark:bg-[#0D2C36]'
                        : 'border border-border bg-surface-subtle dark:bg-[#202020]',
                    )}
                  >
                    {renderOperationIcon(operation.id, operation.consumesAiUsage)}
                  </span>
                  <div className="min-w-0">
                    <p className="text-[15px] font-normal leading-[1.4] text-foreground">
                      {operation.title}
                    </p>
                    <p className="mt-0.5 text-[13px] leading-[1.45] text-foreground-secondary">
                      {operation.description}
                    </p>
                  </div>
                </div>

                <span
                  className={cn(
                    'w-fit shrink-0 rounded-[4px] px-2.5 py-1 text-[12px] leading-[16px]',
                    operation.consumesAiUsage
                      ? 'bg-surface-secondary text-foreground-secondary dark:bg-[#262626]'
                      : 'border border-border bg-surface text-foreground-secondary dark:bg-[#1C1C1C]',
                  )}
                >
                  {operation.usageLabel}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </PublicContainer>
    </section>
  )
}
