// @vitest-environment jsdom
import { QueryClient } from '@tanstack/react-query'
import {
  Outlet,
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  notFound,
} from '@tanstack/react-router'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PublicLayout } from '@/components/layout/public/public-layout'
import { PublicNotFound } from '@/features/errors/public-not-found'
import { findHelpArticleBySlug } from '@/features/help/content/article-catalog'
import { LegalDocumentLayout } from '@/features/legal/components/legal-document-layout'
import { LEGAL_DOCUMENTS } from '@/features/legal/content/legal-documents'
import { PRIVACY_DOCUMENT } from '@/features/legal/content/privacy'
import { REFUND_DOCUMENT } from '@/features/legal/content/refund'
import { TERMS_DOCUMENT } from '@/features/legal/content/terms'
import { THEME_STORAGE_KEY, ThemeProvider, useTheme } from '@/lib/theme'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

function createMatchMediaMock() {
  return vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }))
}

function ThemeToggleHarness({ children }: { children: React.ReactNode }) {
  const { resolvedTheme, setPreference } = useTheme()
  return (
    <div>
      <button
        type="button"
        data-testid="toggle-theme-btn"
        onClick={() => setPreference(resolvedTheme === 'dark' ? 'light' : 'dark')}
      >
        Theme: {resolvedTheme}
      </button>
      {children}
    </div>
  )
}

function createF08TestRouter(options?: { initialEntry?: string; withThemeHarness?: boolean }) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })

  const wrap = (node: React.ReactNode) =>
    options?.withThemeHarness ? <ThemeToggleHarness>{node}</ThemeToggleHarness> : node

  const rootRoute = createRootRoute({
    component: () => (
      <ThemeProvider defaultPreference="light">
        <Outlet />
      </ThemeProvider>
    ),
    notFoundComponent: () => wrap(<PublicNotFound />),
  })

  const publicLayoutRoute = createRoute({
    getParentRoute: () => rootRoute,
    id: '_public',
    component: () => (
      <PublicLayout>
        <Outlet />
      </PublicLayout>
    ),
  })

  const homeRoute = createRoute({
    getParentRoute: () => publicLayoutRoute,
    path: '/',
    component: () => wrap(<div data-testid="home-route">Home page</div>),
  })
  const pricingRoute = createRoute({
    getParentRoute: () => publicLayoutRoute,
    path: '/pricing',
    component: () => wrap(<div>Pricing page</div>),
  })
  const helpRoute = createRoute({
    getParentRoute: () => publicLayoutRoute,
    path: '/help',
    component: () => wrap(<div data-testid="help-route">Help center page</div>),
  })
  const helpArticleRoute = createRoute({
    getParentRoute: () => publicLayoutRoute,
    path: '/help/$slug',
    loader: ({ params }) => {
      const article = findHelpArticleBySlug(params.slug)
      if (!article) {
        throw notFound()
      }
      return { slug: article.slug }
    },
    component: () => wrap(<div data-testid="help-article-route">Help article page</div>),
  })
  const changelogRoute = createRoute({
    getParentRoute: () => publicLayoutRoute,
    path: '/changelog',
    component: () => wrap(<div>Changelog page</div>),
  })
  const contactRoute = createRoute({
    getParentRoute: () => publicLayoutRoute,
    path: '/contact',
    validateSearch: (search: Record<string, unknown>) =>
      typeof search.topic === 'string' ? { topic: search.topic } : {},
    component: () => wrap(<div data-testid="contact-route">Contact page</div>),
  })
  const privacyRoute = createRoute({
    getParentRoute: () => publicLayoutRoute,
    path: '/privacy',
    component: () => wrap(<LegalDocumentLayout document={PRIVACY_DOCUMENT} />),
  })
  const termsRoute = createRoute({
    getParentRoute: () => publicLayoutRoute,
    path: '/terms',
    component: () => wrap(<LegalDocumentLayout document={TERMS_DOCUMENT} />),
  })
  const refundRoute = createRoute({
    getParentRoute: () => publicLayoutRoute,
    path: '/refund',
    component: () => wrap(<LegalDocumentLayout document={REFUND_DOCUMENT} />),
  })
  const loginRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/login',
    component: () => <div>Login placeholder</div>,
  })
  const registerRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/register',
    component: () => <div>Register placeholder</div>,
  })

  const routeTree = rootRoute.addChildren([
    publicLayoutRoute.addChildren([
      homeRoute,
      pricingRoute,
      helpRoute,
      helpArticleRoute,
      changelogRoute,
      contactRoute,
      privacyRoute,
      termsRoute,
      refundRoute,
    ]),
    loginRoute,
    registerRoute,
  ])

  const router = createRouter({
    routeTree,
    context: { queryClient },
    history: createMemoryHistory({ initialEntries: [options?.initialEntry ?? '/privacy'] }),
  })

  return { queryClient, router }
}

async function mountF08App(options?: Parameters<typeof createF08TestRouter>[0]) {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const { queryClient, router } = createF08TestRouter(options)
  const root = createRoot(container)

  await act(async () => {
    await router.load()
    root.render(<RouterProvider router={router} />)
  })

  return {
    container,
    router,
    unmount: async () => {
      await act(async () => {
        root.unmount()
      })
      queryClient.clear()
      container.remove()
    },
  }
}

describe('F08 Legal pages, shared template, navigation, TOC, and Public 404', () => {
  const cleanups: Array<() => Promise<void>> = []

  beforeEach(() => {
    window.localStorage.clear()
    document.documentElement.classList.remove('dark')
    window.matchMedia = createMatchMediaMock()
    window.scrollTo = vi.fn()
  })

  afterEach(async () => {
    while (cleanups.length > 0) {
      const cleanup = cleanups.pop()
      await cleanup?.()
    }
    window.localStorage.clear()
    document.documentElement.classList.remove('dark')
    vi.restoreAllMocks()
  })

  it('validates all legal document fixtures have unique section IDs, provisional dates, and accurate wording', () => {
    expect(LEGAL_DOCUMENTS.map((d) => d.title)).toEqual([
      'Privacy policy',
      'Terms of service',
      'Refund policy',
    ])

    for (const doc of LEGAL_DOCUMENTS) {
      expect(doc.updatedAtLabel).toBe('Last updated —')
      const ids = doc.sections.map((s) => s.id)
      expect(new Set(ids).size).toBe(ids.length)
      expect(ids).not.toContain('contact-information')
    }

    // Privacy hierarchy checks (Account information & Project content subsections + list)
    const privacyText = JSON.stringify(PRIVACY_DOCUMENT)
    expect(privacyText).toContain('Account information')
    expect(privacyText).toContain('Project content')

    // Terms respects confirmed F05 subscription wording & shortened TOC label
    const termsSection4 = TERMS_DOCUMENT.sections.find(
      (s) => s.id === 'user-content-and-ai-generated-outputs',
    )
    expect(termsSection4?.tocLabel).toBe('User content and AI outputs')
    const termsText = JSON.stringify(TERMS_DOCUMENT)
    expect(termsText).toContain('Free, Pro, and Max subscription plans')
    expect(termsText.toLowerCase()).not.toContain('team plan')
    expect(termsText.toLowerCase()).not.toContain('credit pack')

    // Refund differentiates subscription & extra usage and links to Billing & usage contract
    const refundText = JSON.stringify(REFUND_DOCUMENT)
    expect(refundText).toContain('Extra usage purchases')
    expect(refundText).toContain('Never include passwords, API keys, or full payment card numbers')
    expect(refundText.toLowerCase()).not.toContain('credit pack')
    expect(REFUND_DOCUMENT.contactTopic).toBe('billing')
  })

  it('renders /privacy, /terms, and /refund in shared layout with matching TOC links, semantic lists, and Contact links', async () => {
    const app = await mountF08App({ initialEntry: '/privacy' })
    cleanups.push(app.unmount)

    // Verify 1 PublicNavbar, 1 main, 1 footer
    const siteHeaders = Array.from(app.container.querySelectorAll('header')).filter(
      (h) => !h.closest('main'),
    )
    expect(siteHeaders).toHaveLength(1)
    expect(app.container.querySelectorAll('main')).toHaveLength(1)
    expect(app.container.querySelectorAll('footer')).toHaveLength(1)

    expect(app.container.querySelector('h1')?.textContent).toBe('Privacy policy')
    expect(app.container.textContent).toContain('Last updated —')
    expect(app.container.querySelectorAll('article ul').length).toBeGreaterThanOrEqual(2)

    // Every desktop TOC link resolves to an actual rendered heading ID in the DOM
    const desktopToc = app.container.querySelector('aside[aria-label="On this page"]')!
    const desktopTocLinks = Array.from(desktopToc.querySelectorAll('a'))
    expect(desktopTocLinks).toHaveLength(PRIVACY_DOCUMENT.sections.length + 1)
    for (const link of desktopTocLinks) {
      const targetId = link.getAttribute('href')?.replace(/^#/, '')
      expect(targetId).toBeTruthy()
      expect(app.container.querySelector(`h2#${targetId}`)).not.toBeNull()
    }

    // Privacy Contact support resolves to /contact
    const privacyContactLink = Array.from(app.container.querySelectorAll('article a')).find((a) =>
      a.textContent?.includes('Contact support'),
    )
    expect(privacyContactLink?.getAttribute('href')).toBe('/contact')

    // Navigate via Left Legal Navigation to Refund policy -> updates active state & billing contact link
    const leftNav = app.container.querySelector('aside[aria-label="Legal documents navigation"]')!
    expect(leftNav.querySelector('a[aria-current="page"]')?.textContent?.trim()).toBe(
      'Privacy policy',
    )

    const refundNavLink = Array.from(leftNav.querySelectorAll('a')).find(
      (a) => a.textContent?.trim() === 'Refund policy',
    )!
    await act(async () => {
      refundNavLink.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
    })

    expect(app.router.state.location.pathname).toBe('/refund')
    expect(app.container.querySelector('h1')?.textContent).toBe('Refund policy')
    const updatedLeftNav = app.container.querySelector(
      'aside[aria-label="Legal documents navigation"]',
    )!
    expect(updatedLeftNav.querySelector('a[aria-current="page"]')?.textContent?.trim()).toBe(
      'Refund policy',
    )
    expect(app.container.querySelectorAll('article ol')).toHaveLength(1)

    const refundContactLink = Array.from(app.container.querySelectorAll('article a')).find((a) =>
      a.textContent?.includes('Contact support'),
    )
    expect(refundContactLink?.getAttribute('href')).toContain('/contact?topic=billing')
  })

  it('supports mobile legal selector navigation, Escape dismissal, inline TOC disclosure, and theme persistence', async () => {
    const app = await mountF08App({ initialEntry: '/terms', withThemeHarness: true })
    cleanups.push(app.unmount)

    expect(app.container.querySelector('h1')?.textContent).toBe('Terms of service')

    // Inline TOC opens, displays all Terms sections + Contact information, and closes on selection
    const inlineTocToggle = Array.from(app.container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('On this page'),
    ) as HTMLButtonElement
    expect(inlineTocToggle.getAttribute('aria-expanded')).toBe('false')

    act(() => {
      inlineTocToggle.click()
    })
    expect(inlineTocToggle.getAttribute('aria-expanded')).toBe('true')

    const inlineTocNav = app.container.querySelector('nav[aria-label="On this page"]')!
    const inlineLinks = Array.from(inlineTocNav.querySelectorAll('a'))
    expect(inlineLinks).toHaveLength(TERMS_DOCUMENT.sections.length + 1)

    const targetTocLink = inlineLinks.find((a) =>
      a.textContent?.includes('Subscriptions and AI usage'),
    )!
    act(() => {
      targetTocLink.click()
    })
    expect(inlineTocToggle.getAttribute('aria-expanded')).toBe('false')

    // Mobile document selector opens, closes on Escape restoring focus, and navigates on link click
    const mobileDocBtn = app.container.querySelector(
      'button[aria-label^="Legal document:"]',
    ) as HTMLButtonElement
    expect(mobileDocBtn.textContent).toContain('Terms of service')
    expect(mobileDocBtn.getAttribute('aria-expanded')).toBe('false')

    act(() => {
      mobileDocBtn.click()
    })
    expect(mobileDocBtn.getAttribute('aria-expanded')).toBe('true')

    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    expect(mobileDocBtn.getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(mobileDocBtn)

    // Reopen selector, toggle Dark mode, and verify state + document remain preserved
    act(() => {
      mobileDocBtn.click()
    })
    act(() => {
      const themeBtn = app.container.querySelector(
        '[data-testid="toggle-theme-btn"]',
      ) as HTMLButtonElement
      themeBtn.click()
    })
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(mobileDocBtn.getAttribute('aria-expanded')).toBe('true')

    const mobileDocNav = app.container.querySelector('nav[aria-label="Select legal document"]')!
    const privacyMobileLink = Array.from(mobileDocNav.querySelectorAll('a')).find(
      (a) => a.textContent?.trim() === 'Privacy policy',
    )!
    await act(async () => {
      privacyMobileLink.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
    })
    expect(app.router.state.location.pathname).toBe('/privacy')
    expect(mobileDocBtn.getAttribute('aria-expanded')).toBe('false')
  })

  it('renders approved Public 404 experience for unknown top-level URLs and invalid /help/$slug without duplicating chrome', async () => {
    const app = await mountF08App({ initialEntry: '/unknown-public-page' })
    cleanups.push(app.unmount)

    // Standalone error page: no marketing chrome, no badge, no generic illustration.
    expect(app.container.querySelectorAll('header')).toHaveLength(0)
    expect(app.container.querySelectorAll('main')).toHaveLength(1)
    expect(app.container.querySelectorAll('footer')).toHaveLength(0)

    const notFoundPage = app.container.querySelector('[data-testid="public-404-page"]')!
    expect(notFoundPage).not.toBeNull()
    expect(notFoundPage.textContent).not.toContain('ERROR 404')
    expect(notFoundPage.textContent).toContain('Page not found')
    expect(notFoundPage.textContent).toContain(
      "The page you're looking for doesn't exist or may have been moved.",
    )
    expect(
      app.container.querySelector('[data-testid="missing-document-illustration-desktop"]'),
    ).toBeNull()
    expect(
      app.container.querySelector('[data-testid="missing-document-illustration-mobile"]'),
    ).toBeNull()

    // The artwork is 4 + authentic Specenter mark + 4.
    const artwork = app.container.querySelector('[data-testid="not-found-artwork"]')!
    expect(artwork.getAttribute('viewBox')).toBe('0 0 420 164')
    expect(artwork.getAttribute('aria-label')).toBe('404')
    const digitPaths = Array.from(artwork.querySelectorAll('path')).map((path) =>
      path.getAttribute('d'),
    )
    expect(digitPaths).toContain('M64 16H88L36 100H82V70H104V100H124V120H104V154H82V120H10V101Z')
    expect(digitPaths).toContain(
      'M350 16H374L322 100H368V70H390V100H410V120H390V154H368V120H296V101Z',
    )
    expect(artwork.querySelector('.sp-part-a')).not.toBeNull()
    expect(artwork.querySelector('.sp-part-b')).not.toBeNull()
    expect(artwork.querySelector('.sp-center')).not.toBeNull()

    // Navigate via the Help center text link
    const helpBtn = Array.from(notFoundPage.querySelectorAll('a')).find(
      (a) => a.textContent?.trim() === 'Help center',
    )!
    await act(async () => {
      helpBtn.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
    })
    expect(app.router.state.location.pathname).toBe('/help')
    expect(app.container.querySelector('[data-testid="help-route"]')).not.toBeNull()

    // Unknown /help/$slug resolves through the root not-found boundary: standalone, no chrome
    await act(async () => {
      await app.router.navigate({ to: '/help/$slug', params: { slug: 'does-not-exist' } })
    })
    expect(app.container.querySelectorAll('header')).toHaveLength(0)
    expect(app.container.querySelectorAll('footer')).toHaveLength(0)
    expect(app.container.querySelector('[data-testid="public-404-page"]')).not.toBeNull()

    // Extra segment under an existing public route renders the same standalone page
    await act(async () => {
      await app.router.navigate({ to: '/privacy/extra' as '/' })
    })
    expect(app.container.querySelectorAll('header')).toHaveLength(0)
    expect(app.container.querySelectorAll('footer')).toHaveLength(0)
    expect(app.container.querySelector('[data-testid="public-404-page"]')).not.toBeNull()
    expect(app.container.querySelector('[data-testid="not-found-artwork"]')).not.toBeNull()

    // Navigate via Back to home recovery action
    const homeBtn = Array.from(
      app.container.querySelector('[data-testid="public-404-page"]')!.querySelectorAll('a'),
    ).find((a) => a.textContent?.trim() === 'Back to home')!
    await act(async () => {
      homeBtn.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
    })
    expect(app.router.state.location.pathname).toBe('/')
    expect(app.container.querySelector('[data-testid="home-route"]')).not.toBeNull()
  })
})
