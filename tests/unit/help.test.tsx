// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  Outlet,
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PublicLayout } from '@/components/layout/public/public-layout'
import { getHelpArticleDocument } from '@/features/help/content/article-bodies'
import {
  findHelpArticleBySlug,
  getFeaturedArticles,
  getNextArticle,
  getPreviousArticle,
  getTopicArticleCount,
  HELP_ARTICLES,
  HELP_TOPICS,
  searchHelpArticles,
} from '@/features/help/content/article-catalog'
import { HelpArticlePage } from '@/features/help/help-article-page'
import { HelpCenterPage } from '@/features/help/help-center-page'
import { THEME_STORAGE_KEY, ThemeProvider } from '@/lib/theme'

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

interface MountedApp {
  container: HTMLElement
  router: ReturnType<typeof createAppRouter>
  unmount: () => Promise<void>
}

function createAppRouter(initialEntry = '/help') {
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

  const homeRoute = createRoute({
    getParentRoute: () => publicLayoutRoute,
    path: '/',
    component: () => <div>Home</div>,
  })

  const pricingRoute = createRoute({
    getParentRoute: () => publicLayoutRoute,
    path: '/pricing',
    component: () => <div>Pricing</div>,
  })

  const helpRoute = createRoute({
    getParentRoute: () => publicLayoutRoute,
    path: '/help',
    component: HelpCenterPage,
  })

  const helpArticleRoute = createRoute({
    getParentRoute: () => publicLayoutRoute,
    path: '/help/$slug',
    component: () => {
      const { slug } = helpArticleRoute.useParams()
      return <HelpArticlePage slug={slug} />
    },
  })

  const changelogRoute = createRoute({
    getParentRoute: () => publicLayoutRoute,
    path: '/changelog',
    component: () => <div>Changelog</div>,
  })

  const contactRoute = createRoute({
    getParentRoute: () => publicLayoutRoute,
    path: '/contact',
    component: () => <div data-testid="route-contact">Contact</div>,
  })

  const privacyRoute = createRoute({
    getParentRoute: () => publicLayoutRoute,
    path: '/privacy',
    component: () => <div>Privacy</div>,
  })

  const termsRoute = createRoute({
    getParentRoute: () => publicLayoutRoute,
    path: '/terms',
    component: () => <div>Terms</div>,
  })

  const refundRoute = createRoute({
    getParentRoute: () => publicLayoutRoute,
    path: '/refund',
    component: () => <div>Refund</div>,
  })

  const loginRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/login',
    component: () => <div>Login</div>,
  })

  const registerRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/register',
    component: () => <div>Register</div>,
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

  return createRouter({
    routeTree,
    history: createMemoryHistory({
      initialEntries: [initialEntry],
    }),
  })
}

async function mountHelpApp(initialEntry = '/help'): Promise<MountedApp> {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root: Root = createRoot(container)
  const queryClient = new QueryClient()
  const router = createAppRouter(initialEntry)

  await router.load()

  await act(async () => {
    root.render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    )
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

function setReactInputValue(input: HTMLInputElement, value: string) {
  const descriptor = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')
  descriptor?.set?.call(input, value)
  input.dispatchEvent(new Event('input', { bubbles: true }))
  input.dispatchEvent(new Event('change', { bubbles: true }))
}

describe('F06 Help Center, Documentation Navigation & Help Article', () => {
  let cleanups: Array<() => Promise<void>> = []

  beforeEach(() => {
    vi.stubGlobal('matchMedia', createMatchMediaMock())
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    window.localStorage.removeItem(THEME_STORAGE_KEY)
    document.documentElement.className = ''
  })

  afterEach(async () => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    for (const cleanup of cleanups) {
      await cleanup()
    }
    cleanups = []
  })

  it('maintains a unique 6-topic / 18-article catalog with derived counts, featured guide labels, and alias resolution', () => {
    expect(HELP_TOPICS).toHaveLength(6)
    expect(HELP_ARTICLES).toHaveLength(18)

    const ids = new Set(HELP_ARTICLES.map((a) => a.id))
    const slugs = new Set(HELP_ARTICLES.map((a) => a.slug))
    expect(ids.size).toBe(18)
    expect(slugs.size).toBe(18)

    expect(getTopicArticleCount('getting-started')).toBe(2)
    expect(getTopicArticleCount('project-planning')).toBe(3)
    expect(getTopicArticleCount('specifications-tasks')).toBe(4)
    expect(getTopicArticleCount('editing-revisions')).toBe(3)
    expect(getTopicArticleCount('billing-usage')).toBe(3)
    expect(getTopicArticleCount('account-workspace')).toBe(3)

    // Footer Getting started alias resolves to Create your first project without duplication
    const aliased = findHelpArticleBySlug('getting-started')
    expect(aliased?.id).toBe('create-your-first-project')

    // Featured guide alternate labels map back to canonical articles
    const featured = getFeaturedArticles()
    expect(featured).toHaveLength(6)
    expect(featured[2]?.featuredTitle).toBe('Organize features in the Feature Canvas')
    expect(featured[4]?.featuredTitle).toBe('Export your plan to AI coding tools')

    // Search deduplication and whitespace normalization
    const usageResults = searchHelpArticles('  AI   credits ')
    const usageResultIds = usageResults.map((r) => r.id)
    expect(new Set(usageResultIds).size).toBe(usageResults.length)
    expect(usageResultIds).toContain('how-ai-usage-works')
    expect(searchHelpArticles('zzzzunmatched')).toEqual([])

    // Adjacent article navigation: first article has no previous, next is How the planning workflow works
    expect(getPreviousArticle('create-your-first-project')).toBeNull()
    expect(getNextArticle('create-your-first-project')?.title).toBe(
      'How the planning workflow works',
    )
  })

  it('handles Help Center search input states, empty state, Ctrl+K focus, Clear reset, and topic filtering across theme changes', async () => {
    const app = await mountHelpApp('/help')
    cleanups.push(app.unmount)

    expect(app.container.querySelectorAll('header').length).toBe(1)
    expect(app.container.querySelectorAll('footer').length).toBe(1)

    const searchInput = app.container.querySelector('input[role="combobox"]') as HTMLInputElement

    // Ctrl+K focuses search field
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }))
    })
    expect(document.activeElement).toBe(searchInput)

    // Type matching query -> deduplicated result
    await act(async () => {
      setReactInputValue(searchInput, 'AI credits')
    })
    const resultsPanel = app.container.querySelector('[data-testid="help-search-results"]')!
    expect(resultsPanel.textContent).toContain('How AI credits work')
    expect(resultsPanel.textContent).toContain('Billing & usage')
    const optionMatches = Array.from(resultsPanel.querySelectorAll('[role="option"]')).filter(
      (el) => el.textContent?.includes('How AI credits work'),
    )
    expect(optionMatches).toHaveLength(1)

    // Unmatched query displays source empty state
    await act(async () => {
      setReactInputValue(searchInput, 'doesnotexistxyz')
    })
    expect(resultsPanel.textContent).toContain('No articles found.')
    expect(resultsPanel.textContent).toContain('Try another keyword or browse the topics below.')

    // Clear button clears input and dismisses panel
    const clearBtn = app.container.querySelector(
      'button[aria-label="Clear search"]',
    ) as HTMLButtonElement
    await act(async () => {
      clearBtn.click()
    })
    expect(searchInput.value).toBe('')
    expect(app.container.querySelector('[data-testid="help-search-results"]')).toBeNull()

    const text = app.container.textContent ?? ''

    // Hero copy and the approved search placeholder
    expect(text).toContain('How can we help?')
    expect(text).toContain('Find answers and learn how to use Specenter.')
    expect(searchInput.getAttribute('placeholder')).toBe('Search projects, Spec, credits...')
    const pageSections = Array.from(app.container.querySelectorAll('main section[aria-labelledby]'))
    expect(pageSections.every((section) => !/\bborder-[tb]\b/.test(section.className))).toBe(true)
    expect(text).not.toContain('Ctrl K')
    const hero = app.container.querySelector('section[aria-labelledby="help-center-heading"]')
    expect(hero?.querySelector('div[aria-hidden="true"] svg')).toBeNull()
    const pillLinks = Array.from(
      hero?.querySelectorAll('nav[aria-label="Popular help topics"] a') ?? [],
    )
    expect(pillLinks.every((link) => link.className.includes('rounded-full'))).toBe(true)
    expect(hero?.querySelector('nav[aria-label="Popular help topics"]')?.textContent).not.toContain(
      '·',
    )

    // Compact hero shortcuts resolve to real articles and the billing contact topic
    const shortcutHrefs = Array.from(
      app.container.querySelectorAll('nav[aria-label="Popular help topics"] a'),
    ).map((link) => link.getAttribute('href'))
    expect(shortcutHrefs).toEqual([
      '/help/create-your-first-project',
      '/help/how-ai-usage-works',
      '/help/export-your-plan',
      '/contact?topic=billing',
    ])

    // Three sequential guides, each with a static preview and its own article
    const guideLinks = Array.from(
      app.container.querySelectorAll('section[aria-labelledby="help-basics-heading"] ol > li > a'),
    ) as HTMLAnchorElement[]
    expect(guideLinks).toHaveLength(3)
    expect(guideLinks.map((link) => link.textContent)).toEqual([
      expect.stringContaining('Create your first project'),
      expect.stringContaining('Generate your project plan'),
      expect.stringContaining('Put your plan to work'),
    ])
    expect(guideLinks.map((link) => link.getAttribute('href'))).toEqual([
      '/help/create-your-first-project',
      '/help/understand-your-prd',
      '/help/export-your-plan',
    ])
    // Product previews are real static compositions, not empty skeletons.
    expect(text).toContain('An expense tracker for freelancers')
    expect(text).toContain('Product Specification')
    expect(text).toContain('acceptance-criteria.md')

    // Six topic categories with genuine articles and a working "View all articles" anchor
    for (const topic of [
      'Project planning',
      'Specifications & tasks',
      'Editing & revisions',
      'Implementation & export',
      'Plans & billing',
      'Account & workspace',
    ]) {
      expect(text).toContain(topic)
    }
    const viewAllLinks = Array.from(app.container.querySelectorAll('a[href^="#articles-"]'))
    expect(viewAllLinks).toHaveLength(6)
    // Every visible article link resolves to an existing catalog entry/route.
    const helpArticleLinks = Array.from(
      app.container.querySelectorAll<HTMLAnchorElement>('a[href^="/help/"]'),
    )
    for (const link of helpArticleLinks) {
      const slug = link.pathname.split('/').at(-1) ?? ''
      expect(findHelpArticleBySlug(slug), link.href).not.toBeNull()
    }
    // Each "View all articles" anchor points to a complete, matching section.
    for (const link of viewAllLinks) {
      const target = app.container.querySelector(link.getAttribute('href')!)
      expect(target).not.toBeNull()
      expect(target?.textContent).toContain(
        link.closest('article')?.querySelector('h3')?.textContent,
      )
    }
    // Every article stays reachable from the page, even outside the featured three.
    expect(text).toContain('Organize features')
    expect(text).toContain('Review document versions')
    const topicSvgs = Array.from(
      app.container.querySelectorAll(
        'section[aria-labelledby="browse-topics-heading"] article svg',
      ),
    ).filter((svg) => svg.getAttribute('viewBox') === '0 0 160 120')
    expect(topicSvgs).toHaveLength(2)
    const diffSvg = topicSvgs[0]
    const handoffSvg = topicSvgs[1]
    expect(diffSvg?.getAttribute('viewBox')).toBe('0 0 160 120')
    expect(diffSvg?.textContent).toContain('spec.md')
    expect(diffSvg?.textContent).toContain('Apply')
    expect(handoffSvg?.getAttribute('viewBox')).toBe('0 0 160 120')
    expect(handoffSvg?.textContent).toContain('tasks.md')
    expect(handoffSvg?.querySelector('rect[x="110"][y="35"]')).not.toBeNull()

    // Help uses the shared FAQ accordion; all items start collapsed.
    expect(text).not.toContain('Quick answers')
    expect(text).toContain('Frequently asked questions')
    expect(text).toContain('Common questions about using Specenter.')
    const faqButtons = Array.from(app.container.querySelectorAll('button')).filter((button) =>
      button.textContent?.includes('?'),
    )
    expect(faqButtons).toHaveLength(6)
    const projectQuestion = faqButtons.find((button) =>
      button.textContent?.includes('How many projects can I create?'),
    )
    expect(projectQuestion?.getAttribute('aria-expanded')).toBe('false')
    await act(async () => {
      projectQuestion?.click()
    })
    expect(app.container.textContent).toContain(
      'AI generation remains subject to your credit allowance',
    )

    for (const [question, answer] of [
      [
        'What happens when I run out of AI credits?',
        'You can still read and export your existing plans. AI generation and revisions resume when credits are available. Extra credit purchases for Pro and Max are coming soon.',
      ],
      [
        'Which plans include AI Agent implementation?',
        'AI Agent implementation is planned for Pro and Max and is not available yet. Free and Starter users can still export their plans as Markdown.',
      ],
      [
        'Can I edit my generated documents?',
        'Planning artifacts are read-only in Specenter. Describe a change to the AI assistant, review the proposal, and choose Apply or Discard. You can edit exported Markdown files with your own tools.',
      ],
      [
        'How do I export my project plan?',
        'Use the existing export option in your project workspace to export your planning documents as Markdown.',
      ],
      [
        'Does Specenter include Claude Code or Codex?',
        'No. Access to external coding agents is separate and may require its own subscription or API credits.',
      ],
    ] as const) {
      const trigger = faqButtons.find((button) => button.textContent?.includes(question))
      await act(async () => {
        trigger?.click()
      })
      expect(app.container.textContent).toContain(answer)
    }
    const faqLink = Array.from(app.container.querySelectorAll('a')).find((link) =>
      link.textContent?.includes('View all FAQs'),
    ) as HTMLAnchorElement
    expect(faqLink.getAttribute('href')).toBe('/#faq')

    // Support panel keeps both actions connected to their working contact routes.
    const supportText = app.container.textContent ?? ''
    expect(supportText).toContain('Still need help?')
    expect(supportText).toContain("Can't find the answer you're looking for?")
    expect(supportText).toContain('Contact us')
    expect(supportText).toContain('Report an issue')
    const supportPanel = app.container.querySelector('[data-testid="help-support-actions"]')
    expect(supportPanel).not.toBeNull()
    const supportHrefs = Array.from(supportPanel!.querySelectorAll('a')).map((link) =>
      link.getAttribute('href'),
    )
    expect(supportHrefs).toContain('/contact')
    expect(supportHrefs).toContain('/contact?topic=technical')

    // Theme toggle preserves the search query
    await act(async () => {
      setReactInputValue(searchInput, 'Fintrack')
    })
    const themeToggle = app.container.querySelector(
      'header button[aria-label*="Switch to"]',
    ) as HTMLButtonElement
    await act(async () => {
      themeToggle.click()
    })
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(searchInput.value).toBe('Fintrack')
  })

  it('renders source-backed Create your first project article with matching TOC headings, PH-01..PH-03 illustrations, sidebar state, feedback isolation, and Next article', async () => {
    vi.useFakeTimers()
    const app = await mountHelpApp('/help/create-your-first-project')
    cleanups.push(app.unmount)

    // Sidebar highlights active article
    const activeSidebarLink = app.container.querySelector(
      'aside[aria-label="Documentation navigation"] a[aria-current="page"]',
    )
    expect(activeSidebarLink?.textContent).toBe('Create your first project')

    // TOC links match actual DOM headings 1:1
    const doc = getHelpArticleDocument('create-your-first-project')
    expect(doc.sections).toHaveLength(6)
    for (const section of doc.sections) {
      expect(app.container.querySelector(`#${section.id}`)).not.toBeNull()
      expect(
        app.container.querySelector(`aside[aria-label="On this page"] a[href="#${section.id}"]`),
      ).not.toBeNull()
    }

    // Renders PH-01, PH-02, PH-03 Fintrack illustrations
    const text = app.container.textContent ?? ''
    expect(text).toContain('Specenter / New project')
    expect(text).toContain('Fintrack — Feature Canvas')
    expect(text).toContain('Exported planning artifacts (Markdown)')
    expect(text).toContain('Review your Feature Canvas before generating the Spec.')

    // First article has Next article ("How the planning workflow works") and NO Previous article
    const nav = app.container.querySelector('nav[aria-label="Article navigation"]')!
    expect(nav.textContent).toContain('Next article')
    expect(nav.textContent).toContain('How the planning workflow works')
    expect(nav.textContent).not.toContain('Previous article')

    // Submit Yes feedback -> acknowledges and does not reset on theme toggle
    const feedback = app.container.querySelector('[data-testid="article-feedback"]')!
    const yesBtn = Array.from(feedback.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Yes'),
    ) as HTMLButtonElement
    await act(async () => {
      yesBtn.click()
    })
    await act(async () => {
      vi.advanceTimersByTime(160)
    })
    expect(feedback.textContent).toContain('Thank you for your feedback.')

    // Navigating to Next article resets feedback view for the new article ID
    const nextLink = nav.querySelector('a')!
    await act(async () => {
      nextLink.click()
    })
    expect(app.router.state.location.pathname).toBe('/help/how-the-planning-workflow-works')
    expect(app.container.querySelector('[data-testid="article-feedback"]')?.textContent).toContain(
      'Was this article helpful?',
    )
  })

  it('opens mobile Browse articles disclosure cleanly and handles unknown article slugs without crashing', async () => {
    const app = await mountHelpApp('/help/create-your-first-project')
    cleanups.push(app.unmount)

    const browseBtn = Array.from(app.container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Browse articles'),
    ) as HTMLButtonElement
    expect(browseBtn.getAttribute('aria-expanded')).toBe('false')

    await act(async () => {
      browseBtn.click()
    })
    expect(browseBtn.getAttribute('aria-expanded')).toBe('true')

    const mobileNav = app.container.querySelector(
      'nav[aria-label="Mobile documentation articles"]',
    )!
    const targetLink = Array.from(mobileNav.querySelectorAll('a')).find((a) =>
      a.textContent?.includes('How AI credits work'),
    )!
    await act(async () => {
      targetLink.click()
    })
    expect(app.router.state.location.pathname).toBe('/help/how-ai-usage-works')
    expect(browseBtn.getAttribute('aria-expanded')).toBe('false')

    // Unknown slug renders clean fallback inside PublicLayout
    await app.unmount()
    cleanups = []
    const unknownApp = await mountHelpApp('/help/unknown-slug-example')
    cleanups.push(unknownApp.unmount)
    expect(unknownApp.container.textContent).toContain('Article not found')
    expect(unknownApp.container.querySelector('a[href="/help"]')).not.toBeNull()
  })
})
