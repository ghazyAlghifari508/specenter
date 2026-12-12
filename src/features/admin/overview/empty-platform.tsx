import { EmptyState } from '@/components/ui/empty-state'

/**
 * Empty Platform (admin:47731). Shown only when the synthetic dataset has no
 * platform activity at all, never merely because a period has no new users.
 */
export function EmptyPlatform() {
  return (
    <EmptyState
      className="py-10"
      title="Empty Platform"
      description="No platform activity yet. Metrics and transactions will appear once users register and subscribe."
    />
  )
}
