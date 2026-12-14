// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  Outlet,
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  type AnyRouter,
} from '@tanstack/react-router'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AccountDropdown } from '@/components/layout/user/account-dropdown'
import { SettingsLayout } from '@/components/layout/settings/settings-layout'
import { ToastProvider } from '@/components/ui/toast'
import { AccountSettingsPage } from '@/features/account-settings/components/account-settings-page'
import {
  createActiveSubscriptionFixture,
  writeMockAccountSubscription,
} from '@/features/account-settings/domain/subscription'
import { THEME_STORAGE_KEY, ThemeProvider } from '@/lib/theme'
import type { AccountProfile } from '@/schemas/account'
import { AccountUnavailableError, type AccountService } from '@/services/account'
import { createMockAccountService } from '@/services/mock/account'
import { MOCK_PROJECTS_STORAGE_KEY, seedMockProjectLibrary } from '@/services/mock/projects'
import { loadPersistedSession } from '@/services/mock/session-storage'
import { useMockSessionStore } from '@/stores/mock-session'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const GOOGLE_USER = {
  id: 'mock-user-google-01',
  displayName: 'Jordan Lee',
  email: 'jordan.lee@example.com',
  provider: 'google' as const,
  avatar: null,
  providerAccountId: 'google-mock-user-google-01',
  providerUsername: null,
}

const ONE_PIXEL_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

const SECOND_USER = {
  id: 'mock-user-github-01',
  displayName: 'Alex Rivera',
  email: 'alex.rivera@example.com',
  provider: 'github' as const,
  avatar: null,
  providerAccountId: 'github-mock-user-github-01',
  providerUsername: 'alex.rivera',
}

interface MountedAccount {
  container: HTMLElement
  router: AnyRouter
  root: Root
  unmount: () => Promise<void>
}

let mounted: MountedAccount | null = null

function createAccountTestRouter({
  initialEntry = '/settings/account',
  accountService = createMockAccountService(),
}: {
  initialEntry?: string
  accountService?: AccountService
} = {}) {
  const rootRoute = createRootRoute({
    component: () => (
      <ThemeProvider>
        <ToastProvider>
          <Outlet />
        </ToastProvider>
      </ThemeProvider>
    ),
  })

  const settingsLayoutRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/settings',
    component: () => (
      <SettingsLayout>
        <Outlet />
      </SettingsLayout>
    ),
  })

  const accountRoute = createRoute({
    getParentRoute: () => settingsLayoutRoute,
    path: '/account',
    component: () => <AccountSettingsPage accountService={accountService} />,
  })

  const billingRoute = createRoute({
    getParentRoute: () => settingsLayoutRoute,
    path: '/billing',
    component: () => <div>Billing content</div>,
  })

  const appRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/app',
    component: () => (
      <div>
        <p>Project library</p>
        <AccountDropdown />
      </div>
    ),
  })

  const loginRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/login',
    component: () => <div>Login destination</div>,
  })

  const routeTree = rootRoute.addChildren([
    settingsLayoutRoute.addChildren([accountRoute, billingRoute]),
    appRoute,
    loginRoute,
  ])

  return createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [initialEntry] }),
  })
}

async function flushUi(rounds = 8) {
  for (let index = 0; index < rounds; index += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
  }
}

async function mountAccount(
  options: {
    initialEntry?: string
    accountService?: AccountService
  } = {},
): Promise<MountedAccount> {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  })
  const router = createAccountTestRouter(options)

  await act(async () => {
    await router.load()
    root.render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    )
  })
  await flushUi()

  mounted = {
    container,
    router,
    root,
    unmount: async () => {
      await act(async () => {
        root.unmount()
      })
      container.remove()
      mounted = null
    },
  }
  return mounted
}

function findButton(text: string, root: ParentNode = document.body): HTMLButtonElement | null {
  return (
    Array.from(root.querySelectorAll('button')).find(
      (button) => button.textContent?.trim() === text,
    ) ?? null
  )
}

async function click(element: Element | null) {
  if (!element) {
    throw new Error('Expected element to click')
  }
  await act(async () => {
    ;(element as HTMLElement).click()
  })
  await flushUi()
}

function setInputValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
  setter?.call(input, value)
  input.dispatchEvent(new Event('input', { bubbles: true }))
}

function nameInput(): HTMLInputElement {
  const input = document.body.querySelector('input[autocomplete="name"]')
  if (!(input instanceof HTMLInputElement)) {
    throw new Error('Name input missing')
  }
  return input
}

async function chooseFile(file: File) {
  const fileInput = document.body.querySelector('input[type="file"]')
  if (!(fileInput instanceof HTMLInputElement)) {
    throw new Error('File input missing')
  }
  Object.defineProperty(fileInput, 'files', { value: [file], configurable: true })
  await act(async () => {
    fileInput.dispatchEvent(new Event('change', { bubbles: true }))
  })
  await flushUi()
}

function installCanvasAndBitmapMocks() {
  const fakeContext = {
    imageSmoothingEnabled: false,
    imageSmoothingQuality: 'low',
    drawImage: vi.fn(),
  }
  const fakeCanvas = {
    width: 0,
    height: 0,
    getContext: () => fakeContext,
    toDataURL: () => ONE_PIXEL_PNG,
  }
  const originalCreateElement = document.createElement.bind(document)
  vi.spyOn(document, 'createElement').mockImplementation(((
    tagName: string,
    options?: ElementCreationOptions,
  ) => {
    if (tagName === 'canvas') {
      return fakeCanvas as unknown as HTMLElement
    }
    return originalCreateElement(tagName, options)
  }) as typeof document.createElement)
  vi.stubGlobal(
    'createImageBitmap',
    vi.fn(async () => ({ width: 400, height: 200, close: vi.fn() })),
  )
}

function dialog(): HTMLElement {
  const element = document.body.querySelector('[role="dialog"]')
  if (!(element instanceof HTMLElement)) {
    throw new Error('Dialog missing')
  }
  return element
}

beforeEach(() => {
  vi.restoreAllMocks()
  useMockSessionStore.getState().resetForTests(true)
  window.localStorage.clear()
  window.sessionStorage.clear()
  document.documentElement.classList.remove('dark')
  useMockSessionStore.getState().signInMock({ ...GOOGLE_USER }, { onboardingStatus: 'completed' })
})

afterEach(async () => {
  if (mounted) {
    await mounted.unmount()
  }
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

describe('F18 account settings page', () => {
  it('renders the current profile, read-only provider email, and route-derived settings navigation', async () => {
    await mountAccount()

    expect(document.body.textContent).toContain('Manage your profile and sign-in information.')
    expect(document.body.textContent).toContain('jordan.lee@example.com')
    expect(document.body.textContent).toContain('Google')
    expect(document.body.textContent).toContain('Delete account')
    expect(document.body.textContent).not.toContain('Connected')

    expect(document.body.querySelector('input[autocomplete="email"]')).toBeNull()
    expect(nameInput().value).toBe('Jordan Lee')

    const accountNav = document.body.querySelector('a[href="/settings/account"]')
    expect(accountNav?.getAttribute('aria-current')).toBe('page')

    const saveButton = findButton('Save changes')
    expect(saveButton?.disabled).toBe(true)
  })

  it('renders the GitHub provider variant from the same canonical account model', async () => {
    useMockSessionStore.getState().resetForTests(true)
    window.localStorage.clear()
    useMockSessionStore.getState().signInMock({ ...SECOND_USER }, { onboardingStatus: 'completed' })

    await mountAccount()

    const signInSection = document.body.querySelector(
      'section[aria-labelledby="sign-in-methods-heading"]',
    )
    expect(signInSection?.textContent).toContain('GitHub')
    expect(signInSection?.textContent).toContain('alex.rivera')
    expect(signInSection?.textContent).toContain(SECOND_USER.email)
    expect(signInSection?.textContent).not.toContain('jordan.lee@example.com')
    expect(document.body.querySelector('input[autocomplete="email"]')).toBeNull()
  })

  it('opens Account Settings from the shared account dropdown', async () => {
    await mountAccount({ initialEntry: '/app' })

    const trigger = document.body.querySelector('button[aria-label="Account menu for Jordan Lee"]')
    await click(trigger)

    const accountMenuItem = Array.from(document.body.querySelectorAll('[role="menuitem"]')).find(
      (item) => item.textContent?.includes('Account settings'),
    )
    await click(accountMenuItem ?? null)

    expect(mounted?.router.state.location.pathname).toBe('/settings/account')
    expect(nameInput().value).toBe('Jordan Lee')
  })

  it('does not warn when leaving an unchanged form', async () => {
    await mountAccount()

    await click(document.body.querySelector('a[aria-label="Back to projects"]'))

    expect(mounted?.router.state.location.pathname).toBe('/app')
    expect(document.body.textContent).not.toContain('Unsaved changes')
  })

  it('stages a local photo through preview, apply, save, and removal', async () => {
    installCanvasAndBitmapMocks()
    await mountAccount()

    const imageFile = new File([new Uint8Array(PNG_SIGNATURE)], 'avatar.png', {
      type: 'image/png',
    })

    await chooseFile(imageFile)
    expect(document.body.textContent).toContain('avatar.png')
    expect(document.body.textContent).toContain('Ready to apply')
    expect(useMockSessionStore.getState().user?.avatar ?? null).toBeNull()
    expect(findButton('Save changes')?.disabled).toBe(true)

    await click(findButton('Cancel'))
    expect(document.body.textContent).not.toContain('Ready to apply')
    expect(findButton('Save changes')?.disabled).toBe(true)

    await chooseFile(imageFile)
    await click(findButton('Apply photo'))
    expect(findButton('Save changes')?.disabled).toBe(false)
    expect(useMockSessionStore.getState().user?.avatar ?? null).toBeNull()

    await click(findButton('Save changes'))
    expect(useMockSessionStore.getState().user?.avatar?.dataUrl).toBe(ONE_PIXEL_PNG)
    const persisted = loadPersistedSession()
    expect(persisted.status === 'ok' ? persisted.session.user?.avatar?.dataUrl : null).toBe(
      ONE_PIXEL_PNG,
    )
    expect(findButton('Remove')).not.toBeNull()

    await click(findButton('Remove'))
    expect(findButton('Save changes')?.disabled).toBe(false)
    await click(findButton('Save changes'))
    expect(useMockSessionStore.getState().user?.avatar ?? null).toBeNull()
    expect(document.body.textContent).toContain('JL')
  })

  it('enables Save only for meaningful valid changes and rejects whitespace-only names', async () => {
    await mountAccount()

    await act(async () => {
      setInputValue(nameInput(), 'Jordan Lee Updated')
    })
    await flushUi()

    expect(findButton('Save changes')?.disabled).toBe(false)

    await act(async () => {
      setInputValue(nameInput(), '   ')
    })
    await flushUi()

    expect(document.body.textContent).toContain('Enter your name.')
    expect(findButton('Save changes')?.disabled).toBe(true)

    await act(async () => {
      setInputValue(nameInput(), '  Jordan Lee  ')
    })
    await flushUi()

    expect(findButton('Save changes')?.disabled).toBe(true)
    expect(document.body.textContent).not.toContain('Enter your name.')
  })

  it('commits a Unicode name, updates the shared account dropdown, and preserves provider identity', async () => {
    await mountAccount()

    await act(async () => {
      setInputValue(nameInput(), 'Zoë 李')
    })
    await flushUi()
    await click(findButton('Save changes'))

    expect(useMockSessionStore.getState().user?.displayName).toBe('Zoë 李')
    expect(useMockSessionStore.getState().user?.email).toBe(GOOGLE_USER.email)
    expect(useMockSessionStore.getState().user?.provider).toBe('google')
    expect(loadPersistedSession().status).toBe('ok')
    expect(document.body.textContent).toContain('Profile updated')
    expect(findButton('Save changes')?.disabled).toBe(true)

    await click(document.body.querySelector('a[aria-label="Back to projects"]'))

    expect(mounted?.router.state.location.pathname).toBe('/app')
    expect(document.body.querySelector('[aria-label="Account menu for Zoë 李"]')).toBeInstanceOf(
      HTMLElement,
    )
    expect(document.body.textContent).toContain('Zoë 李')
    expect(document.body.textContent).not.toContain('Jordan Lee')
  })

  it('preserves the draft and does not report success when persistence fails', async () => {
    await mountAccount({ accountService: createMockAccountService({ updateOutcome: 'failure' }) })

    await act(async () => {
      setInputValue(nameInput(), 'Jordan Draft')
    })
    await flushUi()
    await click(findButton('Save changes'))

    expect(document.body.textContent).toContain("Couldn't update your profile.")
    expect(nameInput().value).toBe('Jordan Draft')
    expect(useMockSessionStore.getState().user?.displayName).toBe('Jordan Lee')
    expect(findButton('Save changes')?.disabled).toBe(false)
  })

  it('rejects an unsupported local photo without touching the committed avatar', async () => {
    await mountAccount()
    const fileInput = document.body.querySelector('input[type="file"]')
    if (!(fileInput instanceof HTMLInputElement)) {
      throw new Error('File input missing')
    }

    const file = new File(['hello'], 'notes.txt', { type: 'text/plain' })
    Object.defineProperty(fileInput, 'files', { value: [file], configurable: true })

    await act(async () => {
      fileInput.dispatchEvent(new Event('change', { bubbles: true }))
    })
    await flushUi()

    expect(document.body.textContent).toContain(
      'Unsupported file type. Choose a JPG, PNG, or WebP image.',
    )
    expect(document.body.textContent).toContain('Previous photo kept')
    expect(useMockSessionStore.getState().user?.avatar ?? null).toBeNull()
    expect(findButton('Save changes')?.disabled).toBe(true)
  })

  it('guards dirty navigation and resumes the intended destination after discard', async () => {
    seedMockProjectLibrary({ ownerId: GOOGLE_USER.id })
    const projectRaw = window.localStorage.getItem(MOCK_PROJECTS_STORAGE_KEY)
    await mountAccount()

    await act(async () => {
      setInputValue(nameInput(), 'Jordan Changed')
    })
    await flushUi()

    await click(document.body.querySelector('a[aria-label="Back to projects"]'))
    expect(document.body.textContent).toContain('Unsaved changes')
    expect(mounted?.router.state.location.pathname).toBe('/settings/account')

    await click(findButton('Keep editing'))
    expect(document.body.textContent).not.toContain('Unsaved changes')
    expect(nameInput().value).toBe('Jordan Changed')

    await click(document.body.querySelector('a[aria-label="Back to projects"]'))
    await click(findButton('Discard changes'))

    expect(mounted?.router.state.location.pathname).toBe('/app')
    expect(useMockSessionStore.getState().user?.displayName).toBe('Jordan Lee')
    expect(window.localStorage.getItem(MOCK_PROJECTS_STORAGE_KEY)).toBe(projectRaw)
  })

  it('keeps the profile draft across an appearance change', async () => {
    await mountAccount()

    await act(async () => {
      setInputValue(nameInput(), 'Jordan Theme Draft')
    })
    await flushUi()

    await act(async () => {
      window.localStorage.setItem(THEME_STORAGE_KEY, 'dark')
      window.dispatchEvent(
        new StorageEvent('storage', { key: THEME_STORAGE_KEY, newValue: 'dark' }),
      )
    })
    await flushUi()

    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(nameInput().value).toBe('Jordan Theme Draft')
    expect(useMockSessionStore.getState().user?.displayName).toBe('Jordan Lee')
  })
})

describe('F18 account recovery states', () => {
  it('preserves the Settings shell while account data is loading', async () => {
    const pendingService: AccountService = {
      getProfile: () =>
        new Promise<AccountProfile>(() => {
          // Intentionally never resolves for this state test.
        }),
      updateProfile: async () => {
        throw new Error('unused')
      },
      deleteAccount: async () => {
        throw new Error('unused')
      },
    }

    await mountAccount({ accountService: pendingService })

    expect(document.body.querySelector('[aria-label="Specenter"]')).not.toBeNull()
    expect(document.body.textContent).toContain('Plan & billing')
    expect(document.body.textContent).toContain('Loading account information.')
  })

  it('shows the unavailable state and invokes a real retrieval on Try again', async () => {
    const service = createMockAccountService()
    const originalGetProfile = service.getProfile
    let readCount = 0
    const flakyService: AccountService = {
      ...service,
      getProfile: async (request) => {
        readCount += 1
        if (readCount === 1) {
          throw new AccountUnavailableError('unavailable')
        }
        return originalGetProfile(request)
      },
    }

    await mountAccount({ accountService: flakyService })

    expect(document.body.textContent).toContain("Couldn't load your account.")
    expect(document.body.textContent).toContain('Check your connection')

    await click(findButton('Try again'))

    expect(readCount).toBeGreaterThanOrEqual(2)
    expect(nameInput().value).toBe('Jordan Lee')
  })
})

describe('F18 account deletion experience', () => {
  it('opens a fresh confirmation, validates DELETE, and cancels without deleting', async () => {
    await mountAccount()

    await click(findButton('Delete account'))
    expect(document.body.textContent).toContain('Delete your account?')
    expect(dialog().textContent).toContain('local Specenter prototype account')
    expect(dialog().textContent).toContain('sign-in account is not affected')
    const confirmation = dialog().querySelector('#delete-account-confirmation')
    expect(confirmation).toBeInstanceOf(HTMLInputElement)
    expect((confirmation as HTMLInputElement).value).toBe('')
    expect(findButton('Delete account', dialog())?.disabled).toBe(true)

    await act(async () => {
      setInputValue(confirmation as HTMLInputElement, 'DELET')
    })
    await flushUi()
    expect(findButton('Delete account', dialog())?.disabled).toBe(true)
    expect(dialog().textContent).toContain('Type DELETE to confirm.')

    await act(async () => {
      setInputValue(confirmation as HTMLInputElement, 'DELETE')
    })
    await flushUi()
    expect(findButton('Delete account', dialog())?.disabled).toBe(false)

    await click(findButton('Cancel', dialog()))
    expect(loadPersistedSession().status).toBe('ok')
    expect(useMockSessionStore.getState().user?.id).toBe(GOOGLE_USER.id)

    await click(findButton('Delete account'))
    const reopened = dialog().querySelector('#delete-account-confirmation')
    expect((reopened as HTMLInputElement).value).toBe('')
    expect(findButton('Delete account', dialog())?.disabled).toBe(true)
  })

  it('shows the active-subscription notice only from typed metadata and does not bypass confirmation', async () => {
    writeMockAccountSubscription(createActiveSubscriptionFixture(GOOGLE_USER.id, 'pro'))
    await mountAccount()

    await click(findButton('Delete account'))

    expect(document.body.textContent).toContain('You currently have an active subscription.')
    expect(document.body.textContent).toContain('Review your subscription status in Plan & billing')
    expect(dialog().querySelector('#delete-account-confirmation')).toBeNull()

    await click(findButton('Continue', dialog()))
    const confirmation = dialog().querySelector('#delete-account-confirmation')
    expect(confirmation).toBeInstanceOf(HTMLInputElement)
    expect(findButton('Delete account', dialog())?.disabled).toBe(true)
  })

  it('navigates the subscription notice to the shared Plan & billing destination', async () => {
    writeMockAccountSubscription(createActiveSubscriptionFixture(GOOGLE_USER.id, 'max'))
    await mountAccount()

    await click(findButton('Delete account'))
    const manageButton = Array.from(dialog().querySelectorAll('button')).find((button) =>
      button.textContent?.includes('Manage in Plan & billing'),
    )
    await click(manageButton ?? null)

    expect(mounted?.router.state.location.pathname).toBe('/settings/billing')
    expect(document.body.textContent).toContain('Billing content')
    expect(document.body.textContent).toContain('Settings')
    const billingNav = document.body.querySelector('a[href="/settings/billing"]')
    expect(billingNav?.getAttribute('aria-current')).toBe('page')
  })

  it('deletes only the intended mock account and navigates to the auth destination', async () => {
    seedMockProjectLibrary({ ownerId: GOOGLE_USER.id })
    seedMockProjectLibrary({ ownerId: SECOND_USER.id })
    await mountAccount()

    await click(findButton('Delete account'))
    const confirmation = dialog().querySelector('#delete-account-confirmation')
    await act(async () => {
      setInputValue(confirmation as HTMLInputElement, 'DELETE')
    })
    await flushUi()
    await click(findButton('Delete account', dialog()))

    expect(mounted?.router.state.location.pathname).toBe('/login')
    expect(useMockSessionStore.getState().user).toBeNull()
    expect(loadPersistedSession().status).toBe('missing')

    const envelope = JSON.parse(window.localStorage.getItem(MOCK_PROJECTS_STORAGE_KEY) ?? '{}') as {
      owners: Record<string, unknown>
    }
    expect(envelope.owners[GOOGLE_USER.id]).toBeUndefined()
    expect(envelope.owners[SECOND_USER.id]).toBeDefined()
    expect(document.body.textContent).toContain('Prototype account deleted')
  })

  it('shows the unchanged-data failure message and preserves the session', async () => {
    await mountAccount({ accountService: createMockAccountService({ deletionOutcome: 'failure' }) })

    await click(findButton('Delete account'))
    const confirmation = dialog().querySelector('#delete-account-confirmation')
    await act(async () => {
      setInputValue(confirmation as HTMLInputElement, 'DELETE')
    })
    await flushUi()
    await click(findButton('Delete account', dialog()))

    expect(document.body.textContent).toContain(
      "Couldn't delete your account. Your account and projects are unchanged.",
    )
    expect(loadPersistedSession().status).toBe('ok')
    expect(useMockSessionStore.getState().user?.id).toBe(GOOGLE_USER.id)
    expect(mounted?.router.state.location.pathname).toBe('/settings/account')
  })
})
