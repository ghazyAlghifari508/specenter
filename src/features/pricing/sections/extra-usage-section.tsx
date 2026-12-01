import { ArrowDown, Check } from 'lucide-react'
import { PublicContainer } from '@/components/layout/public/public-container'
import { EXTRA_USAGE_ILLUSTRATION } from '@/features/pricing/pricing-content'

/**
 * Extra AI Usage informational split section (`bg-surface`) matching FigCraft `41977`–`42038`.
 * Strictly displays the informational split layout and illustrative usage example without package purchase cards or live account billing.
 */
export function ExtraUsageSection() {
  return (
    <section
      aria-labelledby="extra-usage-heading"
      className="border-t border-border-subtle bg-surface-subtle py-14 md:py-16 lg:py-20"
    >
      <PublicContainer>
        <div className="grid grid-cols-1 items-center gap-8 md:grid-cols-2 lg:grid-cols-[1fr_1.1fr] lg:gap-14">
          {/* Left-side informational copy */}
          <div className="max-w-[540px]">
            <p className="text-[12px] font-medium uppercase tracking-[0.06em] text-[#087EA4] dark:text-[#38BDF8]">
              {EXTRA_USAGE_ILLUSTRATION.eyebrow}
            </p>
            <h2
              id="extra-usage-heading"
              className="mt-2.5 text-[28px] font-normal leading-[1.2] tracking-[-0.02em] text-foreground md:text-[32px] lg:text-[34px]"
            >
              {EXTRA_USAGE_ILLUSTRATION.headline}
            </h2>
            <p className="mt-3 text-[15px] leading-[1.6] text-foreground-secondary md:text-[16px]">
              {EXTRA_USAGE_ILLUSTRATION.description}
            </p>

            <ul className="mt-5 space-y-2.5 text-[14px] leading-[1.5] text-foreground">
              {EXTRA_USAGE_ILLUSTRATION.bullets.map((bullet) => (
                <li key={bullet} className="flex items-start gap-2.5">
                  <Check
                    className="mt-0.5 size-4 shrink-0 text-[#087EA4] dark:text-[#38BDF8]"
                    aria-hidden="true"
                  />
                  <span>{bullet}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Right-side miniature usage illustration (example values only, not connected to user state) */}
          <div
            aria-label="Illustrative example of monthly allowance and extra AI usage order"
            className="rounded-[12px] border border-[#E4E4E0] bg-[#F7F7F5] p-5 dark:border-[#30302E] dark:bg-[#161616]"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-[15px] font-medium text-foreground">
                {EXTRA_USAGE_ILLUSTRATION.panelTitle}
              </p>
              <span className="rounded-[4px] bg-[#E0F7FE] px-2.5 py-1 text-[12px] font-medium leading-none text-[#087EA4] dark:bg-[#0E2E3C] dark:text-[#38BDF8]">
                {EXTRA_USAGE_ILLUSTRATION.eligibilityPill}
              </span>
            </div>

            <div className="mt-4 space-y-2.5">
              {/* Illustrative exhausted monthly allowance bar */}
              <div className="rounded-[8px] border border-[#E4E4E0] bg-surface p-3.5 dark:border-[#343432] dark:bg-[#202020]">
                <div className="flex items-center justify-between gap-2 text-[13px]">
                  <span className="font-medium text-foreground">
                    {EXTRA_USAGE_ILLUSTRATION.monthlyExample.title}
                  </span>
                  <span className="font-mono text-[12px] tabular-nums text-foreground-secondary">
                    {EXTRA_USAGE_ILLUSTRATION.monthlyExample.value}
                  </span>
                </div>
                <div
                  aria-hidden="true"
                  className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E4E4E0] dark:bg-[#343432]"
                >
                  <div className="h-full w-full rounded-full bg-[#8E8E8A] dark:bg-[#73736E]" />
                </div>
                <p className="mt-2 text-[12px] text-foreground-secondary">
                  {EXTRA_USAGE_ILLUSTRATION.monthlyExample.caption}
                </p>
              </div>

              <p className="flex items-center gap-1.5 px-1 text-[12px] font-medium text-[#087EA4] dark:text-[#38BDF8]">
                <ArrowDown className="size-3.5 shrink-0" aria-hidden="true" />
                <span>{EXTRA_USAGE_ILLUSTRATION.flowCue}</span>
              </p>

              {/* Illustrative available extra usage bar */}
              <div className="rounded-[8px] border border-[#00B8ED] bg-[#F0FBFF] p-3.5 dark:bg-[#0C222C]">
                <div className="flex items-center justify-between gap-2 text-[13px]">
                  <span className="font-medium text-foreground">
                    {EXTRA_USAGE_ILLUSTRATION.extraExample.title}
                  </span>
                  <span className="font-mono text-[12px] font-medium tabular-nums text-[#087EA4] dark:text-[#38BDF8]">
                    {EXTRA_USAGE_ILLUSTRATION.extraExample.value}
                  </span>
                </div>
                <div
                  aria-hidden="true"
                  className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E4E4E0] dark:bg-[#343432]"
                >
                  <div className="h-full w-[68%] rounded-full bg-accent" />
                </div>
                <p className="mt-2 text-[12px] text-foreground-secondary dark:text-[#A1A19D]">
                  {EXTRA_USAGE_ILLUSTRATION.extraExample.caption}
                </p>
              </div>
            </div>

            <p className="mt-3 text-[12px] text-foreground-muted">
              {EXTRA_USAGE_ILLUSTRATION.panelFooter}
            </p>
          </div>
        </div>
      </PublicContainer>
    </section>
  )
}
