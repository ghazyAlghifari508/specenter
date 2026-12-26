import { Outlet, createFileRoute } from '@tanstack/react-router'
import { PublicLayout } from '@/components/layout/public/public-layout'
import { fetchSessionSnapshot } from '@/services/auth-functions'
import { sessionQueryKey } from '@/stores/session'

export const Route = createFileRoute('/_public')({
  /**
   * Resolves the session for every public page through the existing SSR
   * session architecture.
   *
   * The snapshot is seeded into the router query cache, so the server-rendered
   * chrome is already correct and the browser hydrates the same value instead
   * of flashing the unauthenticated actions. A failure resolves to
   * unauthenticated: the public chrome then shows the signed-out actions, which
   * grants nothing because every protected operation re-checks the session
   * server-side.
   */
  loader: async ({ context }) => {
    try {
      const snapshot = await context.queryClient.query({
        queryKey: sessionQueryKey,
        queryFn: () => fetchSessionSnapshot(),
        staleTime: 30_000,
        retry: false,
      })
      return { sessionSnapshot: snapshot ?? null }
    } catch {
      return { sessionSnapshot: null }
    }
  },
  component: PublicLayoutRoute,
})

function PublicLayoutRoute() {
  const { sessionSnapshot } = Route.useLoaderData()

  return (
    <PublicLayout sessionSnapshot={sessionSnapshot}>
      <Outlet />
    </PublicLayout>
  )
}
