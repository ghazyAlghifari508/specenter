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
import { THEME_STORAGE_KEY, ThemeProvider } from '@/lib/theme'
import { validateFullName, type AccountProfile } from '@/schemas/account'
import {
  AccountUnavailableError,
  AccountUpdateError,
  type AccountService,
} from '@/services/account'
import { MOCK_PROJECTS_STORAGE_KEY, seedMockProjectLibrary } from '@/services/mock/projects'
import { useSessionStore } from '@/stores/session'

const serverFunctions = vi.hoisted(() => ({
  fetchAccountProfile: vi.fn(),
  saveAccountProfileFn: vi.fn(),
}))

vi.mock('@/services/auth-functions', () => ({
  fetchSessionSnapshot: () => Promise.resolve(null),
  fetchAccountProfile: serverFunctions.fetchAccountProfile,
  saveAccountProfileFn: serverFunctions.saveAccountProfileFn,
  commitOnboardingFn: () => Promise.resolve({ ok: false, reason: 'session' }),
  fetchAdminAccessFn: () => Promise.resolve('unauthenticated'),
  fetchAccountRestrictionFn: () => Promise.resolve(null),
}))

vi.mock('@/lib/auth-client', () => ({
  authClient: { signOut: vi.fn(() => Promise.resolve()) },
}))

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

const FIRST_PROFILE: AccountProfile = {
  id: GOOGLE_USER.id,
  fullName: 'Jordan Lee',
  email: GOOGLE_USER.email,
  avatar: null,
  signInProvider: 'google',
  providerAccountId: GOOGLE_USER.providerAccountId,
  providerUsername: null,
  providerDisplayIdentifier: GOOGLE_USER.email,
  updatedAt: '2024-01-01T00:00:00.000Z',
  revision: 0,
}

const SECOND_USER = {
  id: 'mock-user-github-01',
  displayName: 'Alex Rivera',
  email: 'alex.rivera@example.com',
  provider: 'github' as const,
  avatar: null,
  providerAccountId: 'github-mock-user-github-01',
  providerUsername: 'alex.rivera',
}

const SECOND_PROFILE: AccountProfile = {
  id: SECOND_USER.id,
  fullName: SECOND_USER.displayName,
  email: SECOND_USER.email,
  avatar: null,
  signInProvider: 'github',
  providerAccountId: SECOND_USER.providerAccountId,
  providerUsername: SECOND_USER.providerUsername,
  providerDisplayIdentifier: SECOND_USER.providerUsername,
  updatedAt: '2024-01-01T00:00:00.000Z',
  revision: 0,
}

/**
 * In-memory AccountService double.
 *
 * The real one talks to the server; this keeps the same contract: it validates
 * the name, rejects stale revisions, returns the canonical record, and never
 * reports a successful deletion.
 */
function createTestAccountService(
  options: {
    initialProfile?: AccountProfile
    updateOutcome?: 'success' | 'failure'
    getProfile?: AccountService['getProfile']
  } = {},
): AccountService {
  let profile = { ...(options.initialProfile ?? FIRST_PROFILE) }

  return {
    getProfile: options.getProfile ?? (async () => ({ ...profile })),
    async updateProfile(request) {
      if (options.updateOutcome === 'failure') {
        throw new AccountUpdateError('storage')
      }
      const validation = validateFullName(request.fullName)
      if (!validation.ok) {
        throw new AccountUpdateError('invalid-name')
      }
      if (request.expectedRevision !== profile.revision) {
        throw new AccountUpdateError('stale-account')
      }
      profile = {
        ...profile,
        fullName: validation.value,
        avatar: request.avatar,
        revision: profile.revision + 1,
        updatedAt: new Date(Date.now() + profile.revision + 1).toISOString(),
      }
      return { ...profile }
    },
    async deleteAccount() {
      throw new Error('Delete account is not available')
    },
  }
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
  accountService = createTestAccountService(),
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

beforeEach(() => {
  vi.restoreAllMocks()
  vi.clearAllMocks()
  useSessionStore.getState().resetForTests()
  window.localStorage.clear()
  window.sessionStorage.clear()
  document.documentElement.classList.remove('dark')
  useSessionStore.getState().signInForTests({ ...GOOGLE_USER }, { onboardingStatus: 'completed' })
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

    expect(document.body.querySelector('input[autocomplete="email"]')).toBeNull()
    expect(nameInput().value).toBe('Jordan Lee')

    const accountNav = document.body.querySelector('a[href="/settings/account"]')
    expect(accountNav?.getAttribute('aria-current')).toBe('page')

    const saveButton = findButton('Save changes')
    expect(saveButton?.disabled).toBe(true)
  })

  it('renders the GitHub provider variant from the same canonical account model', async () => {
    useSessionStore.getState().resetForTests()
    useSessionStore.getState().signInForTests({ ...SECOND_USER }, { onboardingStatus: 'completed' })

    await mountAccount({
      accountService: createTestAccountService({ initialProfile: SECOND_PROFILE }),
    })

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
    const accountService = createTestAccountService()
    await mountAccount({ accountService })

    const imageFile = new File([new Uint8Array(PNG_SIGNATURE)], 'avatar.png', {
      type: 'image/png',
    })

    await chooseFile(imageFile)
    expect(document.body.textContent).toContain('avatar.png')
    expect(document.body.textContent).toContain('Ready to apply')
    expect(useSessionStore.getState().user?.avatar ?? null).toBeNull()
    expect(findButton('Save changes')?.disabled).toBe(true)

    await click(findButton('Cancel'))
    expect(document.body.textContent).not.toContain('Ready to apply')
    expect(findButton('Save changes')?.disabled).toBe(true)

    await chooseFile(imageFile)
    await click(findButton('Apply photo'))
    expect(findButton('Save changes')?.disabled).toBe(false)
    expect(useSessionStore.getState().user?.avatar ?? null).toBeNull()

    await click(findButton('Save changes'))
    // The committed avatar is mirrored from the service's canonical record.
    expect(useSessionStore.getState().user?.avatar?.dataUrl).toBe(ONE_PIXEL_PNG)
    expect(findButton('Remove')).not.toBeNull()

    await click(findButton('Remove'))
    expect(findButton('Save changes')?.disabled).toBe(false)
    await click(findButton('Save changes'))
    expect(useSessionStore.getState().user?.avatar ?? null).toBeNull()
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

    expect(useSessionStore.getState().user?.displayName).toBe('Zoë 李')
    expect(useSessionStore.getState().user?.email).toBe(GOOGLE_USER.email)
    expect(useSessionStore.getState().user?.provider).toBe('google')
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

  it('preserves the draft and does not report success when the update fails', async () => {
    await mountAccount({
      accountService: createTestAccountService({ updateOutcome: 'failure' }),
    })

    await act(async () => {
      setInputValue(nameInput(), 'Jordan Draft')
    })
    await flushUi()
    await click(findButton('Save changes'))

    expect(document.body.textContent).toContain("Couldn't update your profile.")
    expect(nameInput().value).toBe('Jordan Draft')
    expect(useSessionStore.getState().user?.displayName).toBe('Jordan Lee')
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
    expect(useSessionStore.getState().user?.avatar ?? null).toBeNull()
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
    expect(useSessionStore.getState().user?.displayName).toBe('Jordan Lee')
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
    expect(useSessionStore.getState().user?.displayName).toBe('Jordan Lee')
  })
})

describe('F18 account recovery states', () => {
  it('preserves the Settings shell while account data is loading', async () => {
    const pendingService: AccountService = {
      // Intentionally never resolves for this state test. The executor form is
      // required because the project's ES2022 lib has no Promise.withResolvers.
      getProfile: () => new Promise<AccountProfile>(() => {}),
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
    let readCount = 0
    const flakyService = createTestAccountService({
      getProfile: async () => {
        readCount += 1
        if (readCount === 1) {
          throw new AccountUnavailableError('unavailable')
        }
        return { ...FIRST_PROFILE }
      },
    })

    await mountAccount({ accountService: flakyService })

    expect(document.body.textContent).toContain("Couldn't load your account.")
    expect(document.body.textContent).toContain('Check your connection')

    await click(findButton('Try again'))

    expect(readCount).toBeGreaterThanOrEqual(2)
    expect(nameInput().value).toBe('Jordan Lee')
  })

  it('drops local identity when the server no longer recognizes the session', async () => {
    const expiredService = createTestAccountService({
      getProfile: async () => {
        throw new AccountUnavailableError('missing-session')
      },
    })

    await mountAccount({ accountService: expiredService })

    expect(useSessionStore.getState().status).toBe('unauthenticated')
    expect(useSessionStore.getState().user).toBeNull()
    expect(document.body.querySelector('input[autocomplete="name"]')).toBeNull()
  })
})

describe('F18 account deletion boundary', () => {
  it('presents deletion as explicitly unavailable instead of a fake destructive flow', async () => {
    await mountAccount()

    expect(document.body.textContent).toContain('Delete account')
    expect(document.body.textContent).toContain("Account deletion isn't available yet.")

    const deleteButton = findButton('Delete account')
    expect(deleteButton).not.toBeNull()
    expect(deleteButton?.disabled).toBe(true)
    // No confirmation dialog can be opened for an operation that isn't offered.
    await click(deleteButton)
    expect(document.body.querySelector('[role="dialog"]')).toBeNull()
    expect(useSessionStore.getState().user?.id).toBe(GOOGLE_USER.id)
  })
})
