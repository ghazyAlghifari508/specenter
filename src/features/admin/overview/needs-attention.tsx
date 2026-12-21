import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'
import type { AdminAttentionSummary } from '../domain/admin-schema'

type AttentionRow =
  | {
      id: 'pending-payments'
      label: string
      count: number | null
      to: '/admin/transactions'
      search: { status: 'pending' }
    }
  | {
      id: 'failed-generations'
      label: string
      count: number | null
      to: '/admin/ai-operations'
      search: { status: 'failed' }
    }
  | {
      id: 'cli-sync-failures'
      label: string
      count: number | null
      to: '/admin/system-health'
      search: { issue: 'cli-sync' }
    }
  | {
      id: 'subscriptions-ending'
      label: string
      count: number | null
      to: '/admin/subscriptions'
      search: { filter: 'ending' }
    }

function AttentionRowLink({ row, children }: { row: AttentionRow; children: ReactNode }) {
  const className =
    'flex h-10 items-center justify-between gap-3 rounded-[6px] px-1 text-[13px] leading-[18px] text-foreground transition-colors hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent'

  switch (row.id) {
    case 'pending-payments':
      return (
        <Link
          to="/admin/transactions"
          search={{ status: 'pending' }}
          aria-label={`${row.label}: ${row.count}`}
          className={className}
        >
          {children}
        </Link>
      )
    case 'failed-generations':
      return (
        <Link
          to="/admin/ai-operations"
          search={{ status: 'failed' }}
          aria-label={`${row.label}: ${row.count}`}
          className={className}
        >
          {children}
        </Link>
      )
    case 'cli-sync-failures':
      return (
        <Link
          to="/admin/system-health"
          search={{ issue: 'cli-sync' }}
          aria-label={`${row.label}: ${row.count}`}
          className={className}
        >
          {children}
        </Link>
      )
    case 'subscriptions-ending':
      return (
        <Link
          to="/admin/subscriptions"
          search={{ filter: 'ending' }}
          aria-label={`${row.label}: ${row.count}`}
          className={className}
        >
          {children}
        </Link>
      )
  }
}

/**
 * Approved issue inventory. Counts are current-state synthetic operational
 * records; destinations carry validated filter intents for F22-F24.
 */
export function NeedsAttention({ attention }: { attention: AdminAttentionSummary }) {
  const rows: AttentionRow[] = [
    {
      id: 'pending-payments',
      label: 'Pending payments',
      count: attention.pendingPayments,
      to: '/admin/transactions',
      search: { status: 'pending' },
    },
    {
      id: 'failed-generations',
      label: 'Failed generations',
      count: attention.failedGenerations,
      to: '/admin/ai-operations',
      search: { status: 'failed' },
    },
    {
      id: 'cli-sync-failures',
      label: 'CLI sync failures',
      count: attention.cliSyncFailures,
      to: '/admin/system-health',
      search: { issue: 'cli-sync' },
    },
    {
      id: 'subscriptions-ending',
      label: 'Subscriptions ending',
      count: attention.subscriptionsEnding,
      to: '/admin/subscriptions',
      search: { filter: 'ending' },
    },
  ]

  return (
    <section
      aria-labelledby="admin-attention-heading"
      className="flex min-h-[250px] flex-col gap-3 rounded-[12px] border border-border bg-surface p-5"
    >
      <h2
        id="admin-attention-heading"
        className="text-[15px] leading-[20px] font-medium text-foreground"
      >
        Needs attention
      </h2>

      <ul className="flex flex-col">
        {rows.map((row) => (
          <li key={row.id}>
            <AttentionRowLink row={row}>
              <span>{row.label}</span>
              <span className="flex items-center gap-1">
                <span>{row.count ?? 'Unavailable'}</span>
                <ChevronRight className="size-3.5 text-foreground-muted" aria-hidden="true" />
              </span>
            </AttentionRowLink>
          </li>
        ))}
      </ul>
    </section>
  )
}
