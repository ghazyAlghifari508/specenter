import { Link, useRouterState } from '@tanstack/react-router'
import { CreditCard, User, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/cn'

interface SettingsNavItem {
  to: '/settings/account' | '/settings/billing'
  label: string
  icon: LucideIcon
}

const SETTINGS_NAV_ITEMS: readonly SettingsNavItem[] = [
  { to: '/settings/account', label: 'Account', icon: User },
  { to: '/settings/billing', label: 'Plan & billing', icon: CreditCard },
]

type SettingsNavVariant = 'sidebar' | 'tab'

const VARIANT_CLASSES: Record<SettingsNavVariant, string> = {
  sidebar: 'flex h-9 w-full items-center gap-2.5 rounded-[6px] px-2.5 text-[13px]',
  tab: 'inline-flex h-[29px] items-center rounded-[6px] px-3 text-[13px]',
}

function SettingsNavLinks({ variant }: { variant: SettingsNavVariant }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname })

  return (
    <>
      {SETTINGS_NAV_ITEMS.map((item) => {
        const isActive = pathname === item.to || pathname.startsWith(`${item.to}/`)
        const Icon = item.icon
        return (
          <Link
            key={item.to}
            to={item.to}
            aria-current={isActive ? 'page' : undefined}
            className={cn(
              VARIANT_CLASSES[variant],
              'font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
              isActive
                ? 'bg-surface-selected text-foreground'
                : 'text-foreground-secondary hover:bg-surface-hover hover:text-foreground',
            )}
          >
            <Icon
              className={cn(
                'size-4 shrink-0',
                isActive ? 'text-accent-text' : 'text-foreground-secondary',
              )}
              aria-hidden="true"
            />
            <span className="truncate">{item.label}</span>
          </Link>
        )
      })}
    </>
  )
}

export function SettingsSidebar() {
  return (
    <aside
      aria-label="Settings sidebar"
      className="hidden w-[240px] shrink-0 flex-col gap-3 border-r border-border bg-background px-3.5 py-6 lg:flex"
    >
      <p className="px-2.5 text-[12px] font-semibold leading-4 text-foreground-muted">Settings</p>
      <nav aria-label="Settings" className="flex flex-col gap-1">
        <SettingsNavLinks variant="sidebar" />
      </nav>
    </aside>
  )
}

/**
 * Tablet horizontal navigation (51px) and the taller mobile navigation block.
 * Both derive their active state from the route, never a separate tab store.
 */
export function SettingsResponsiveNavigation() {
  return (
    <>
      <div className="sticky top-[52px] z-20 border-b border-border bg-surface px-4 py-[13px] md:hidden">
        <p className="text-[12px] font-semibold leading-4 text-foreground-muted">Settings</p>
        <nav aria-label="Settings" className="mt-2 flex items-center gap-2">
          <SettingsNavLinks variant="tab" />
        </nav>
      </div>

      <div className="sticky top-[52px] z-20 hidden h-[51px] shrink-0 items-center border-b border-border bg-surface px-6 md:flex lg:hidden">
        <nav aria-label="Settings" className="flex items-center gap-2">
          <SettingsNavLinks variant="tab" />
        </nav>
      </div>
    </>
  )
}
