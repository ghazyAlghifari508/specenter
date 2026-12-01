// TUFFUI (https://tuffui.com) · MIT License · Copyright (c) 2026 TUFFUI contributors
// Free to use. If it helps you, you can support it: https://ko-fi.com/yurigokoryan
// Adapted for Specenter: compact read-only file change summary. Hunks,
// apply/discard controls and review state are omitted on purpose; this is a
// product illustration, not a functional diff review.
import type { SimulationFileChange } from '../agent-simulation'
import { cn } from '@/lib/cn'

const STATUS: Record<SimulationFileChange['status'], { letter: string; className: string }> = {
  added: { letter: 'A', className: 'bg-success-subtle text-success' },
  modified: { letter: 'M', className: 'bg-accent-soft text-accent' },
  deleted: { letter: 'D', className: 'bg-danger-soft text-danger-text' },
}

/** Latest changed files, adapted from TuffUI's FileChanges file rows. */
export function AgentFileChanges({ changes }: { changes: readonly SimulationFileChange[] }) {
  const visible = changes.slice(-4).reverse()
  if (visible.length === 0) {
    return null
  }

  return (
    <section aria-label="Changed files" className="mt-2">
      <p className="flex items-baseline justify-between text-[8.5px] font-medium tracking-[0.06em] text-foreground-muted uppercase">
        Changed files
        <span className="font-mono text-[8px] normal-case tracking-normal">{changes.length}</span>
      </p>
      <ul className="mt-1 space-y-[2px]">
        {visible.map((change) => {
          const status = STATUS[change.status]
          return (
            <li key={change.id} className="flex items-center gap-1.5">
              <span
                aria-label={change.status}
                className={cn(
                  'inline-flex size-3 shrink-0 items-center justify-center rounded-[3px] font-mono text-[8px] font-semibold',
                  status.className,
                )}
              >
                {status.letter}
              </span>
              <span
                dir="ltr"
                className="min-w-0 flex-1 truncate font-mono text-[9px] text-foreground-secondary"
              >
                {change.path}
              </span>
              <span dir="ltr" className="shrink-0 font-mono text-[8px] tabular-nums">
                <span className="text-success">+{change.additions}</span>{' '}
                <span className="text-danger-text">−{change.deletions}</span>
              </span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
