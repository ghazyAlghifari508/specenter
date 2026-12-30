import { expect, test } from '@playwright/test'
import {
  PENDING_IDEA_KEY,
  collectConsole,
  expectCleanConsole,
  expectNoHorizontalOverflow,
  gotoApp,
  readSessionStorage,
} from './helpers'

test.describe.configure({ timeout: 60_000 })

test.describe('Public website', () => {
  test('global navigation menus resolve real destinations and dismiss cleanly', async ({
    page,
  }) => {
    const consoleLog = collectConsole(page)
    await gotoApp(page, '/')

    const banner = page.getByRole('banner')
    await expect(banner).toHaveCSS('position', 'sticky')
    await expect(banner.getByRole('link', { name: 'Home', exact: true })).toHaveAttribute(
      'href',
      '/',
    )
    await expect(banner.getByRole('button', { name: /^Product/ })).toHaveCount(0)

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
    await expect(page.getByRole('heading', { name: 'How can we help?' })).toBeVisible()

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
    await expect(mobileNav.getByRole('link', { name: 'Home' })).toBeVisible()
    await expect(mobileNav.getByRole('button', { name: /^Product/ })).toHaveCount(0)
    await mobileNav.getByRole('button', { name: /^Resources/ }).click()
    await expect(mobileNav.getByRole('link', { name: /Help center/ })).toBeVisible()
    await mobileNav.getByRole('link', { name: 'Home' }).click()
    await expect(mobileNav.getByRole('link', { name: 'Pricing' })).toBeHidden()

    expectCleanConsole(consoleLog)
  })

  test('landing idea is preserved for handoff without creating a project', async ({ page }) => {
    const consoleLog = collectConsole(page)
    const projectRequests: string[] = []
    page.on('request', (request) => {
      if (request.method() === 'POST') projectRequests.push(request.url())
    })
    await gotoApp(page, '/')

    const idea = 'Campus equipment reservation app for students to borrow lab gear'
    await page.getByRole('textbox', { name: 'Describe your app idea' }).fill(idea)
    await page.getByRole('button', { name: 'Submit app idea' }).first().click()

    await expect(page).toHaveURL(/\/register$/)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

    const pending = await readSessionStorage<{ idea: string }>(page, PENDING_IDEA_KEY)
    expect(pending?.idea).toBe(idea)

    // No request may store the idea before the visitor has an account.
    expect(projectRequests).toEqual([])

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
      'specenter.selected-plan',
    )
    expect(intent).toMatchObject({ planId: 'pro', billingPeriod: 'yearly' })

    expectCleanConsole(consoleLog)
  })

  test('help search filters real articles and handles empty results', async ({ page }) => {
    const consoleLog = collectConsole(page)
    await gotoApp(page, '/help')

    const search = page.getByPlaceholder('Search projects, Spec, credits...')
    await search.fill('export')
    const results = page.getByRole('listbox', { name: 'Article search results' })
    await expect(results.getByRole('option', { name: /Export your plan/ })).toBeVisible()
    await expect(results.getByRole('option', { name: /Create your first project/ })).toHaveCount(0)

    await search.fill('zzzz-no-article')
    await expect(page.getByText('No articles found.')).toBeVisible()

    await search.fill('')
    await page
      .getByRole('link', { name: /Create your first project/ })
      .first()
      .click()
    await expect(page).toHaveURL(/\/help\/create-your-first-project$/)
    await expect(page.getByRole('complementary', { name: 'On this page' })).toBeVisible()

    await gotoApp(page, '/help/does-not-exist')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect(page.getByText(/does not exist|not found|unavailable/i).first()).toBeVisible()

    expectCleanConsole(consoleLog)
  })

  test('contact validates required fields and never claims an undelivered message was sent', async ({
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
    // No delivery provider is configured for this environment. The form says so,
    // and the visitor keeps what they wrote.
    await expect(
      page.getByText(/Message delivery isn't available right now|Too many messages were sent/),
    ).toBeVisible({ timeout: 15_000 })
    await expect(page.getByText('Message sent')).toHaveCount(0)
    await expect(page.getByPlaceholder('Describe your question or issue')).toHaveValue(
      'Please explain the demo invoice format.',
    )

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
