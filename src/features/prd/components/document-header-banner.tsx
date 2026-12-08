import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

export interface DocumentHeaderBannerProps {
  projectName: string
  subtitle: string
  /** Artwork rendered in the banner's right-hand slot. */
  artwork: ReactNode
  testId?: string
  className?: string
}

/**
 * Shared document workspace banner. PRD and Acceptance Criteria use the same
 * container, spacing, typography and artwork slot; only the artifact subtitle
 * and the supplied artwork differ.
 *
 * It reads existing project metadata only; canonical document content is never
 * modified.
 */
export function DocumentHeaderBanner({
  projectName,
  subtitle,
  artwork,
  testId,
  className,
}: DocumentHeaderBannerProps) {
  return (
    <header
      data-testid={testId}
      className={cn(
        'relative flex min-h-[140px] items-center overflow-hidden rounded-[13px] border border-border bg-surface-subtle py-6 pl-6 pr-6 @min-[560px]:pr-[200px] @min-[720px]:pl-7 @min-[720px]:pr-[220px] @min-[900px]:pr-[240px]',
        className,
      )}
    >
      <div className="relative z-[1] min-w-0">
        <h1 className="text-[24px] leading-[32px] font-[550] tracking-[-0.02em] break-words text-foreground">
          {projectName}
        </h1>
        <p className="mt-1.5 text-[14px] leading-[22px] text-foreground-secondary">{subtitle}</p>
      </div>

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 hidden w-[200px] @min-[560px]:block @min-[720px]:w-[220px] @min-[900px]:w-[240px]"
      >
        {artwork}
      </div>
    </header>
  )
}
