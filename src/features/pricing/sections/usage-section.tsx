import { Link } from '@tanstack/react-router'
import { ArrowUpRight } from 'lucide-react'
import { PublicContainer } from '@/components/layout/public/public-container'

const USES_ALLOWANCE = [
  'Generate features',
  'Generate product requirements',
  'Generate acceptance criteria',
  'Generate implementation tasks',
  'Request AI revisions',
] as const

const NO_ALLOWANCE = [
  'Read existing plans',
  'Edit documents manually',
  'Manage tasks manually',
  'Export your artifacts',
] as const

/**
 * AI usage explanation: two clearly differentiated groups instead of per-row
 * badges, so the practical consequence of each action is obvious.
 */
export function UsageSection() {
  return (
    <section
      aria-labelledby="ai-usage-heading"
      className="border-t border-border-subtle bg-surface-subtle py-14 md:py-16 lg:py-20"
    >
      <PublicContainer>
        <div className="max-w-[640px]">
          <h2
            id="ai-usage-heading"
            className="text-[28px] font-normal leading-[1.2] tracking-[-0.02em] text-foreground md:text-[32px] lg:text-[34px]"
          >
            What counts toward your AI usage?
          </h2>
          <p className="mt-3 text-[15px] leading-[1.6] text-foreground-secondary md:text-[16px]">
            AI generation and revisions use your allowance. Reading, editing, and exporting your
            plan manually do not.
          </p>
        </div>

        <div className="mt-9 grid grid-cols-1 gap-8 border-t border-border pt-8 md:grid-cols-2 md:gap-14">
          <div>
            <h3 className="text-[13px] font-medium uppercase tracking-[0.06em] text-foreground">
              Uses your allowance
            </h3>
            <ul className="mt-4 space-y-2.5">
              {USES_ALLOWANCE.map((item) => (
                <li key={item} className="text-[15px] leading-[1.5] text-foreground">
                  {item}
                </li>
              ))}
            </ul>
            <p className="mt-5 text-[13px] leading-[1.55] text-foreground-secondary">
              Only AI-powered operations count. Your monthly allowance resets each month.
            </p>
          </div>

          <div>
            <h3 className="text-[13px] font-medium uppercase tracking-[0.06em] text-foreground-secondary">
              Doesn&apos;t use your allowance
            </h3>
            <ul className="mt-4 space-y-2.5">
              {NO_ALLOWANCE.map((item) => (
                <li key={item} className="text-[15px] leading-[1.5] text-foreground-secondary">
                  {item}
                </li>
              ))}
            </ul>
            <p className="mt-5 text-[13px] leading-[1.55] text-foreground-secondary">
              Running out of AI usage never locks the workspace. Existing projects stay readable
              and editable.
            </p>
          </div>
        </div>

        <div className="mt-8">
          <Link
            to="/help"
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-foreground transition-colors hover:text-accent-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            <span>How AI usage works</span>
            <ArrowUpRight className="size-3.5 text-foreground-secondary" aria-hidden="true" />
          </Link>
        </div>
      </PublicContainer>
    </section>
  )
}
