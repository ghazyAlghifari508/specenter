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
import { LANDING_ANCHOR_IDS } from '@/components/layout/public/public-navigation'
import { HERO_SUGGESTIONS } from '@/features/landing/data/landing-content'
import { LandingPage } from '@/features/landing/landing-page'
import {
  clearPendingIdeaDraft,
  PENDING_IDEA_STORAGE_KEY,
  readPendingIdeaDraft,
} from '@/lib/pending-idea'
import { THEME_STORAGE_KEY, ThemeProvider } from '@/lib/theme'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

function createMatchMediaMock(reducedMotion = false) {
  return vi.fn().mockImplementation((query: string) => ({
    matches: query.includes('prefers-reduced-motion') ? reducedMotion : false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }))
}

interface MountedHarness {
  container: HTMLElement
  router: ReturnType<typeof buildRouter>
  unmount: () => Promise<void>
}

function buildRouter(initialEntry = '/') {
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
    component: LandingPage,
  })

  const pricingRoute = createRoute({
    getParentRoute: () => publicLayoutRoute,
    path: '/pricing',
    component: () => <div data-testid="route-pricing">Pricing</div>,
  })

  const helpRoute = createRoute({
    getParentRoute: () => publicLayoutRoute,
    path: '/help',
    component: () => <div>Help</div>,
  })

  const helpArticleRoute = createRoute({
    getParentRoute: () => publicLayoutRoute,
    path: '/help/$slug',
    component: () => <div>Help article</div>,
  })

  const changelogRoute = createRoute({
    getParentRoute: () => publicLayoutRoute,
    path: '/changelog',
    component: () => <div>Changelog</div>,
  })

  const contactRoute = createRoute({
    getParentRoute: () => publicLayoutRoute,
    path: '/contact',
    component: () => <div>Contact</div>,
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
    component: () => <div data-testid="route-login">Login</div>,
  })

  const registerRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/register',
    component: () => <div data-testid="route-register">Register</div>,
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

  const history = createMemoryHistory({
    initialEntries: [initialEntry],
  })

  return createRouter({
    routeTree,
    history,
  })
}

async function mountLanding(): Promise<MountedHarness> {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root: Root = createRoot(container)
  const queryClient = new QueryClient()
  const router = buildRouter('/')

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

function setReactTextareaValue(textarea: HTMLTextAreaElement, value: string) {
  const descriptor = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value')
  descriptor?.set?.call(textarea, value)
  textarea.dispatchEvent(new Event('input', { bubbles: true }))
  textarea.dispatchEvent(new Event('change', { bubbles: true }))
}

describe('F04 Landing Page & Interactive Demonstrations', () => {
  let cleanups: Array<() => Promise<void>> = []

  beforeEach(() => {
    vi.stubGlobal('matchMedia', createMatchMediaMock(false))
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    window.sessionStorage.clear()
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
    clearPendingIdeaDraft()
  })

  it('renders all 10 sections inside PublicLayout once and defines all navbar/footer anchor IDs', async () => {
    const app = await mountLanding()
    cleanups.push(app.unmount)

    expect(app.container.querySelectorAll('header').length).toBe(1)
    expect(app.container.querySelectorAll('footer').length).toBe(1)

    for (const id of Object.values(LANDING_ANCHOR_IDS)) {
      expect(app.container.querySelector(`#${id}`), `Missing anchor #${id}`).not.toBeNull()
    }

    expect(app.container.textContent).toContain('Plan your app before you write a line of code.')
    expect(app.container.textContent).toContain('Start with the idea you already have')

    const pageSections = Array.from(app.container.querySelectorAll('main section[aria-labelledby]'))
    expect(pageSections).toHaveLength(9)
    expect(pageSections.every((section) => !/\bborder-[tb]\b/.test(section.className))).toBe(true)
  })

  it('renders one decorative Dither background with no motion control', async () => {
    const app = await mountLanding()
    cleanups.push(app.unmount)

    const hero = app.container.querySelector('section[aria-labelledby="landing-hero-heading"]')!
    expect(hero.querySelector('svg[viewBox="0 0 184 148"]')).toBeNull()

    const dithers = hero.querySelectorAll('[data-testid="hero-dither"]')
    expect(dithers).toHaveLength(1)
    expect(dithers[0]!.getAttribute('aria-hidden')).toBe('true')
    expect(dithers[0]!.className).toContain('pointer-events-none')

    // The background honours reduced motion and hidden tabs itself, so the hero
    // ships no pause or resume control.
    expect(hero.textContent).not.toContain('background motion')
    expect(
      Array.from(hero.querySelectorAll('button')).some((button) =>
        (button.textContent ?? '').includes('motion'),
      ),
    ).toBe(false)
  })

  it('keeps the hero composer intact when reduced motion is preferred', async () => {
    vi.stubGlobal('matchMedia', createMatchMediaMock(true))
    const app = await mountLanding()
    cleanups.push(app.unmount)

    const hero = app.container.querySelector('section[aria-labelledby="landing-hero-heading"]')!
    expect(hero.querySelector('[data-testid="hero-dither"]')).not.toBeNull()

    const heroTextarea = hero.querySelector('textarea')!
    expect(heroTextarea.placeholder).toBe('Describe the app you want to build...')
    expect(hero.querySelector('[data-testid="composer-typing-placeholder"]')).toBeNull()
  })

  it('keeps the landing hero platform selector synchronized with explicit shortcuts and persists it on submit', async () => {
    vi.useFakeTimers()
    const app = await mountLanding()
    cleanups.push(app.unmount)

    const heroForm = app.container.querySelector(
      '[data-testid="hero-idea-composer"]',
    ) as HTMLFormElement
    const platformButton = (label: 'Web' | 'Mobile') =>
      heroForm.querySelector<HTMLButtonElement>(
        `[role="radiogroup"][aria-label="Project platform"] button[aria-label="${label}"]`,
      )!
    const suggestion = (title: string) =>
      Array.from(app.container.querySelectorAll('button')).find((button) =>
        button.textContent?.includes(title),
      )!

    expect(platformButton('Web').getAttribute('aria-checked')).toBe('true')

    await act(async () => {
      suggestion('Personal finance app').click()
    })
    expect(platformButton('Mobile').getAttribute('aria-checked')).toBe('true')

    await act(async () => {
      suggestion('Appointment booking').click()
    })
    expect(platformButton('Mobile').getAttribute('aria-checked')).toBe('true')

    await act(async () => {
      suggestion('Photography marketplace').click()
    })
    expect(platformButton('Web').getAttribute('aria-checked')).toBe('true')

    await act(async () => {
      platformButton('Mobile').click()
    })
    expect(platformButton('Mobile').getAttribute('aria-checked')).toBe('true')

    const heroTextarea = heroForm.querySelector('textarea')!
    await act(async () => {
      heroTextarea.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    })
    await act(async () => {
      vi.advanceTimersByTime(220)
    })
    expect(readPendingIdeaDraft()?.platform).toBe('mobile')
  })

  it('renders four CUI-style prompt suggestion cards and inserts the complete brief without submitting', async () => {
    const app = await mountLanding()
    cleanups.push(app.unmount)

    const group = app.container.querySelector('[aria-label="Example app ideas"]')!
    expect(group.getAttribute('role')).toBe('group')

    const cards = Array.from(group.querySelectorAll('button'))
    expect(cards).toHaveLength(4)

    for (const suggestion of HERO_SUGGESTIONS) {
      const card = cards.find((candidate) => candidate.textContent?.includes(suggestion.title))
      expect(card, `Missing card ${suggestion.id}`).toBeTruthy()
      expect(card!.textContent).toContain(suggestion.description)
      expect(card!.textContent).not.toContain(suggestion.prompt)
      expect(suggestion.prompt.length).toBeLessThanOrEqual(1200)
    }

    const heroForm = app.container.querySelector(
      '[data-testid="hero-idea-composer"]',
    ) as HTMLFormElement
    const heroTextarea = heroForm.querySelector('textarea')!
    const heroSubmit = heroForm.querySelector('button[type="submit"]') as HTMLButtonElement
    const closingTextarea = app.container.querySelector(
      '[data-testid="closing-idea-composer"] textarea',
    ) as HTMLTextAreaElement

    const target = HERO_SUGGESTIONS[0]
    const targetCard = cards.find((card) => card.textContent?.includes(target.title))!
    expect(targetCard.getAttribute('aria-pressed')).toBe('false')

    await act(async () => {
      targetCard.click()
    })

    expect(heroTextarea.value).toBe(target.prompt)
    expect(heroTextarea.value.length).toBeLessThanOrEqual(heroTextarea.maxLength)
    expect(heroTextarea.maxLength).toBe(1200)
    expect(document.activeElement).toBe(heroTextarea)
    expect(targetCard.getAttribute('aria-pressed')).toBe('true')
    expect(targetCard.className).toContain('border-[var(--accent)]')
    expect(targetCard.className).toContain('bg-surface')
    expect(targetCard.className).not.toContain('bg-accent-subtle')
    expect(targetCard.className).toContain('transition-colors')
    const selectedIcon = targetCard.querySelector('svg')
    const selectedTitle = Array.from(targetCard.querySelectorAll('span')).find(
      (span) => span.textContent === target.title,
    )
    expect(selectedIcon?.getAttribute('class') ?? '').toContain('text-foreground-secondary')
    expect(selectedIcon?.getAttribute('class') ?? '').not.toContain('text-accent-text')
    expect(selectedTitle?.className).toContain('text-foreground')
    expect(selectedTitle?.className).not.toContain('text-accent-text')
    expect(heroSubmit.disabled).toBe(false)
    expect(app.router.state.location.pathname).toBe('/')
    expect(readPendingIdeaDraft()).toBeNull()
    expect(closingTextarea.value).toBe('')

    await act(async () => {
      setReactTextareaValue(heroTextarea, `${target.prompt} Extra constraint.`)
    })
    expect(targetCard.getAttribute('aria-pressed')).toBe('false')
    expect(targetCard.className).toContain('border-border')
    expect(targetCard.className).not.toContain('border-[var(--accent)]')
    expect(heroTextarea.value).toContain('Extra constraint.')
  })

  it('grows the composer up to a capped height and focuses the textarea from its surface', async () => {
    const app = await mountLanding()
    cleanups.push(app.unmount)

    const heroForm = app.container.querySelector(
      '[data-testid="hero-idea-composer"]',
    ) as HTMLFormElement
    const heroTextarea = heroForm.querySelector('textarea')!
    const composerFooter = heroForm.querySelector('button[type="submit"]')!.parentElement!

    Object.defineProperty(heroTextarea, 'scrollHeight', {
      configurable: true,
      get: () => 120,
    })
    await act(async () => {
      setReactTextareaValue(heroTextarea, 'One\nTwo\nThree\nFour\nFive')
    })
    expect(heroTextarea.style.height).toBe('124px')
    expect(heroTextarea.style.overflowY).toBe('hidden')

    Object.defineProperty(heroTextarea, 'scrollHeight', {
      configurable: true,
      get: () => 1000,
    })
    await act(async () => {
      setReactTextareaValue(heroTextarea, 'A longer prompt that exceeds the cap')
    })
    expect(heroTextarea.style.height).toBe('280px')
    expect(heroTextarea.style.overflowY).toBe('auto')

    heroTextarea.blur()
    await act(async () => {
      composerFooter.click()
    })
    expect(document.activeElement).toBe(heroTextarea)
  })

  it('gives the closing CTA the hero composer treatment without sharing its input', async () => {
    vi.useFakeTimers()
    const app = await mountLanding()
    cleanups.push(app.unmount)

    const heroForm = app.container.querySelector(
      '[data-testid="hero-idea-composer"]',
    ) as HTMLFormElement
    const closingForm = app.container.querySelector(
      '[data-testid="closing-idea-composer"]',
    ) as HTMLFormElement
    const heroTextarea = heroForm.querySelector('textarea')!
    const closingTextarea = closingForm.querySelector('textarea')!
    const closingPlaceholder = () =>
      closingForm.querySelector('[data-testid="composer-typing-placeholder"]')

    expect(closingForm.closest('section')?.textContent).toContain(
      'You will get a feature breakdown first. The Spec and tasks follow once you confirm it.',
    )

    // Same animated typing placeholder and same perimeter light as the hero.
    expect(closingPlaceholder()).not.toBeNull()
    expect(closingTextarea.placeholder).toBe('')
    expect(closingForm.querySelectorAll('[data-testid="composer-perimeter"] canvas')).toHaveLength(
      1,
    )
    expect(closingTextarea.getAttribute('aria-label')).toBe('Describe another app idea')

    // Focusing the empty composer keeps the animation running.
    await act(async () => {
      closingTextarea.focus()
    })
    expect(closingPlaceholder()).not.toBeNull()
    expect(closingTextarea.placeholder).toBe('')
    await act(async () => {
      vi.advanceTimersByTime(135)
    })
    expect((closingPlaceholder()?.textContent ?? '').length).toBeGreaterThan(0)

    // Typing hides it, clearing restores it, and the hero stays independent.
    await act(async () => {
      setReactTextareaValue(closingTextarea, 'Meal planner')
    })
    expect(closingPlaceholder()).toBeNull()
    expect(closingTextarea.placeholder).toBe('Describe the app you want to build...')
    expect(closingTextarea.value).toBe('Meal planner')
    expect(heroTextarea.value).toBe('')
    expect(heroForm.querySelector('[data-testid="composer-typing-placeholder"]')).not.toBeNull()

    await act(async () => {
      setReactTextareaValue(closingTextarea, '')
    })
    expect(closingPlaceholder()).not.toBeNull()
    expect(closingTextarea.placeholder).toBe('')

    // The closing band has no pause, resume, or replay control: only the submit.
    const closingSection = closingForm.closest('section')!
    const controls = Array.from(closingSection.querySelectorAll('button'))
    expect(controls).toHaveLength(1)
    expect(controls[0]?.getAttribute('aria-label')).toBe('Submit app idea')
    expect(closingSection.textContent).not.toContain('Pause')
    expect(closingSection.textContent).not.toContain('Resume')
  })

  it('keeps the typing placeholder running across focus and blur until input exists', async () => {
    vi.useFakeTimers()
    const app = await mountLanding()
    cleanups.push(app.unmount)

    const heroForm = app.container.querySelector(
      '[data-testid="hero-idea-composer"]',
    ) as HTMLFormElement
    const heroTextarea = heroForm.querySelector('textarea')!
    // Scoped to the hero composer: the closing CTA runs its own placeholder.
    const typingPlaceholder = () =>
      heroForm.querySelector('[data-testid="composer-typing-placeholder"]')

    expect(typingPlaceholder()).not.toBeNull()
    expect(heroTextarea.placeholder).toBe('')

    await act(async () => {
      vi.advanceTimersByTime(180)
    })
    const beforeFocus = typingPlaceholder()?.textContent ?? ''
    expect(beforeFocus.length).toBeGreaterThan(0)

    await act(async () => {
      heroTextarea.focus()
    })
    expect(typingPlaceholder()).not.toBeNull()
    expect(heroTextarea.placeholder).toBe('')
    await act(async () => {
      vi.advanceTimersByTime(135)
    })
    const afterFocus = typingPlaceholder()?.textContent ?? ''
    expect(afterFocus.length).toBeGreaterThan(beforeFocus.length)

    await act(async () => {
      heroTextarea.blur()
    })
    expect(typingPlaceholder()).not.toBeNull()
    await act(async () => {
      vi.advanceTimersByTime(90)
    })
    expect((typingPlaceholder()?.textContent ?? '').length).toBeGreaterThan(afterFocus.length)

    await act(async () => {
      setReactTextareaValue(heroTextarea, 'Habit tracker')
    })
    expect(typingPlaceholder()).toBeNull()
    expect(heroTextarea.placeholder).toBe('Describe the app you want to build...')

    await act(async () => {
      setReactTextareaValue(heroTextarea, '')
    })
    expect(typingPlaceholder()).not.toBeNull()
  })

  it('prevents empty composer submit, handles Shift+Enter and IME guard, populates suggestions without auto-submit, and stores draft across /register navigation', async () => {
    vi.useFakeTimers()
    const app = await mountLanding()
    cleanups.push(app.unmount)

    const heroForm = app.container.querySelector(
      '[data-testid="hero-idea-composer"]',
    ) as HTMLFormElement
    const closingForm = app.container.querySelector(
      '[data-testid="closing-idea-composer"]',
    ) as HTMLFormElement
    const heroTextarea = heroForm.querySelector('textarea')!
    const heroSubmit = heroForm.querySelector('button[type="submit"]') as HTMLButtonElement
    const closingTextarea = closingForm.querySelector('textarea')!

    // The StarBorder light is a decorative overlay, not a replacement form control.
    expect(heroForm.querySelectorAll('[data-testid="composer-perimeter"] canvas')).toHaveLength(1)
    expect(heroForm.querySelector('.composer-perimeter-trace')).toBeNull()
    expect(heroForm.querySelector('[data-testid="composer-perimeter"] button')).toBeNull()

    // Disabled initially and on whitespace-only input
    expect(heroSubmit.disabled).toBe(true)
    await act(async () => {
      setReactTextareaValue(heroTextarea, '   \n  ')
    })
    expect(heroSubmit.disabled).toBe(true)
    expect(readPendingIdeaDraft()).toBeNull()

    // Clicking suggestion populates Hero without auto-submitting or affecting Closing composer
    const selectedSuggestion = HERO_SUGGESTIONS.find(
      (suggestion) => suggestion.id === 'personal-finance',
    )!
    const chip = Array.from(app.container.querySelectorAll('button')).find((button) =>
      button.textContent?.includes(selectedSuggestion.title),
    )!
    await act(async () => {
      chip.click()
    })
    expect(heroTextarea.value).toBe(selectedSuggestion.prompt)
    expect(closingTextarea.value).toBe('')
    expect(heroSubmit.disabled).toBe(false)
    expect(app.router.state.location.pathname).toBe('/')

    // Shift+Enter does NOT submit
    await act(async () => {
      heroTextarea.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true, bubbles: true }),
      )
    })
    expect(app.router.state.location.pathname).toBe('/')

    // IME composing Enter does NOT submit
    await act(async () => {
      const imeEvent = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })
      Object.defineProperty(imeEvent, 'isComposing', { value: true })
      heroTextarea.dispatchEvent(imeEvent)
    })
    expect(app.router.state.location.pathname).toBe('/')

    // Plain Enter submits, persists sessionStorage draft, navigates cleanly to /register with empty search
    await act(async () => {
      heroTextarea.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    })
    await act(async () => {
      vi.advanceTimersByTime(220)
    })

    const savedDraft = readPendingIdeaDraft()
    expect(savedDraft).not.toBeNull()
    expect(savedDraft?.idea).toBe(selectedSuggestion.prompt)
    expect(window.sessionStorage.getItem(PENDING_IDEA_STORAGE_KEY)).toContain(
      selectedSuggestion.prompt,
    )
    expect(app.router.state.location.pathname).toBe('/register')
    expect(app.router.state.location.searchStr).toBe('')
  })

  it('renders the recorded workspace walkthrough with poster, sources, and working controls', async () => {
    const app = await mountLanding()
    cleanups.push(app.unmount)

    const stage = app.container.querySelector('[data-testid="product-demo-stage"]')!
    const video = stage.querySelector(
      '[data-testid="workspace-walkthrough-video"]',
    ) as HTMLVideoElement

    expect(video).not.toBeNull()
    expect(video.getAttribute('poster')).toBe('/videos/workspace-walkthrough-poster.jpg')
    expect(video.muted).toBe(true)
    expect(video.loop).toBe(true)
    expect(video.getAttribute('playsinline')).not.toBeNull()

    const sources = Array.from(video.querySelectorAll('source')).map((source) =>
      source.getAttribute('src'),
    )
    expect(sources).toEqual([
      '/videos/workspace-walkthrough.webm',
      '/videos/workspace-walkthrough.mp4',
    ])

    // Play/pause and replay are real video controls, not decorative state.
    const playMock = vi.fn().mockResolvedValue(undefined)
    const pauseMock = vi.fn()
    Object.defineProperty(video, 'paused', { configurable: true, get: () => true })
    video.play = playMock
    video.pause = pauseMock

    const playButton = stage.querySelector(
      'button[aria-label="Play walkthrough"]',
    ) as HTMLButtonElement
    expect(playButton).not.toBeNull()
    await act(async () => {
      playButton.click()
    })
    expect(playMock).toHaveBeenCalled()

    const replayButton = stage.querySelector(
      'button[aria-label="Replay walkthrough"]',
    ) as HTMLButtonElement
    await act(async () => {
      replayButton.click()
    })
    expect(video.currentTime).toBe(0)
  })

  it('supports the problem–solution showcase, 6 Coding Agents, and the scattered Tech Stack artwork', async () => {
    vi.useFakeTimers()
    const app = await mountLanding()
    cleanups.push(app.unmount)

    // The problem–solution showcase replaces the old six-step workflow section
    // and sits immediately after the animated bento showcase.
    const problemSolution = app.container.querySelector(`#${LANDING_ANCHOR_IDS.howItWorks}`)!
    expect(problemSolution.textContent).toContain('Your idea is not an implementation plan.')
    expect(problemSolution.textContent).toContain('Direct prompting')
    expect(problemSolution.textContent).toContain('With Specenter')
    expect(problemSolution.textContent).toContain('I want to build a website.')
    expect(problemSolution.textContent).not.toContain('Choose your stack')

    // The showcase loops on its own: no pause, resume, or replay control.
    expect(problemSolution.querySelectorAll('button')).toHaveLength(0)
    expect(problemSolution.textContent).not.toContain('Pause')
    expect(problemSolution.textContent).not.toContain('Resume')

    const bento = app.container.querySelector(`#${LANDING_ANCHOR_IDS.taskCanvas}`)!
    expect(
      bento.compareDocumentPosition(problemSolution) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()

    // Coding agents all present
    const agentSection = app.container.querySelector('[aria-labelledby="agent-handoff-heading"]')!
    for (const agentName of [
      'Claude Code',
      'OpenAI Codex',
      'Cursor',
      'Google Antigravity',
      'OpenCode',
      'GitHub Copilot',
    ]) {
      expect(String(agentSection.textContent ?? '')).toContain(agentName)
    }

    // Tech stack: scattered brand marks around the centred copy, no category control
    const techSection = app.container.querySelector(`#${LANDING_ANCHOR_IDS.techStack}`)!
    expect(techSection.textContent).toContain('Plan with your preferred stack.')
    expect(techSection.textContent).toContain(
      'Choose your own technologies or start with a suggested stack.',
    )
    expect(techSection.querySelectorAll('[role="tab"]')).toHaveLength(0)
    expect(techSection.querySelectorAll('button')).toHaveLength(0)

    const tiles = Array.from(techSection.querySelectorAll('[data-testid^="tech-scatter-"]'))
    expect(tiles).toHaveLength(35)
    expect(techSection.querySelectorAll('[data-testid^="tech-scatter-compact-"]')).toHaveLength(11)

    const accessibleNames = tiles.map((tile) => tile.getAttribute('aria-label'))
    for (const name of ['React', 'TypeScript', 'Next.js', 'PostgreSQL', 'Flutter']) {
      expect(accessibleNames).toContain(name)
    }
    // Technology names live in the accessibility tree, never as labels under a tile.
    expect(techSection.textContent).not.toContain('TypeScript')
  })

  it('renders Pricing tiers without invented prices, FAQ accordion toggles, and preserves theme state', async () => {
    const app = await mountLanding()
    cleanups.push(app.unmount)

    // Pricing preview uses the shared Free/Starter/Pro/Max catalog
    expect(app.container.textContent).toContain('Free')
    expect(app.container.textContent).toContain('Starter')
    expect(app.container.textContent).toContain('Pro')
    expect(app.container.textContent).toContain('Max')
    expect(app.container.textContent).not.toContain('$19')
    expect(app.container.textContent).not.toContain('AI credits')
    expect(app.container.textContent).not.toContain('$—')

    const yearlyTab = Array.from(app.container.querySelectorAll('[role="tab"], button')).find(
      (b) => b.textContent?.trim() === 'Yearly',
    ) as HTMLElement
    await act(async () => {
      yearlyTab.click()
    })
    expect(app.container.textContent).toContain('Billed $10 yearly')
    expect(app.container.textContent).toContain('Billed $100 yearly')

    // FAQ accordion starts with all items collapsed; clicking a question opens it
    const faqSection = app.container.querySelector(`#${LANDING_ANCHOR_IDS.faq}`)!
    expect(faqSection.textContent).not.toContain('produces a feature breakdown')
    const q1Trigger = Array.from(faqSection.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('What is Specenter?'),
    )!
    await act(async () => {
      q1Trigger.click()
    })
    expect(faqSection.textContent).toContain('produces a feature breakdown')
    const q2Trigger = Array.from(faqSection.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Does Specenter generate source code?'),
    )!
    await act(async () => {
      q2Trigger.click()
    })
    expect(faqSection.textContent).toContain('focuses purely on planning artifacts')

    // Theme toggle switches root dark class cleanly while keeping Yearly selection
    const themeToggle = app.container.querySelector(
      'header button[aria-label*="Switch to"]',
    ) as HTMLButtonElement
    await act(async () => {
      themeToggle.click()
    })
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(app.container.textContent).toContain('Billed $10 yearly')
  })
})
