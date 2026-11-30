import { createFileRoute, redirect } from '@tanstack/react-router'

/**
 * Established F19 route boundary retained for existing links; the shared
 * Settings shell now owns the destination.
 */
export const Route = createFileRoute('/_user/billing')({
  beforeLoad: () => {
    throw redirect({ to: '/settings/billing', replace: true })
  },
})
