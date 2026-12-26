import { Link } from '@tanstack/react-router'
import { getButtonClassName } from '@/components/ui/button'
import { TOP_LEVEL_AUTH_ACTIONS } from './public-navigation'
import { usePublicSession } from './public-session'

/** Authenticated workspace destination (project library). */
export const PUBLIC_WORKSPACE_DESTINATION = '/app' as const

export interface PublicSessionActionsProps {
  variant: 'desktop' | 'mobile'
}

/**
 * Session-aware public authentication actions.
 *
 * Unauthenticated: `Log in` + `Get started`. Authenticated: one `Workspace`
 * button pointing at the real workspace route, keeping the existing primary
 * button styling. The session is resolved by the `_public` route loader, so the
 * server-rendered markup already matches the real session and no wrong action
 * set flashes before hydration.
 */
export function PublicSessionActions({ variant }: PublicSessionActionsProps) {
  const { authenticated } = usePublicSession()

  if (authenticated) {
    return (
      <Link
        to={PUBLIC_WORKSPACE_DESTINATION}
        className={getButtonClassName({
          variant: 'primary',
          size: 'md',
          className:
            variant === 'desktop'
              ? 'md:h-[34px] md:px-[14px] md:text-[13px] lg:h-[39px] lg:px-[16px] lg:text-[14px]'
              : 'h-10 w-full',
        })}
      >
        Workspace
      </Link>
    )
  }

  if (variant === 'mobile') {
    return (
      <div className="flex flex-col gap-2.5">
        <Link
          to={TOP_LEVEL_AUTH_ACTIONS.login.to}
          className="inline-flex h-[42px] w-full items-center justify-center rounded-[6px] border border-border bg-surface text-[14px] font-medium leading-[20px] text-foreground transition-colors hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          {TOP_LEVEL_AUTH_ACTIONS.login.label}
        </Link>
        <Link
          to={TOP_LEVEL_AUTH_ACTIONS.getStarted.to}
          className="inline-flex h-10 w-full items-center justify-center rounded-[6px] bg-accent text-[14px] font-medium leading-[20px] text-accent-foreground transition-colors hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          {TOP_LEVEL_AUTH_ACTIONS.getStarted.label}
        </Link>
      </div>
    )
  }

  return (
    <>
      <Link
        to={TOP_LEVEL_AUTH_ACTIONS.login.to}
        className="rounded-[6px] px-1.5 py-1.5 text-[14px] font-normal leading-[21px] text-foreground-secondary transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        {TOP_LEVEL_AUTH_ACTIONS.login.label}
      </Link>
      <Link
        to={TOP_LEVEL_AUTH_ACTIONS.getStarted.to}
        className={getButtonClassName({
          variant: 'primary',
          size: 'md',
          className:
            'md:h-[34px] md:px-[14px] md:text-[13px] lg:h-[39px] lg:px-[16px] lg:text-[14px]',
        })}
      >
        {TOP_LEVEL_AUTH_ACTIONS.getStarted.label}
      </Link>
    </>
  )
}

/** Compact mobile top-bar action: one link, session-aware. */
export function MobileTopBarAction() {
  const { authenticated } = usePublicSession()

  if (authenticated) {
    return (
      <Link
        to={PUBLIC_WORKSPACE_DESTINATION}
        className="rounded-[6px] px-1.5 py-1.5 text-[14px] font-medium leading-[21px] text-foreground transition-colors hover:text-foreground-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        Workspace
      </Link>
    )
  }

  return (
    <Link
      to={TOP_LEVEL_AUTH_ACTIONS.login.to}
      className="rounded-[6px] px-1.5 py-1.5 text-[14px] font-normal leading-[21px] text-foreground-secondary transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      {TOP_LEVEL_AUTH_ACTIONS.login.label}
    </Link>
  )
}
