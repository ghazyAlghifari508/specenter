// TUFFUI (https://tuffui.com) · MIT License · Copyright (c) 2026 TUFFUI contributors
// Free to use. If it helps you, you can support it: https://ko-fi.com/yurigokoryan
// Adapted for Specenter: compact read-only terminal output. Copy, stop and
// jump-to-latest controls are omitted; the output is illustrative only.
import { CheckCircle2, Terminal, XCircle } from 'lucide-react'
import type { SimulationVerification } from '../agent-simulation'
import { cn } from '@/lib/cn'

const STATUS = {
  success: { icon: CheckCircle2, label: 'Passed', tone: 'text-success' },
  failed: { icon: XCircle, label: 'Failed', tone: 'text-danger-text' },
} as const

/** Verification output, adapted from TuffUI's TerminalOutput panel. */
export function AgentTerminal({ verification }: { verification: SimulationVerification | null }) {
  if (!verification) {
    return null
  }
  const status = verification.ok ? STATUS.success : STATUS.failed
  const StatusIcon = status.icon

  return (
    <section
      aria-label="Verification output"
      className="mt-2 overflow-hidden rounded-[6px] border border-border-subtle bg-surface-subtle"
    >
      <div className="flex items-center gap-1.5 border-b border-border-subtle px-2 py-1">
        <Terminal className="size-2.5 shrink-0 text-foreground-muted" aria-hidden="true" />
        <span dir="ltr" className="min-w-0 flex-1 truncate font-mono text-[8.5px] text-foreground">
          <span className="text-foreground-muted select-none">$ </span>
          Example · expense form validation
        </span>
        <span className={cn('flex shrink-0 items-center gap-1 font-mono text-[8px]', status.tone)}>
          <StatusIcon className="size-2.5" aria-hidden="true" />
          {status.label}
        </span>
      </div>
      <div
        dir="ltr"
        role="log"
        aria-label="Verification output"
        className="px-2 py-1 font-mono text-[8.5px] leading-[13px]"
      >
        {verification.lines.map((line) => (
          <p
            key={line}
            className={cn(
              'truncate',
              !verification.ok && line.startsWith('Expected')
                ? 'text-foreground-secondary'
                : !verification.ok && line.startsWith('Actual')
                  ? 'text-danger-text'
                  : !verification.ok && line.endsWith('failed')
                    ? 'text-danger-text'
                    : 'text-foreground-muted',
            )}
          >
            {line}
          </p>
        ))}
      </div>
    </section>
  )
}
