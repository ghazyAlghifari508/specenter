// @vitest-environment jsdom
import {
  Outlet,
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PublicLayout } from '@/components/layout/public/public-layout'
import { ChangelogPage, type OlderReleasesLoader } from '@/features/changelog/changelog-page'
import { CHANGELOG_RELEASES, type ReleaseEntry } from '@/features/changelog/release-content'
import { computeStackLayout, getStackProgress } from '@/features/changelog/stack-layout'
import { findHelpArticleBySlug } from '@/features/help/content/article-catalog'
import { HelpArticlePage } from '@/features/help/help-article-page'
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

interface MountedChangelogApp {
  container: HTMLDivElement
  router: ReturnType<typeof createTestRouter>
  unmount: () => Promise<void>
}

function createTestRouter(options?: {
  initialEntry?: string
  initialReleases?: readonly ReleaseEntry[]
  loadOlderReleases?: OlderReleasesLoader
  withThemeToggle?: boolean
}) {
  const rootRoute = createRootRoute({
    component: () => (
      <ThemeProvider defaultPreference="light">
        <Outlet />
      </ThemeProvider>
    ),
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

  const indexRoute = createRoute({
    getParentRoute: () => publicLayoutRoute,
    path: '/',
    component: () => <div>Home placeholder</div>,
  })
  const pricingRoute = createRoute({
    getParentRoute: () => publicLayoutRoute,
    path: '/pricing',
    component: () => <div>Pricing placeholder</div>,
  })
  const helpRoute = createRoute({
    getParentRoute: () => publicLayoutRoute,
    path: '/help',
    component: () => <div>Help placeholder</div>,
  })
  const helpArticleRoute = createRoute({
    getParentRoute: () => publicLayoutRoute,
    path: '/help/$slug',
    component: function HelpArticleRouteStub() {
      const { slug } = helpArticleRoute.useParams()
      return <HelpArticlePage slug={slug} />
    },
  })
  const changelogRoute = createRoute({
    getParentRoute: () => publicLayoutRoute,
    path: '/changelog',
    component: () => {
      const page = (
        <ChangelogPage
          initialReleases={options?.initialReleases}
          loadOlderReleases={options?.loadOlderReleases}
        />
      )
      return options?.withThemeToggle ? <ThemeToggleHarness>{page}</ThemeToggleHarness> : page
    },
  })
  const contactRoute = createRoute({
    getParentRoute: () => publicLayoutRoute,
    path: '/contact',
    component: () => <div>Contact placeholder</div>,
  })
  const privacyRoute = createRoute({
    getParentRoute: () => publicLayoutRoute,
    path: '/privacy',
    component: () => <div>Privacy placeholder</div>,
  })
  const termsRoute = createRoute({
    getParentRoute: () => publicLayoutRoute,
    path: '/terms',
    component: () => <div>Terms placeholder</div>,
  })
  const refundRoute = createRoute({
    getParentRoute: () => publicLayoutRoute,
    path: '/refund',
    component: () => <div>Refund placeholder</div>,
  })
  const signInRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/sign-in',
    component: () => <div>Sign in placeholder</div>,
  })
  const signUpRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/sign-up',
    component: () => <div>Sign up placeholder</div>,
  })

  const routeTree = rootRoute.addChildren([
    publicLayoutRoute.addChildren([
      indexRoute,
      pricingRoute,
      helpRoute,
      helpArticleRoute,
      changelogRoute,
      contactRoute,
      privacyRoute,
      termsRoute,
      refundRoute,
    ]),
    signInRoute,
    signUpRoute,
  ])

  return createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [options?.initialEntry ?? '/changelog'] }),
  })
}

async function mountChangelog(
  options?: Parameters<typeof createTestRouter>[0],
): Promise<MountedChangelogApp> {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const router = createTestRouter(options)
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
      container.remove()
    },
  }
}

function findButtonByText(container: HTMLElement, label: string): HTMLButtonElement {
  const button = Array.from(container.querySelectorAll('button')).find(
    (el) => el.textContent?.trim() === label,
  )
  if (!button) {
    throw new Error(`Button with text "${label}" not found`)
  }
  return button
}

describe('F07 Changelog page and timeline', () => {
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

  it('renders /changelog inside PublicLayout with shell landmarks and all 4 sample entries by default', async () => {
    const app = await mountChangelog()
    cleanups.push(app.unmount)

    // PublicNavbar renders 1 site <header> outside <main>, ChangelogPage renders its CL02 <header> inside <main>
    expect(app.container.querySelectorAll('main')).toHaveLength(1)
    expect(app.container.querySelectorAll('footer')).toHaveLength(1)
    const siteHeaders = Array.from(app.container.querySelectorAll('header')).filter(
      (header) => !header.closest('main'),
    )
    expect(siteHeaders).toHaveLength(1)

    expect(app.container.querySelector('h1')?.textContent).toBe('Changelog')
    const pageHeader = app.container.querySelector('main header.flex')
    const olderUpdates = findButtonByText(app.container, 'Load older updates').parentElement
    expect(pageHeader?.className).not.toMatch(/\bborder-[tb]\b/)
    expect(olderUpdates?.className).not.toMatch(/\bborder-[tb]\b/)
    expect(app.container.textContent).toContain('Product updates and improvements.')
    expect(app.container.querySelectorAll('article')).toHaveLength(4)

    expect(findButtonByText(app.container, 'All').getAttribute('aria-pressed')).toBe('true')
    expect(findButtonByText(app.container, 'Features').getAttribute('aria-pressed')).toBe('false')
    expect(findButtonByText(app.container, 'Improvements').getAttribute('aria-pressed')).toBe(
      'false',
    )
    expect(findButtonByText(app.container, 'Bug fixes').getAttribute('aria-pressed')).toBe('false')

    const fourthEntry = app.container.querySelector(
      '[data-testid="release-entry-release-workspace-fixes"]',
    )
    expect(fourthEntry?.textContent).toContain('October 2026')
    expect(fourthEntry?.textContent).not.toContain('Version 0.x.x')
  })

  it('filters releases accurately by category and resets cleanly back to All', async () => {
    const app = await mountChangelog()
    cleanups.push(app.unmount)

    act(() => {
      findButtonByText(app.container, 'Features').click()
    })
    expect(findButtonByText(app.container, 'Features').getAttribute('aria-pressed')).toBe('true')
    expect(app.container.querySelectorAll('article')).toHaveLength(2)
    expect(app.container.textContent).toContain('A dedicated canvas for your project features')
    expect(app.container.textContent).toContain('Implementation tasks with dependencies')

    act(() => {
      findButtonByText(app.container, 'Improvements').click()
    })
    expect(app.container.querySelectorAll('article')).toHaveLength(1)
    expect(app.container.textContent).toContain('Review changes before updating a document')

    act(() => {
      findButtonByText(app.container, 'Bug fixes').click()
    })
    expect(app.container.querySelectorAll('article')).toHaveLength(1)
    expect(app.container.textContent).toContain('Workspace interaction improvements')

    act(() => {
      findButtonByText(app.container, 'All').click()
    })
    expect(app.container.querySelectorAll('article')).toHaveLength(4)
  })

  it('collapses variable-height cards into a deck using measured heights', async () => {
    window.innerHeight = 900
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query === '(min-width: 1024px)',
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }))
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      const rect = {
        x: 0,
        y: 0,
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        width: 0,
        height: 0,
        toJSON: () => ({}),
      }
      if (this.hasAttribute('data-release-card')) {
        return { ...rect, bottom: 240, height: 240 }
      }
      if (this.querySelector('[data-release-card]')) {
        return { ...rect, top: 300, bottom: 300 }
      }
      return rect
    })

    const app = await mountChangelog()
    cleanups.push(app.unmount)

    const timeline = app.container.querySelector('[data-release-card]')?.parentElement
    expect(timeline).not.toBeNull()
    // The sticky runway spacer is gone; the timeline is sized from measured heights.
    expect(timeline?.style.paddingBottom).toBe('')
    // At the top of the page nothing has collapsed yet, so height equals natural flow.
    expect(timeline?.style.height).toBe('996px')
    expect(timeline?.nextElementSibling?.textContent).toContain('Load older updates')

    // Stacking engages only once transforms are applied to each card.
    const lastCard = app.container.querySelector(
      '[data-testid="release-entry-release-workspace-fixes"]',
    ) as HTMLElement | null
    expect(lastCard?.style.transform).toMatch(/^translateY\(/)
    expect(lastCard?.style.zIndex).toBe('4')

    act(() => {
      findButtonByText(app.container, 'Features').click()
    })
    const filteredTimeline = app.container.querySelector('[data-release-card]')?.parentElement
    expect(filteredTimeline?.style.height).toBe('492px')
  })

  it('computes variable-height stack layout and collapses to the deck height', () => {
    const layout = computeStackLayout([400, 200, 120], {
      step: 14,
      gap: 12,
      base: 96,
      regionTop: 300,
    })
    expect(layout.natural).toBe(744)
    expect(layout.collapsed).toBe(148)
    expect(layout.shift).toEqual([0, 398, 596])
    expect(getStackProgress(0, layout)).toBe(0)
    expect(getStackProgress(layout.startScroll + layout.span, layout)).toBe(1)
    expect(getStackProgress(layout.startScroll + layout.span * 2, layout)).toBe(1)
    expect(getStackProgress(layout.startScroll - 100, layout)).toBe(0)
  })

  it('displays filtered empty state and restores entries when clicking View all', async () => {
    const onlyFeatureEntries = CHANGELOG_RELEASES.filter((item) => item.category === 'feature')
    const app = await mountChangelog({ initialReleases: onlyFeatureEntries })
    cleanups.push(app.unmount)

    act(() => {
      findButtonByText(app.container, 'Bug fixes').click()
    })

    const emptyFiltered = app.container.querySelector('[data-testid="changelog-filtered-empty"]')
    expect(emptyFiltered).not.toBeNull()
    expect(emptyFiltered?.textContent).toContain('No updates in this category')
    expect(emptyFiltered?.textContent).toContain('Browse all product updates.')

    act(() => {
      findButtonByText(app.container, 'View all').click()
    })

    expect(app.container.querySelector('[data-testid="changelog-filtered-empty"]')).toBeNull()
    expect(app.container.querySelectorAll('article')).toHaveLength(onlyFeatureEntries.length)
  })

  it('displays initial empty state when zero releases are provided', async () => {
    const app = await mountChangelog({ initialReleases: [] })
    cleanups.push(app.unmount)

    const initialEmpty = app.container.querySelector('[data-testid="changelog-initial-empty"]')
    expect(initialEmpty).not.toBeNull()
    expect(initialEmpty?.textContent).toContain('No updates yet')
    expect(initialEmpty?.textContent).toContain(
      'Product updates will appear here as they are released.',
    )
    expect(app.container.textContent).not.toContain('Load older updates')
  })

  it('handles Load older updates loading state, prevents duplicate requests, avoids ID duplicates, and handles exhausted state', async () => {
    let resolveFirstBatch!: (entries: readonly ReleaseEntry[]) => void
    const loadOlderReleases = vi
      .fn<OlderReleasesLoader>()
      .mockImplementationOnce(
        () =>
          new Promise<readonly ReleaseEntry[]>((resolve) => {
            resolveFirstBatch = resolve
          }),
      )
      .mockResolvedValueOnce([])

    const app = await mountChangelog({
      initialReleases: CHANGELOG_RELEASES,
      loadOlderReleases,
    })
    cleanups.push(app.unmount)

    const loadMoreBtn = findButtonByText(app.container, 'Load older updates')

    act(() => {
      loadMoreBtn.click()
      loadMoreBtn.click()
    })

    expect(loadOlderReleases).toHaveBeenCalledTimes(1)
    expect(app.container.textContent).toContain('Loading older updates...')

    const olderEntry: ReleaseEntry = {
      id: 'release-older-export',
      category: 'improvement',
      displayDate: 'September 2026',
      title: 'Markdown export formatting cleanup',
    }

    await act(async () => {
      resolveFirstBatch([CHANGELOG_RELEASES[0]!, olderEntry])
      await Promise.resolve()
    })

    expect(app.container.querySelectorAll('article')).toHaveLength(5)
    expect(app.container.textContent).toContain('Markdown export formatting cleanup')

    await act(async () => {
      findButtonByText(app.container, 'Load older updates').click()
      await Promise.resolve()
    })

    expect(loadOlderReleases).toHaveBeenCalledTimes(2)
    expect(
      app.container.querySelector('[data-testid="changelog-no-more-updates"]')?.textContent,
    ).toBe('All listed updates shown.')
  })

  it('resolves documentation links to real F06 Help Center slugs and keeps CL-PH-03 non-interactive', async () => {
    const app = await mountChangelog()
    cleanups.push(app.unmount)

    const guideLinks = Array.from(app.container.querySelectorAll('a')).filter((link) =>
      link.textContent?.includes('Read the guide'),
    )
    expect(guideLinks).toHaveLength(2)

    const hrefs = guideLinks.map((link) => link.getAttribute('href'))
    expect(hrefs).toContain('/help/organize-features')
    expect(hrefs).toContain('/help/work-with-task-dependencies')

    expect(findHelpArticleBySlug('organize-features')).toBeDefined()
    expect(findHelpArticleBySlug('work-with-task-dependencies')).toBeDefined()

    const diffFigure = app.container.querySelector(
      'figure[aria-label="Preview: AI-assisted document diff review"]',
    )
    expect(diffFigure).not.toBeNull()
    expect(diffFigure?.textContent).toContain('Discard')
    expect(diffFigure?.textContent).toContain('Apply')
    expect(diffFigure?.querySelectorAll('button, a, input, select, textarea')).toHaveLength(0)
  })

  it('preserves active filter and releases when toggling Light/Dark theme', async () => {
    const app = await mountChangelog({ withThemeToggle: true })
    cleanups.push(app.unmount)

    act(() => {
      findButtonByText(app.container, 'Features').click()
    })
    expect(app.container.querySelectorAll('article')).toHaveLength(2)

    act(() => {
      const toggle = app.container.querySelector(
        '[data-testid="toggle-theme-btn"]',
      ) as HTMLButtonElement
      toggle.click()
    })

    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(findButtonByText(app.container, 'Features').getAttribute('aria-pressed')).toBe('true')
    expect(app.container.querySelectorAll('article')).toHaveLength(2)
  })
})
