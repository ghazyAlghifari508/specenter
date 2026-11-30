import {
  Activity,
  CreditCard,
  LayoutDashboard,
  Package,
  ReceiptText,
  ScrollText,
  Sparkles,
  Users,
  type LucideIcon,
} from 'lucide-react'

/**
 * Approved F21 administrative navigation inventory. Do not add destinations
 * outside this list. Users/Subscriptions belong to F22, Transactions/Plans to
 * F23, and AI Operations/System Health/Audit Logs to F24.
 */
export type AdminNavTo =
  | '/admin'
  | '/admin/users'
  | '/admin/subscriptions'
  | '/admin/transactions'
  | '/admin/plans'
  | '/admin/ai-operations'
  | '/admin/system-health'
  | '/admin/audit-logs'

export interface AdminNavItem {
  label: string
  to: AdminNavTo
  icon: LucideIcon
  exact?: boolean
}

export interface AdminNavGroup {
  label: string | null
  items: readonly AdminNavItem[]
}

export const ADMIN_NAV_GROUPS: readonly AdminNavGroup[] = [
  {
    label: null,
    items: [{ label: 'Overview', to: '/admin', icon: LayoutDashboard, exact: true }],
  },
  {
    label: 'Management',
    items: [
      { label: 'Users', to: '/admin/users', icon: Users },
      { label: 'Subscriptions', to: '/admin/subscriptions', icon: CreditCard },
      { label: 'Transactions', to: '/admin/transactions', icon: ReceiptText },
      { label: 'Plans', to: '/admin/plans', icon: Package },
    ],
  },
  {
    label: 'Operations',
    items: [
      { label: 'AI Operations', to: '/admin/ai-operations', icon: Sparkles },
      { label: 'System Health', to: '/admin/system-health', icon: Activity },
      { label: 'Audit Logs', to: '/admin/audit-logs', icon: ScrollText },
    ],
  },
]

export function isAdminNavItemActive(pathname: string, item: AdminNavItem): boolean {
  if (item.exact) {
    return pathname === item.to
  }
  return pathname === item.to || pathname.startsWith(`${item.to}/`)
}

/** Topbar label derived from the actual route, never hardcoded per page. */
export function resolveAdminSectionTitle(pathname: string): string {
  for (const group of ADMIN_NAV_GROUPS) {
    for (const item of group.items) {
      if (isAdminNavItemActive(pathname, item)) {
        return item.label
      }
    }
  }
  return 'Overview'
}
