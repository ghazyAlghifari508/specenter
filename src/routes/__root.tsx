/// <reference types="vite/client" />
import type { QueryClient } from '@tanstack/react-query'
import { HeadContent, Outlet, Scripts, createRootRouteWithContext } from '@tanstack/react-router'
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
    links: [{ rel: 'stylesheet', href: appCss }],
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
