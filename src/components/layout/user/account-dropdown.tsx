import { useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import {
  ChevronRight,
  ChevronsUpDown,
  CreditCard,
  HelpCircle,
  LogOut,
  SunMoon,
  User,
} from 'lucide-react'
import { AccountAvatar } from '@/components/shared/account-avatar'
import { useBillingQuery } from '@/features/billing/hooks/use-billing'
import { ThemeOptionList } from '@/components/shared/theme-toggle'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSubmenuRoot,
  DropdownMenuSubmenuTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useSessionStore, useSignOut } from '@/stores/session'

interface AccountDropdownProps {
  onNavigate?: () => void
  compact?: boolean
}

export function AccountDropdown({ onNavigate, compact = false }: AccountDropdownProps) {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const user = useSessionStore((state) => state.user)
  const signOut = useSignOut()
  const billingQuery = useBillingQuery(user?.id)

  if (!user) {
    return null
  }

  function handleNavigate(to: '/settings/account' | '/settings/billing' | '/help') {
    onNavigate?.()
    void navigate({ to })
  }

  function handleLogout() {
    onNavigate?.()
    void signOut().then(() => navigate({ to: '/login', replace: true }))
  }

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger
        aria-label={`Account menu for ${user.displayName}`}
        className={
          compact
            ? 'inline-flex size-8 items-center justify-center rounded-[8px] text-foreground transition-colors hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-accent'
            : 'flex h-11 w-full items-center justify-between gap-2 rounded-[8px] px-1.5 text-left transition-colors hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-accent'
        }
      >
        {compact ? (
          <AccountAvatar
            name={user.displayName}
            avatar={user.avatar ?? null}
            size={28}
            shape="rounded"
            bordered={false}
            decorative
          />
        ) : (
          <>
            <span className="flex min-w-0 items-center gap-2">
              <AccountAvatar
                name={user.displayName}
                avatar={user.avatar ?? null}
                size={26}
                shape="rounded"
                bordered={false}
                decorative
              />
              <span className="truncate text-[13px] font-medium text-foreground">
                {user.displayName}
              </span>
            </span>

            <span className="flex shrink-0 items-center gap-1.5">
              <span className="rounded-[4px] bg-surface-selected px-1.5 py-0.5 text-[10px] font-medium tracking-[0.04em] text-foreground-secondary dark:bg-[#262626]">
                {billingQuery.data ? billingQuery.data.subscription.planId.toUpperCase() : 'FREE'}
              </span>
              <ChevronsUpDown className="size-3.5 text-foreground-muted" aria-hidden="true" />
            </span>
          </>
        )}
      </DropdownMenuTrigger>

      <DropdownMenuContent
        side={compact ? 'right' : 'top'}
        align={compact ? 'end' : 'start'}
        sideOffset={8}
        className="w-[228px]"
      >
        <div className="px-2 py-1.5">
          <p className="truncate text-[13px] font-medium leading-[17px] text-foreground">
            {user.displayName}
          </p>
          <p className="truncate text-[12px] leading-[16px] text-foreground-muted">{user.email}</p>
        </div>

        <DropdownMenuSeparator />

        <DropdownMenuItem onClick={() => handleNavigate('/settings/account')}>
          <User className="size-[15px] text-foreground-secondary" aria-hidden="true" />
          <span>Account settings</span>
        </DropdownMenuItem>

        <DropdownMenuItem onClick={() => handleNavigate('/settings/billing')}>
          <CreditCard className="size-[15px] text-foreground-secondary" aria-hidden="true" />
          <span>Plan &amp; billing</span>
        </DropdownMenuItem>

        <DropdownMenuSubmenuRoot>
          <DropdownMenuSubmenuTrigger className="flex h-8 w-full cursor-default items-center justify-between gap-2 rounded-[6px] px-2 text-[13px] leading-[18px] text-foreground outline-none select-none data-highlighted:bg-surface-hover data-popup-open:bg-surface-hover">
            <span className="flex items-center gap-2">
              <SunMoon className="size-[15px] text-foreground-secondary" aria-hidden="true" />
              <span>Appearance</span>
            </span>
            <ChevronRight className="size-3.5 text-foreground-muted" aria-hidden="true" />
          </DropdownMenuSubmenuTrigger>
          <DropdownMenuContent side="right" align="start" sideOffset={6} className="w-[156px]">
            <ThemeOptionList onSelect={() => setOpen(false)} />
          </DropdownMenuContent>
        </DropdownMenuSubmenuRoot>

        <DropdownMenuItem onClick={() => handleNavigate('/help')}>
          <HelpCircle className="size-[15px] text-foreground-secondary" aria-hidden="true" />
          <span>Help center</span>
        </DropdownMenuItem>

        <DropdownMenuSeparator />

        <DropdownMenuItem onClick={handleLogout}>
          <LogOut className="size-[15px] text-foreground-secondary" aria-hidden="true" />
          <span>Log out</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
