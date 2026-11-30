import { Link } from '@tanstack/react-router'

/**
 * Smallest explicit route boundary for destinations assigned to F22-F24.
 * It establishes navigation and access contracts only; it is not a finished
 * management page and must be replaced by the assigned phase.
 */
export function AdminRouteBoundary({
  title,
  phase,
  description,
  filter,
}: {
  title: string
  phase: 'F22' | 'F23' | 'F24'
  description: string
  filter?: string
}) {
  return (
    <div className="flex w-full flex-col gap-5">
      <h1 className="text-[22px] leading-[30px] font-medium text-foreground">{title}</h1>

      <div className="max-w-[640px] rounded-[12px] border border-border bg-surface px-5 py-6">
        <p className="text-[14px] leading-[21px] font-medium text-foreground">
          {phase} owns this administrative section.
        </p>
        <p className="mt-1.5 text-[13px] leading-[19px] text-foreground-secondary">{description}</p>
        {filter ? (
          <p className="mt-3 inline-flex rounded-[4px] bg-surface-subtle px-2 py-1 text-[12px] leading-[16px] text-foreground-secondary">
            Validated filter: {filter}
          </p>
        ) : null}
        <Link
          to="/admin"
          className="mt-4 inline-flex text-[12px] leading-[16px] font-medium text-accent-text transition-colors hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          Back to Overview
        </Link>
      </div>
    </div>
  )
}
