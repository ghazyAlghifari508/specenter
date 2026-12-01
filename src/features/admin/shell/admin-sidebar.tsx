import { Link, useRouterState } from '@tanstack/react-router'
import { PanelLeftClose } from 'lucide-react'
import { BrandMark } from '@/components/shared/brand-mark'
import { SpecenterLogo } from '@/components/brand'
import { Separator } from '@/components/ui/separator'
import { cn } from '@/lib/cn'
import { AdminAccountDropdown } from './admin-account-dropdown'
import { ADMIN_NAV_GROUPS, isAdminNavItemActive } from './admin-navigation'

interface AdminSidebarNavProps {
  collapsed: boolean
  onNavigate?: () => void
}

export function AdminSidebarNav({ collapsed, onNavigate }: AdminSidebarNavProps) {
  const pathname = useRouterState({ select: (state) => state.location.pathname })

  return (
    <nav
      aria-label="Administrative navigation"
      className={cn('flex flex-col', collapsed ? 'gap-1 px-2' : 'gap-4 px-3')}
    >
      {ADMIN_NAV_GROUPS.map((group, groupIndex) => (
        <div key={group.label ?? 'primary'} className="flex flex-col gap-1">
          {collapsed ? (
            groupIndex > 0 ? (
              <Separator className="my-1" />
            ) : null
          ) : group.label ? (
            <p className="px-2 text-[11px] leading-[16px] font-medium text-foreground-muted">
              {group.label}
            </p>
          ) : null}

          {group.items.map((item) => {
            const active = isAdminNavItemActive(pathname, item)
            const Icon = item.icon

            return (
              <Link
                key={item.to}
                to={item.to}
                activeOptions={{ exact: item.exact ?? false }}
                onClick={onNavigate}
                aria-current={active ? 'page' : undefined}
                aria-label={collapsed ? item.label : undefined}
                className={cn(
                  'group relative flex h-8 items-center rounded-[6px] text-[13px] leading-[18px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent',
                  collapsed ? 'justify-center px-0' : 'gap-2.5 px-2',
                  active
                    ? 'bg-accent font-medium text-accent-foreground'
                    : 'text-foreground-secondary hover:bg-surface-hover hover:text-foreground',
                )}
              >
                <Icon className="size-[15px] shrink-0" aria-hidden="true" />
                {collapsed ? (
                  <span
                    role="tooltip"
                    className="pointer-events-none absolute top-1/2 left-full z-50 ml-2 -translate-y-1/2 rounded-[6px] bg-foreground px-2.5 py-1 text-[12px] leading-[16px] whitespace-nowrap text-foreground-inverse opacity-0 shadow-sm transition-opacity duration-100 group-hover:opacity-100 group-focus-visible:opacity-100"
                  >
                    {item.label}
                  </span>
                ) : (
                  <span className="truncate">{item.label}</span>
                )}
              </Link>
            )
          })}
        </div>
      ))}
    </nav>
  )
}

function AdminSidebarHeader({
  collapsed,
  onToggleCollapsed,
}: {
  collapsed: boolean
  onToggleCollapsed: () => void
}) {
  if (collapsed) {
    return (
      <div className="flex h-[52px] shrink-0 items-center justify-center px-2">
        <button
          type="button"
          onClick={onToggleCollapsed}
          aria-label="Expand navigation"
          title="Expand navigation"
          className="inline-flex size-9 items-center justify-center rounded-[6px] transition-colors hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-accent"
        >
          <BrandMark size={22} />
        </button>
      </div>
    )
  }

  return (
    <div className="flex h-[52px] shrink-0 items-center justify-between gap-2 px-4">
      <Link
        to="/admin"
        activeOptions={{ exact: true }}
        className="inline-flex items-center gap-2.5 rounded-sm text-[14px] leading-[20px] font-medium text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <SpecenterLogo kind="lockup" size={84} />
      </Link>
      <button
        type="button"
        onClick={onToggleCollapsed}
        aria-label="Collapse navigation"
        title="Collapse navigation"
        className="inline-flex size-7 items-center justify-center rounded-[6px] text-foreground-secondary transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
      >
        <PanelLeftClose className="size-4" aria-hidden="true" />
      </button>
    </div>
  )
}

export function AdminSidebar({
  collapsed,
  onToggleCollapsed,
}: {
  collapsed: boolean
  onToggleCollapsed: () => void
}) {
  return (
    <aside
      aria-label="Admin sidebar"
      className={cn(
        'sticky top-0 hidden h-dvh shrink-0 flex-col justify-between border-r border-border bg-background text-foreground lg:flex',
        'motion-safe:transition-[width] motion-safe:duration-150',
        collapsed ? 'w-16' : 'w-60',
      )}
    >
      <div className="flex min-h-0 flex-col gap-3">
        <AdminSidebarHeader collapsed={collapsed} onToggleCollapsed={onToggleCollapsed} />
        <div className={collapsed ? 'overflow-visible' : 'overflow-y-auto'}>
          <AdminSidebarNav collapsed={collapsed} />
        </div>
      </div>

      <div className={cn('border-t border-border', collapsed ? 'p-2' : 'p-3')}>
        <AdminAccountDropdown compact={collapsed} />
      </div>
    </aside>
  )
}
