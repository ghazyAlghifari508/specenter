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
import { ContactPage } from '@/features/contact/contact-page'
import {
  getTopicHelperGuidance,
  parseContactTopicParam,
  validateContactForm,
  type ContactFormValues,
} from '@/features/contact/contact-schema'
import { THEME_STORAGE_KEY, ThemeProvider, useTheme } from '@/lib/theme'
import type { ContactSubmissionService } from '@/services/mock/contact'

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

interface MountedContactApp {
  container: HTMLDivElement
  router: ReturnType<typeof createTestRouter>
  unmount: () => Promise<void>
}

function createTestRouter(options?: {
  initialEntry?: string
  submitService?: ContactSubmissionService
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
    component: () => <div>Article placeholder</div>,
  })
  const changelogRoute = createRoute({
    getParentRoute: () => publicLayoutRoute,
    path: '/changelog',
    component: () => <div>Changelog placeholder</div>,
  })
  const contactRoute = createRoute({
    getParentRoute: () => publicLayoutRoute,
    path: '/contact',
    validateSearch: (search: Record<string, unknown>) => {
      const topic = parseContactTopicParam(search.topic)
      return topic ? { topic } : {}
    },
    component: function ContactRouteStub() {
      const { topic } = contactRoute.useSearch()
      const page = <ContactPage initialTopic={topic ?? ''} submitService={options?.submitService} />
      return options?.withThemeToggle ? <ThemeToggleHarness>{page}</ThemeToggleHarness> : page
    },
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
    history: createMemoryHistory({ initialEntries: [options?.initialEntry ?? '/contact'] }),
  })
}

async function mountContact(
  options?: Parameters<typeof createTestRouter>[0],
): Promise<MountedContactApp> {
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

async function flushMicrotasks() {
  await act(async () => {
    await Promise.resolve()
    await Promise.resolve()
  })
}

function setNativeInputValue(element: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const prototype =
    element instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype
  const descriptor = Object.getOwnPropertyDescriptor(prototype, 'value')
  descriptor?.set?.call(element, value)
  element.dispatchEvent(new Event('input', { bubbles: true }))
  element.dispatchEvent(new Event('change', { bubbles: true }))
}

function getButtonByText(container: HTMLElement, text: string): HTMLButtonElement {
  const btn = Array.from(container.querySelectorAll('button')).find(
    (el) => el.textContent?.trim() === text,
  )
  if (!btn) {
    throw new Error(`Button "${text}" not found`)
  }
  return btn
}

async function selectTopicOption(container: HTMLElement, optionLabel: string) {
  const trigger = container.querySelector(
    'button[aria-haspopup="listbox"]',
  ) as HTMLButtonElement | null
  if (!trigger) {
    throw new Error('Topic select trigger not found')
  }

  act(() => {
    trigger.click()
  })
  await flushMicrotasks()

  const option = Array.from(document.body.querySelectorAll('[role="option"]')).find(
    (el) => el.textContent?.trim() === optionLabel,
  ) as HTMLElement | null

  if (!option) {
    throw new Error(`Topic option "${optionLabel}" not found in listbox`)
  }

  act(() => {
    option.click()
  })
  await flushMicrotasks()
}

describe('F07 Contact page, schema validation, topic guidance, and mock submission', () => {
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

  it('validates schema inputs cleanly including whitespace trimming, invalid emails, and query param parsing', () => {
    expect(parseContactTopicParam('feedback')).toBe('feedback')
    expect(parseContactTopicParam('billing')).toBe('billing')
    expect(parseContactTopicParam('unknown')).toBe('')
    expect(parseContactTopicParam(undefined)).toBe('')

    const emptyResult = validateContactForm({
      name: '   ',
      email: 'alex@invalid',
      topic: '',
      subject: '  ',
      message: '',
    })

    expect(emptyResult.success).toBe(false)
    expect(emptyResult.errors).toEqual({
      name: 'Enter your name.',
      email: 'Enter a valid email address.',
      topic: 'Select a topic.',
      subject: 'Enter a subject.',
      message: 'Enter a message.',
    })

    const validValues: ContactFormValues = {
      name: 'Alex Morgan',
      email: 'alex@example.com',
      topic: 'technical',
      subject: 'Spec export question',
      message: 'Steps to reproduce...',
    }
    expect(validateContactForm(validValues)).toEqual({ success: true, errors: {} })

    expect(getTopicHelperGuidance('general')).toBeNull()
    expect(getTopicHelperGuidance('account')).toBeNull()
    expect(getTopicHelperGuidance('technical')?.kind).toBe('bullets')
    expect(getTopicHelperGuidance('billing')?.kind).toBe('note')
    expect(getTopicHelperGuidance('feedback')?.kind).toBe('note')
  })

  it('renders /contact inside PublicLayout with support options and footer Feedback link preselection', async () => {
    const app = await mountContact({ initialEntry: '/contact' })
    cleanups.push(app.unmount)

    expect(app.container.querySelectorAll('main')).toHaveLength(1)
    expect(app.container.querySelectorAll('footer')).toHaveLength(1)
    const siteHeaders = Array.from(app.container.querySelectorAll('header')).filter(
      (header) => !header.closest('main'),
    )
    expect(siteHeaders).toHaveLength(1)

    expect(app.container.querySelector('h1')?.textContent).toBe('Contact us')
    expect(app.container.querySelector('main header')?.className).not.toMatch(/\bborder-[tb]\b/)
    expect(app.container.textContent).toContain('Get help with Specenter or share your feedback.')
    expect(app.container.textContent).toContain('Help center')
    expect(app.container.textContent).toContain('Billing questions')
    expect(app.container.textContent).toContain('Product feedback')
    expect(app.container.textContent).not.toContain(
      'Do not include passwords, API keys, or payment card details.',
    )

    const browseArticlesLink = Array.from(app.container.querySelectorAll('a')).find((link) =>
      link.textContent?.includes('Browse articles'),
    )
    expect(browseArticlesLink?.getAttribute('href')).toBe('/help')

    // Footer Feedback link targets /contact?topic=feedback and clicking preselects Product feedback
    const footer = app.container.querySelector('footer')!
    const footerFeedbackLink = Array.from(footer.querySelectorAll('a')).find(
      (link) => link.textContent?.trim() === 'Feedback',
    )
    expect(footerFeedbackLink?.getAttribute('href')).toContain('/contact?topic=feedback')

    await act(async () => {
      footerFeedbackLink?.dispatchEvent(
        new MouseEvent('click', { bubbles: true, cancelable: true }),
      )
      await Promise.resolve()
    })
    await flushMicrotasks()

    const guidance = app.container.querySelector('[data-testid="contact-topic-guidance"]')
    expect(guidance?.textContent).toContain('Product feedback')
  })

  it('supports /contact?topic=feedback on initial load and Support Options clicks without clearing entered text', async () => {
    const app = await mountContact({ initialEntry: '/contact?topic=feedback' })
    cleanups.push(app.unmount)

    expect(
      app.container.querySelector('[data-testid="contact-topic-guidance"]')?.textContent,
    ).toContain(
      'Share what you were trying to accomplish and where the workflow felt unclear or slow.',
    )

    const nameInput = app.container.querySelector('input[name="name"]') as HTMLInputElement
    const emailInput = app.container.querySelector('input[name="email"]') as HTMLInputElement
    const subjectInput = app.container.querySelector('input[name="subject"]') as HTMLInputElement
    const messageInput = app.container.querySelector(
      'textarea[name="message"]',
    ) as HTMLTextAreaElement

    act(() => {
      setNativeInputValue(nameInput, 'Alex Morgan')
      setNativeInputValue(emailInput, 'alex@example.com')
      setNativeInputValue(subjectInput, 'Billing clarity')
      setNativeInputValue(messageInput, 'Need invoice details')
    })

    act(() => {
      getButtonByText(app.container, 'Select billing support').click()
    })

    expect(
      app.container.querySelector('[data-testid="contact-topic-guidance"]')?.textContent,
    ).toContain('Include your workspace name or plan context without sharing payment card details.')
    expect(nameInput.value).toBe('Alex Morgan')
    expect(emailInput.value).toBe('alex@example.com')
    expect(subjectInput.value).toBe('Billing clarity')
    expect(messageInput.value).toBe('Need invoice details')

    // Switch via Select to Technical issue -> shows bullet guidance & preserves values
    await selectTopicOption(app.container, 'Technical issue')
    const technicalGuidance = app.container.querySelector('[data-testid="contact-topic-guidance"]')
    expect(technicalGuidance?.textContent).toContain('What happened')
    expect(technicalGuidance?.textContent).toContain('What you expected to happen')
    expect(technicalGuidance?.textContent).toContain('Steps to reproduce')
    expect(nameInput.value).toBe('Alex Morgan')

    // Switch via Select to General question -> removes extra helper box & preserves values
    await selectTopicOption(app.container, 'General question')
    expect(app.container.querySelector('[data-testid="contact-topic-guidance"]')).toBeNull()
    expect(subjectInput.value).toBe('Billing clarity')
  })

  it('prevents invalid submission, focuses the first invalid field, handles submitting/error/retry/success, and resets cleanly', async () => {
    let resolveSecondAttempt!: (result: { ok: true }) => void
    const mockSubmitService = vi
      .fn<ContactSubmissionService>()
      .mockResolvedValueOnce({ ok: false, reason: 'submission-failed' })
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveSecondAttempt = resolve
          }),
      )

    const app = await mountContact({
      initialEntry: '/contact',
      submitService: mockSubmitService,
    })
    cleanups.push(app.unmount)

    const form = app.container.querySelector('form')!
    act(() => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })

    expect(mockSubmitService).not.toHaveBeenCalled()
    expect(app.container.textContent).toContain('Enter your name.')
    expect(app.container.textContent).toContain('Enter a valid email address.')
    expect(app.container.textContent).toContain('Select a topic.')
    expect(app.container.textContent).toContain('Enter a subject.')
    expect(app.container.textContent).toContain('Enter a message.')

    const nameInput = app.container.querySelector('input[name="name"]') as HTMLInputElement
    const emailInput = app.container.querySelector('input[name="email"]') as HTMLInputElement
    const subjectInput = app.container.querySelector('input[name="subject"]') as HTMLInputElement
    const messageInput = app.container.querySelector(
      'textarea[name="message"]',
    ) as HTMLTextAreaElement
    expect(document.activeElement).toBe(nameInput)

    // Enter valid fields + bad email first -> blocks submission & focuses Email address
    act(() => {
      setNativeInputValue(nameInput, '  Alex Morgan  ')
      setNativeInputValue(emailInput, 'alex@invalid')
      setNativeInputValue(subjectInput, '  Export question  ')
      setNativeInputValue(messageInput, '  How does task export handle links?  ')
      getButtonByText(app.container, 'Share feedback').click()
    })

    act(() => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    expect(mockSubmitService).not.toHaveBeenCalled()
    expect(app.container.textContent).toContain('Enter a valid email address.')
    expect(document.activeElement).toBe(emailInput)

    // Fix email -> first submit triggers controlled failure preserving all values
    act(() => {
      setNativeInputValue(emailInput, 'alex@example.com')
    })

    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
      await Promise.resolve()
    })

    expect(mockSubmitService).toHaveBeenCalledTimes(1)
    expect(mockSubmitService).toHaveBeenCalledWith({
      name: 'Alex Morgan',
      email: 'alex@example.com',
      topic: 'feedback',
      subject: 'Export question',
      message: 'How does task export handle links?',
    })

    const errorBanner = app.container.querySelector('[data-testid="contact-submission-error"]')
    expect(errorBanner?.textContent).toContain("Your message couldn't be sent. Please try again.")
    expect(nameInput.value).toBe('  Alex Morgan  ')
    expect(emailInput.value).toBe('alex@example.com')
    expect(subjectInput.value).toBe('  Export question  ')
    expect(messageInput.value).toBe('  How does task export handle links?  ')

    // Retry submission -> enters Sending... disabled state and guards duplicate submit
    act(() => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    expect(app.container.textContent).toContain('Sending...')
    const submittingBtn = getButtonByText(app.container, 'Sending...')
    expect(submittingBtn.disabled).toBe(true)

    act(() => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    expect(mockSubmitService).toHaveBeenCalledTimes(2)

    await act(async () => {
      resolveSecondAttempt({ ok: true })
      await Promise.resolve()
    })

    const successPanel = app.container.querySelector('[data-testid="contact-success-state"]')
    expect(successPanel?.textContent).toContain('Message sent')
    expect(successPanel?.textContent).toContain('Thank you for getting in touch.')

    const backToHelp = Array.from(successPanel!.querySelectorAll('a')).find((link) =>
      link.textContent?.includes('Back to help center'),
    )
    expect(backToHelp?.getAttribute('href')).toBe('/help')

    // Reset via Send another message -> clears all inputs and errors
    act(() => {
      getButtonByText(app.container, 'Send another message').click()
    })

    const resetName = app.container.querySelector('input[name="name"]') as HTMLInputElement
    const resetEmail = app.container.querySelector('input[name="email"]') as HTMLInputElement
    const resetSubject = app.container.querySelector('input[name="subject"]') as HTMLInputElement
    const resetMessage = app.container.querySelector(
      'textarea[name="message"]',
    ) as HTMLTextAreaElement
    expect(resetName.value).toBe('')
    expect(resetEmail.value).toBe('')
    expect(resetSubject.value).toBe('')
    expect(resetMessage.value).toBe('')
    expect(app.container.querySelector('[data-testid="contact-topic-guidance"]')).toBeNull()
    expect(app.container.textContent).not.toContain('Enter your name.')
  })

  it('preserves entered Contact form values across Light/Dark theme toggle', async () => {
    const app = await mountContact({ initialEntry: '/contact', withThemeToggle: true })
    cleanups.push(app.unmount)

    const nameInput = app.container.querySelector('input[name="name"]') as HTMLInputElement
    const messageInput = app.container.querySelector(
      'textarea[name="message"]',
    ) as HTMLTextAreaElement
    act(() => {
      setNativeInputValue(nameInput, 'Theme User')
      setNativeInputValue(messageInput, 'Keeping text across theme switches')
    })

    act(() => {
      const toggle = app.container.querySelector(
        '[data-testid="toggle-theme-btn"]',
      ) as HTMLButtonElement
      toggle.click()
    })

    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(nameInput.value).toBe('Theme User')
    expect(messageInput.value).toBe('Keeping text across theme switches')
  })
})
