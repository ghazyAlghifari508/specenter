import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { ArrowUpRight, ChevronRight, ChevronsUpDown, LogOut, SunMoon, User } from 'lucide-react'
import { AccountAvatar } from '@/components/shared/account-avatar'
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
import { adminQueryKeys } from '@/features/admin/hooks/use-admin-overview'
import { cn } from '@/lib/cn'
import { useSessionStore, useSignOut } from '@/stores/session'

interface AdminAccountDropdownProps {
  compact?: boolean
  onNavigate?: () => void
}

/**
 * F21 Admin Account Dropdown (admin:47443). Shows the actual configured mock
 * identity, never a hardcoded administrator name. Account settings reuses the
 * existing F18 destination; logout ends the F09 mock session and drops
 * administrative read models.
 */
export function AdminAccountDropdown({ compact = false, onNavigate }: AdminAccountDropdownProps) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const user = useSessionStore((state) => state.user)
  const signOut = useSignOut()

  if (!user) {
    return null
  }

  function handleLogout() {
    onNavigate?.()
    queryClient.removeQueries({ queryKey: adminQueryKeys.all })
    void signOut().then(() => navigate({ to: '/login', replace: true }))
  }

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger
        aria-label={`Admin account menu for ${user.displayName}`}
        className={cn(
          'flex items-center rounded-[8px] text-left transition-colors hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-accent',
          compact ? 'size-9 justify-center' : 'h-11 w-full justify-between gap-2 px-1.5',
        )}
      >
        {compact ? (
          <AccountAvatar
            name={user.displayName}
            avatar={user.avatar ?? null}
            size={26}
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
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-[13px] leading-[17px] font-medium text-foreground">
                  {user.displayName}
                </span>
                <span className="truncate text-[11px] leading-[15px] text-foreground-muted">
                  Administrator
                </span>
              </span>
            </span>
            <ChevronsUpDown
              className="size-3.5 shrink-0 text-foreground-muted"
              aria-hidden="true"
            />
          </>
        )}
      </DropdownMenuTrigger>

      <DropdownMenuContent
        side={compact ? 'right' : 'top'}
        align={compact ? 'end' : 'start'}
        sideOffset={8}
        className="w-[210px]"
      >
        <div className="flex items-center gap-2 px-2 py-1.5">
          <AccountAvatar
            name={user.displayName}
            avatar={user.avatar ?? null}
            size={28}
            shape="rounded"
            bordered={false}
            decorative
          />
          <div className="min-w-0">
            <p className="truncate text-[13px] leading-[17px] font-medium text-foreground">
              {user.displayName}
            </p>
            <p className="truncate text-[11px] leading-[15px] text-foreground-muted">
              Administrator
            </p>
          </div>
        </div>

        <DropdownMenuSeparator />

        <DropdownMenuItem
          onClick={() => {
            onNavigate?.()
            void navigate({ to: '/settings/account' })
          }}
        >
          <User className="size-[15px] text-foreground-secondary" aria-hidden="true" />
          <span>Account settings</span>
        </DropdownMenuItem>

        <DropdownMenuItem
          onClick={() => {
            onNavigate?.()
            void navigate({ to: '/app' })
          }}
        >
          <ArrowUpRight className="size-[15px] text-foreground-secondary" aria-hidden="true" />
          <span>Open Specenter</span>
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

        <DropdownMenuSeparator />

        <DropdownMenuItem onClick={handleLogout}>
          <LogOut className="size-[15px] text-foreground-secondary" aria-hidden="true" />
          <span>Log out</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
