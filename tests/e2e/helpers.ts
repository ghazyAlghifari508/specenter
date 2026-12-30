import { expect, type BrowserContext, type Page } from '@playwright/test'

export const THEME_KEY = 'specenter.theme'
export const PENDING_IDEA_KEY = 'specenter.pending-idea'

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

export async function readSessionStorage<T>(page: Page, key: string): Promise<T | null> {
  const raw = await page.evaluate((storageKey) => sessionStorage.getItem(storageKey), key)
  return raw ? (JSON.parse(raw) as T) : null
}
