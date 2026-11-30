import { expect, type BrowserContext, type Page } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'

export const SESSION_KEY = 'specenter.mock-session.v1'
export const PROJECTS_KEY = 'specenter.mock-projects.v2'
export const BILLING_KEY = 'specenter.mock-account-subscriptions.v1'
export const ADMIN_KEY = 'specenter.mock-admin.v1'
export const THEME_KEY = 'specenter.theme'
export const PENDING_IDEA_KEY = 'specenter.pending-idea'
export const PLAN_SELECTION_KEY = 'specenter.selected-plan'

export interface MockUser {
  id: string
  displayName: string
  email: string
  provider: 'google' | 'github'
  avatar: null
  providerAccountId: string
  providerUsername: string | null
}

export const GOOGLE_USER: MockUser = {
  id: 'mock-user-google-01',
  displayName: 'Jordan Lee',
  email: 'jordan.lee@example.com',
  provider: 'google',
  avatar: null,
  providerAccountId: 'google-mock-user-google-01',
  providerUsername: null,
}

export const GITHUB_USER: MockUser = {
  id: 'mock-user-github-01',
  displayName: 'Alex Rivera',
  email: 'alex.rivera@example.com',
  provider: 'github',
  avatar: null,
  providerAccountId: 'github-mock-user-github-01',
  providerUsername: 'alex.rivera',
}

const EMPTY_PREFERENCES = {
  role: null,
  experienceLevel: null,
  codingTools: [],
  planningHabit: null,
  softwareTypes: [],
  planningGoals: [],
}

export function persistedSession(
  user: MockUser,
  status: 'completed' | 'not-started' = 'completed',
) {
  return {
    version: 1,
    user,
    onboardingStatus: status,
    currentStep: 1,
    draftPreferences: EMPTY_PREFERENCES,
    committedPreferences: status === 'completed' ? EMPTY_PREFERENCES : null,
    updatedAt: new Date().toISOString(),
  }
}

/**
 * Seeds the mock session once. The guard keeps later in-app writes (logout,
 * profile updates, login) intact across reloads.
 */
export async function seedSession(
  context: BrowserContext,
  user: MockUser = GOOGLE_USER,
  status: 'completed' | 'not-started' = 'completed',
) {
  const session = persistedSession(user, status)
  await context.addInitScript(
    ({ key, value }) => {
      if (!localStorage.getItem(key)) {
        localStorage.setItem(key, JSON.stringify(value))
      }
    },
    { key: SESSION_KEY, value: session },
  )
}

export function completedProjectFixture(): {
  projectEnvelope: unknown
  billing: unknown
  idea: string
} {
  const file = path.join(process.cwd(), 'tests/e2e/fixtures/completed-project.json')
  return JSON.parse(fs.readFileSync(file, 'utf8'))
}

export async function seedCompletedProject(context: BrowserContext) {
  const fixture = completedProjectFixture()
  await context.addInitScript(
    ({ projectsKey, projects, billingKey, billing }) => {
      if (!localStorage.getItem(projectsKey)) {
        localStorage.setItem(projectsKey, JSON.stringify(projects))
      }
      if (billing && !localStorage.getItem(billingKey)) {
        localStorage.setItem(billingKey, JSON.stringify(billing))
      }
    },
    {
      projectsKey: PROJECTS_KEY,
      projects: fixture.projectEnvelope,
      billingKey: BILLING_KEY,
      billing: fixture.billing,
    },
  )
}

export async function seedSeedlessLibrary(context: BrowserContext) {
  await context.addInitScript(
    ({ key, envelope }) => {
      if (!localStorage.getItem(key)) {
        localStorage.setItem(key, JSON.stringify(envelope))
      }
    },
    {
      key: PROJECTS_KEY,
      envelope: {
        version: 1,
        owners: {
          [GOOGLE_USER.id]: {
            version: 1,
            ownerId: GOOGLE_USER.id,
            initialized: true,
            projects: [],
            updatedAt: new Date().toISOString(),
          },
        },
      },
    },
  )
}

export async function seedTheme(context: BrowserContext, theme: 'light' | 'dark' | 'system') {
  await context.addInitScript(
    ({ key, value }) => {
      if (!localStorage.getItem(key)) {
        localStorage.setItem(key, value)
      }
    },
    { key: THEME_KEY, value: theme },
  )
}

export interface ConsoleLog {
  errors: string[]
  pageErrors: string[]
}

const IGNORED_ERROR_PATTERNS = [
  /Download the React DevTools/i,
  /favicon/i,
  /Failed to load resource.*404/i,
  /\[vite\]/i,
]

/** Collects real console errors and uncaught page errors for a page. */
export function collectConsole(page: Page): ConsoleLog {
  const log: ConsoleLog = { errors: [], pageErrors: [] }
  page.on('console', (message) => {
    if (message.type() !== 'error') return
    const text = message.text()
    if (IGNORED_ERROR_PATTERNS.some((pattern) => pattern.test(text))) return
    log.errors.push(text.slice(0, 500))
  })
  page.on('pageerror', (error) => {
    log.pageErrors.push(error.message.slice(0, 500))
  })
  return log
}

export function expectCleanConsole(log: ConsoleLog) {
  expect(log.pageErrors, `uncaught page errors: ${log.pageErrors.join(' | ')}`).toEqual([])
  expect(log.errors, `console errors: ${log.errors.join(' | ')}`).toEqual([])
}

/** Navigates and waits for hydration-relevant network activity to settle. */
export async function gotoApp(page: Page, pathname: string) {
  await page.goto(pathname, { waitUntil: 'load' })
  // React attaches fiber props once hydration completes; interactions before
  // that are no-ops, so tests wait for the real client runtime.
  await page
    .waitForFunction(
      () => {
        const candidates = [document.querySelector('main'), document.body]
        return candidates.some(
          (element) =>
            element &&
            Object.keys(element).some(
              (key) => key.startsWith('__reactFiber$') || key.startsWith('__reactProps$'),
            ),
        )
      },
      undefined,
      { timeout: 20_000 },
    )
    .catch(() => undefined)
}

export async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => {
    const doc = document.documentElement
    const body = document.body
    return {
      docScroll: doc.scrollWidth,
      docClient: doc.clientWidth,
      bodyScroll: body.scrollWidth,
      bodyClient: body.clientWidth,
    }
  })
  expect(overflow.docScroll, 'document horizontal overflow').toBeLessThanOrEqual(
    overflow.docClient + 1,
  )
  expect(overflow.bodyScroll, 'body horizontal overflow').toBeLessThanOrEqual(
    overflow.bodyClient + 1,
  )
  return overflow
}

export async function readStorage<T>(page: Page, key: string): Promise<T | null> {
  const raw = await page.evaluate((storageKey) => localStorage.getItem(storageKey), key)
  return raw ? (JSON.parse(raw) as T) : null
}

export async function readSessionStorage<T>(page: Page, key: string): Promise<T | null> {
  const raw = await page.evaluate((storageKey) => sessionStorage.getItem(storageKey), key)
  return raw ? (JSON.parse(raw) as T) : null
}
