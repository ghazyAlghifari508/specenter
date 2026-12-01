/// <reference types="vite/client" />
import type { QueryClient } from '@tanstack/react-query'
import {
  HeadContent,
  Link,
  Outlet,
  Scripts,
  createRootRouteWithContext,
  useRouterState,
} from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { getPreHydrationThemeScript, ThemeProvider } from '@/lib/theme'
import { useMockSessionHydration } from '@/stores/mock-session'
import { PublicLayout } from '@/components/layout/public/public-layout'
import { ToastProvider } from '@/components/ui/toast'
import { PublicNotFound } from '@/features/errors/public-not-found'
import appCss from '../styles/app.css?url'

export const Route = createRootRouteWithContext<{
  queryClient: QueryClient
}>()({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'Specenter' },
    ],
    links: [
      { rel: 'stylesheet', href: appCss },
      { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
      { rel: 'alternate icon', href: '/favicon.ico' },
    ],
    scripts: [
      {
        children: getPreHydrationThemeScript(),
      },
    ],
  }),
  component: RootComponent,
  notFoundComponent: RootNotFoundComponent,
})

function RootNotFoundComponent() {
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background px-5 text-center text-foreground">
        <div className="flex w-[440px] max-w-full flex-col items-center">
          <h1 className="text-[20px] leading-[28px] font-medium">Page not found</h1>
          <p className="mt-2 text-[14px] leading-[21px] text-foreground-secondary">
            This administrative page doesn&apos;t exist.
          </p>
          <Link
            to="/admin"
            className="mt-4 inline-flex text-[12px] leading-[16px] font-medium text-accent-text transition-colors hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            Back to Overview
          </Link>
        </div>
      </div>
    )
  }
  return (
    <PublicLayout>
      <PublicNotFound />
    </PublicLayout>
  )
}

function RootComponent() {
  useMockSessionHydration()

  return (
    <RootDocument>
      <ThemeProvider>
        <ToastProvider>
          <Outlet />
        </ToastProvider>
      </ThemeProvider>
    </RootDocument>
  )
}

function RootDocument({ children }: Readonly<{ children: ReactNode }>) {
  return (
    // suppressHydrationWarning applies solely to the root element whose `.dark` class
    // and `colorScheme` are initialized by the pre-hydration <head> theme script.
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body className="min-h-screen bg-background text-foreground antialiased">
        {children}
        <Scripts />
      </body>
    </html>
  )
}
