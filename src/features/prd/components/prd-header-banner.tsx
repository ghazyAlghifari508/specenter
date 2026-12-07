import { cn } from '@/lib/cn'
import { PrdPlanningIllustration } from './prd-planning-illustration'

export interface PrdHeaderBannerProps {
  projectName: string
  className?: string
}

/**
 * Workspace presentation for the PRD document header. It reads the existing
 * project metadata only; canonical document content is never modified.
 */
export function PrdHeaderBanner({ projectName, className }: PrdHeaderBannerProps) {
  return (
    <header
      data-testid="prd-header-banner"
      className={cn(
        '@container relative flex min-h-[132px] items-center justify-between gap-6 overflow-hidden rounded-[13px] border border-border bg-surface-subtle px-6 py-6 @min-[720px]:px-7',
        className,
      )}
    >
      <div className="min-w-0">
        <h1 className="text-[26px] leading-[34px] font-semibold tracking-[-0.02em] break-words text-foreground @min-[900px]:text-[28px] @min-[900px]:leading-9">
          {projectName}
        </h1>
        <p className="mt-1.5 text-[15px] leading-6 text-foreground-secondary @min-[900px]:text-[16px]">
          Product Requirements Document
        </p>
      </div>

      <div
        aria-hidden="true"
        className="pointer-events-none relative hidden aspect-[8/3] h-[76px] shrink-0 overflow-hidden @min-[520px]:block @min-[720px]:h-[84px] @min-[900px]:h-[92px]"
      >
        <PrdPlanningIllustration className="h-full w-full" />
      </div>
    </header>
  )
}
