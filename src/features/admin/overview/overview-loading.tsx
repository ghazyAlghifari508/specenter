import { Skeleton } from '@/components/ui/loading'

/**
 * Minimal source-aligned Overview loading treatment. The Admin Sidebar and
 * Topbar are owned by the shell and remain mounted; only page regions skeleton.
 */
export function OverviewLoading() {
  return (
    <div aria-busy="true" className="flex flex-col gap-5">
      <span role="status" className="sr-only">
        Loading platform metrics...
      </span>

      <div className="grid grid-cols-1 overflow-hidden rounded-[12px] border border-border bg-surface md:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <div
            key={index}
            className={`flex flex-col gap-2 px-5 py-[18px] ${
              index > 0 ? 'border-t border-border md:border-t-0 md:border-l' : ''
            }`}
          >
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-6 w-16" />
            <Skeleton className="h-2.5 w-20" />
          </div>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,664fr)_minmax(0,460fr)]">
        <div className="flex min-h-[226px] flex-col gap-4 rounded-[12px] border border-border bg-surface p-5">
          <Skeleton className="h-4 w-20" />
          <div className="flex flex-1 items-end gap-6 px-2">
            {[52, 70, 88, 100].map((height, index) => (
              <div key={index} className="flex flex-1 flex-col items-center gap-2">
                <Skeleton className="h-2.5 w-9" />
                <Skeleton className="w-full max-w-[44px]" style={{ height: `${height}px` }} />
                <Skeleton className="h-2.5 w-7" />
              </div>
            ))}
          </div>
        </div>

        <div className="flex min-h-[250px] flex-col gap-3 rounded-[12px] border border-border bg-surface p-5">
          <Skeleton className="h-4 w-28" />
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-9 w-full" />
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <Skeleton className="h-4 w-40" />
        <div className="rounded-[12px] border border-border bg-surface p-3">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="my-2 h-8 w-full" />
          ))}
        </div>
      </div>
    </div>
  )
}
