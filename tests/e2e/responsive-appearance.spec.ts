import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import {
  collectConsole,
  expectCleanConsole,
  expectNoHorizontalOverflow,
  gotoApp,
  seedTheme,
} from './helpers'
import { createAccount, createCompletedProject, signIn } from './support/accounts'
import { E2E_BASE_URL } from './support/environment'
import { findProjects, findSubscription } from './support/records'

test.describe.configure({ timeout: 120_000 })

const VIEWPORTS = [
  { name: 'mobile', width: 390, height: 844 },
  { name: 'small-mobile', width: 320, height: 568 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'desktop', width: 1440, height: 900 },
]

async function expectThemeDark(page: Page, dark: boolean) {
  const html = page.locator('html')
  if (dark) {
    await expect(html).toHaveClass(/\bdark\b/)
  } else {
    await expect(html).not.toHaveClass(/\bdark\b/)
  }
}

test.describe('Responsive and appearance', () => {
  test('public surfaces keep the document within the viewport at source widths', async ({
    page,
  }) => {
    const consoleLog = collectConsole(page)
    for (const viewport of VIEWPORTS) {
      await page.setViewportSize(viewport)
      for (const path of ['/', '/pricing', '/help', '/contact', '/privacy']) {
        await gotoApp(page, path)
        await expectNoHorizontalOverflow(page)
        await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
      }
    }
    expectCleanConsole(consoleLog)
  })

  test('user and admin surfaces stay within the viewport on mobile and tablet', async ({
    page,
  }) => {
    const account = await createAccount({ isAdmin: true })
    const { projectId } = await createCompletedProject(account, 'responsive')
    await signIn(page.context(), account)
    const consoleLog = collectConsole(page)

    for (const viewport of [
      { width: 390, height: 844 },
      { width: 768, height: 1024 },
    ]) {
      await page.setViewportSize(viewport)
      for (const path of [
        '/app',
        '/settings/billing',
        `/projects/${projectId}/prd`,
        `/projects/${projectId}/tasks`,
        '/admin',
        '/admin/users',
        '/admin/transactions',
      ]) {
        await gotoApp(page, path)
        await expectNoHorizontalOverflow(page)
      }
    }

    expectCleanConsole(consoleLog)
  })

  test('light, dark, and system appearance persist and preserve application state', async ({
    page,
  }) => {
    const consoleLog = collectConsole(page)
    await gotoApp(page, '/')
    await expectThemeDark(page, false)

    await page.getByRole('button', { name: 'Switch to dark theme' }).first().click()
    await expectThemeDark(page, true)
    await page.reload({ waitUntil: 'load' })
    await expectThemeDark(page, true)

    await page.getByRole('button', { name: 'Switch to light theme' }).first().click()
    await expectThemeDark(page, false)
    await page.reload({ waitUntil: 'load' })
    await expectThemeDark(page, false)

    // System preference with no explicit choice.
    const systemContext = await page.context().browser()!.newContext()
    await systemContext.addInitScript(() => {
      localStorage.removeItem('specenter.theme')
    })
    const systemPage = await systemContext.newPage()
    await systemPage.emulateMedia({ colorScheme: 'dark' })
    await systemPage.goto(E2E_BASE_URL, { waitUntil: 'load' })
    await expect(systemPage.locator('html')).toHaveClass(/dark/)
    await systemContext.close()

    expectCleanConsole(consoleLog)
  })

  test('appearance switching preserves committed project and billing state', async ({ page }) => {
    const account = await createAccount()
    const { projectId } = await createCompletedProject(account, 'appearance')
    await signIn(page.context(), account)
    await seedTheme(page.context(), 'light')
    const consoleLog = collectConsole(page)

    await gotoApp(page, `/projects/${projectId}/tasks`)
    await expect(page.getByText('T-001').first()).toBeVisible({ timeout: 30_000 })

    const readState = async () => ({
      // Opening a workspace creates its empty conversation; that is not artifact data.
      projects: (await findProjects(account.accountId)).map(
        ({ assistantState: _state, assistantWriteRevision: _write, updatedAt: _at, ...kept }) =>
          kept,
      ),
      subscription: await findSubscription(account.accountId),
    })
    const before = await readState()

    await page
      .getByRole('button', { name: /Account menu for Jordan Lee/ })
      .first()
      .click()
    await page.getByRole('menuitem', { name: 'Appearance' }).hover()
    const darkOption = page.getByRole('radio', { name: 'Dark' }).first()
    await expect(darkOption).toBeVisible({ timeout: 10_000 })
    await darkOption.click()
    await expect(page.locator('html')).toHaveClass(/dark/)
    await expect(page.getByText('T-001').first()).toBeVisible()

    await page.reload({ waitUntil: 'load' })
    await expect(page.locator('html')).toHaveClass(/dark/)
    await expect(page.getByText('T-001').first()).toBeVisible()

    expect(await readState()).toEqual(before)

    expectCleanConsole(consoleLog)
  })
})
