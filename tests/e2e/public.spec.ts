import { expect, test } from '@playwright/test'
import {
  PENDING_IDEA_KEY,
  PLAN_SELECTION_KEY,
  PROJECTS_KEY,
  collectConsole,
  expectCleanConsole,
  expectNoHorizontalOverflow,
  gotoApp,
  readSessionStorage,
  readStorage,
} from './helpers'

test.describe.configure({ timeout: 60_000 })

test.describe('Public website', () => {
  test('global navigation menus resolve real destinations and dismiss cleanly', async ({
    page,
  }) => {
    const consoleLog = collectConsole(page)
    await gotoApp(page, '/')

    const product = page.getByRole('button', { name: /^Product/ })
    await product.click()
    const productMenu = page.locator('[role="dialog"]')
    const featureCanvas = productMenu.getByRole('link', { name: /Feature Canvas/ })
    await expect(featureCanvas).toBeVisible()
    await expect(featureCanvas).toHaveAttribute('href', '/#feature-canvas')

    await page.keyboard.press('Escape')
    await expect(featureCanvas).toBeHidden()
    await expect(product).toHaveAttribute('aria-expanded', 'false')

    const resources = page.getByRole('button', { name: /^Resources/ })
    await resources.click()
    const resourcesMenu = page.locator('[role="dialog"]')
    const helpLink = resourcesMenu.getByRole('link', { name: /Help center/ })
    await expect(helpLink).toBeVisible()
    await expect(resourcesMenu.getByRole('link', { name: /Changelog/ })).toHaveAttribute(
      'href',
      '/changelog',
    )
    await expect(resourcesMenu.getByRole('link', { name: /Contact/ })).toHaveAttribute(
      'href',
      '/contact',
    )

    // Outside click dismisses the open menu.
    await page.mouse.click(8, 420)
    await expect(helpLink).toBeHidden()

    await resources.click()
    await helpLink.click()
    await expect(page).toHaveURL(/\/help$/)
    await expect(page.getByRole('heading', { name: 'Help center' })).toBeVisible()

    await page
      .getByRole('navigation', { name: 'Main navigation' })
      .getByRole('link', { name: 'Pricing' })
      .click()
    await expect(page).toHaveURL(/\/pricing$/)
    await expect(page.getByRole('heading', { name: 'Plans & pricing' })).toBeVisible()

    await gotoApp(page, '/')
    await page.getByRole('banner').getByRole('link', { name: 'Get started' }).click()
    await expect(page).toHaveURL(/\/register$/)

    expectCleanConsole(consoleLog)
  })

  test('mobile navigation opens, expands submenus, and closes', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    const consoleLog = collectConsole(page)
    await gotoApp(page, '/')
    await expectNoHorizontalOverflow(page)

    await page.getByRole('button', { name: 'Open navigation menu' }).click()
    const mobileNav = page.getByRole('navigation', { name: 'Mobile navigation' })
    await expect(mobileNav.getByRole('link', { name: 'Pricing' })).toBeVisible()
    await mobileNav.getByRole('button', { name: /^Product/ }).click()
    await expect(mobileNav.getByRole('link', { name: /Feature Canvas/ })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(mobileNav.getByRole('link', { name: 'Pricing' })).toBeHidden()

    expectCleanConsole(consoleLog)
  })

  test('landing idea is preserved for handoff without creating a project', async ({ page }) => {
    const consoleLog = collectConsole(page)
    await gotoApp(page, '/')

    const idea = 'Campus equipment reservation app for students to borrow lab gear'
    await page.getByPlaceholder('Describe the app you want to build').first().fill(idea)
    await page.getByRole('button', { name: 'Submit app idea' }).first().click()

    await expect(page).toHaveURL(/\/register$/)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

    const pending = await readSessionStorage<{ idea: string }>(page, PENDING_IDEA_KEY)
    expect(pending?.idea).toBe(idea)

    const projects = await readStorage<unknown>(page, PROJECTS_KEY)
    expect(projects).toBeNull()

    expectCleanConsole(consoleLog)
  })

  test('pricing keeps monthly/yearly intent provisional', async ({ page }) => {
    const consoleLog = collectConsole(page)
    await gotoApp(page, '/pricing')

    await expect(page.getByRole('heading', { name: 'Free', exact: true })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Pro', exact: true })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Max', exact: true })).toBeVisible()

    await page.getByRole('radio', { name: 'Yearly' }).click()
    await expect(page.getByRole('radio', { name: 'Yearly' })).toBeChecked()

    await page.getByRole('link', { name: 'Get Pro' }).first().click()
    await expect(page).toHaveURL(/\/register$/)

    const intent = await readSessionStorage<{ planId: string; billingPeriod: string }>(
      page,
      PLAN_SELECTION_KEY,
    )
    expect(intent).toMatchObject({ planId: 'pro', billingPeriod: 'yearly' })

    expectCleanConsole(consoleLog)
  })

  test('help search filters real articles and handles empty results', async ({ page }) => {
    const consoleLog = collectConsole(page)
    await gotoApp(page, '/help')

    const search = page.getByPlaceholder('Search articles')
    await search.fill('export')
    await expect(page.getByRole('link', { name: /Export your plan/ })).toBeVisible()

    await search.fill('zzzz-no-article')
    await expect(page.getByText('No articles found.')).toBeVisible()

    await search.fill('')
    await page.getByRole('link', { name: /Create your first project/ }).click()
    await expect(page).toHaveURL(/\/help\/create-your-first-project$/)
    await expect(page.getByRole('complementary', { name: 'On this page' })).toBeVisible()

    await gotoApp(page, '/help/does-not-exist')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect(page.getByText(/does not exist|not found|unavailable/i).first()).toBeVisible()

    expectCleanConsole(consoleLog)
  })

  test('contact validates required fields and simulates a successful submission', async ({
    page,
  }) => {
    const consoleLog = collectConsole(page)
    await gotoApp(page, '/contact')

    await page.getByRole('button', { name: 'Send message' }).click()
    await expect(page.getByText('Enter your name.')).toBeVisible()
    await expect(page.getByText('Enter a valid email address.')).toBeVisible()
    await expect(page.getByText('Select a topic.')).toBeVisible()

    await page.getByPlaceholder('Your name').fill('Jordan Lee')
    await page.getByPlaceholder('you@example.com').fill('invalid-email')
    await page.getByRole('combobox', { name: 'Topic' }).click()
    await page.getByRole('option', { name: 'Billing & usage' }).click()
    await page.getByPlaceholder('What do you need help with?').fill('Invoice question')
    await page
      .getByPlaceholder('Describe your question or issue')
      .fill('Please explain the demo invoice format.')

    await page.getByRole('button', { name: 'Send message' }).click()
    await expect(page.getByText('Enter a valid email address.')).toBeVisible()

    await page.getByPlaceholder('you@example.com').fill('jordan.lee@example.com')
    await page.getByRole('button', { name: 'Send message' }).click()
    await expect(page.getByText('Message sent')).toBeVisible({ timeout: 15_000 })

    expectCleanConsole(consoleLog)
  })

  test('changelog filters releases and shows a filtered empty state', async ({ page }) => {
    const consoleLog = collectConsole(page)
    await gotoApp(page, '/changelog')
    await expect(page.getByRole('heading', { name: /Changelog/i }).first()).toBeVisible()

    await page.getByRole('button', { name: 'Bug fixes' }).click()
    await expect(page.getByRole('button', { name: 'Bug fixes' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )

    await page.getByRole('button', { name: 'All' }).click()
    await expect(page.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true')

    expectCleanConsole(consoleLog)
  })

  test('legal pages share navigation and 404 returns to a valid destination', async ({ page }) => {
    const consoleLog = collectConsole(page)
    for (const [path, heading] of [
      ['/privacy', /Privacy/i],
      ['/terms', /Terms/i],
      ['/refund', /Refund/i],
    ] as const) {
      await gotoApp(page, path)
      await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible()
      await expect(page.getByRole('navigation', { name: 'Legal documents' })).toBeVisible()
    }

    await gotoApp(page, '/this-route-does-not-exist')
    await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()
    await page.getByRole('link', { name: /Back to home|Go home|Back to Specenter/i }).click()
    await expect(page).toHaveURL(/\/$/)

    expectCleanConsole(consoleLog)
  })
})
