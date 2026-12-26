import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { usePublicSession } from './public-session'

/** Authenticated destination for plan selection (billing settings). */
export const PUBLIC_PRICING_DESTINATION = '/settings/billing' as const

/**
 * Public plan call-to-action.
 *
 * An authenticated visitor manages plans in billing settings, where the plan
 * chooser is already mounted. An unauthenticated visitor keeps the existing
 * registration handoff, which carries the selected plan draft through
 * authentication.
 */
export function PublicPlanCta({
  className,
  onUnauthenticatedClick,
  children,
}: {
  className: string
  onUnauthenticatedClick?: () => void
  children: ReactNode
}) {
  const { authenticated } = usePublicSession()

  if (authenticated) {
    return (
      <Link to={PUBLIC_PRICING_DESTINATION} search={{ pricing: 'open' }} className={className}>
        {children}
      </Link>
    )
  }

  return (
    <Link to="/register" onClick={onUnauthenticatedClick} className={className}>
      {children}
    </Link>
  )
}
