import type { AdminAccountStatus, AdminSubscriptionSource } from '../domain/admin-schema'
import {
  ADMIN_ACCOUNT_STATUS_LABELS,
  ADMIN_SUBSCRIPTION_SOURCE_LABELS,
} from '../domain/admin-labels'

const STATUS_CLASS: Record<AdminAccountStatus, string> = {
  active: 'text-foreground',
  suspended: 'text-foreground-secondary',
  banned: 'text-danger-text',
}

/** Status text carries the meaning; color is a secondary cue. */
export function AdminAccountStatusText({ status }: { status: AdminAccountStatus }) {
  return <span className={STATUS_CLASS[status]}>{ADMIN_ACCOUNT_STATUS_LABELS[status]}</span>
}

export function AdminSubscriptionSourceText({ source }: { source: AdminSubscriptionSource }) {
  return <span className="text-foreground">{ADMIN_SUBSCRIPTION_SOURCE_LABELS[source]}</span>
}
