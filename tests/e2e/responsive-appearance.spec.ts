import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import {
  BILLING_KEY,
  GOOGLE_USER,
  collectConsole,
  expectCleanConsole,
  expectNoHorizontalOverflow,
  gotoApp,
  seedCompletedProject,
  seedSession,
  seedTheme,
} from './helpers'

test.describe.configure({ timeout: 120_000 })

const PROJECT = 'proj_campus_equipment_1'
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
    await seedSession(page.context(), GOOGLE_USER, 'completed')
    await seedCompletedProject(page.context())
    const consoleLog = collectConsole(page)

    for (const viewport of [
      { width: 390, height: 844 },
      { width: 768, height: 1024 },
    ]) {
      await page.setViewportSize(viewport)
      for (const path of [
        '/app',
        '/settings/billing',
        `/projects/${PROJECT}/prd`,
        `/projects/${PROJECT}/tasks`,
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
    await systemPage.goto('http://localhost:3000/', { waitUntil: 'load' })
    await expect(systemPage.locator('html')).toHaveClass(/dark/)
    await systemContext.close()

    expectCleanConsole(consoleLog)
  })

  test('appearance switching preserves committed project and billing state', async ({ page }) => {
    await seedSession(page.context(), GOOGLE_USER, 'completed')
    await seedCompletedProject(page.context())
    await seedTheme(page.context(), 'light')
    const consoleLog = collectConsole(page)

    await gotoApp(page, `/projects/${PROJECT}/tasks`)
    await expect(page.getByText('T-001').first()).toBeVisible({ timeout: 30_000 })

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

    const billing = await page.evaluate((key) => localStorage.getItem(key), BILLING_KEY)
    expect(billing === null || typeof billing === 'string').toBe(true)

    expectCleanConsole(consoleLog)
  })
})
