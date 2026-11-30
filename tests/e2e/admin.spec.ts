import { expect, test } from '@playwright/test'
import { GOOGLE_USER, collectConsole, expectCleanConsole, gotoApp, seedSession } from './helpers'

test.describe.configure({ timeout: 120_000 })

test.describe('Admin application', () => {
  test.beforeEach(async ({ page }) => {
    await seedSession(page.context(), GOOGLE_USER, 'completed')
  })

  test('overview drill-downs resolve the implemented filtered destinations', async ({ page }) => {
    const consoleLog = collectConsole(page)
    const cases = [
      {
        label: /Pending payments/,
        url: /\/admin\/transactions\?status=pending$/,
        heading: 'Transactions',
      },
      {
        label: /Failed generations/,
        url: /\/admin\/ai-operations\?status=failed$/,
        heading: 'AI Operations',
      },
      {
        label: /CLI sync failures/,
        url: /\/admin\/system-health\?issue=cli-sync$/,
        heading: 'System Health',
      },
      {
        label: /Subscriptions ending/,
        url: /\/admin\/subscriptions\?filter=ending$/,
        heading: 'Subscriptions',
      },
    ]

    for (const item of cases) {
      await gotoApp(page, '/admin')
      const link = page.getByRole('link', { name: item.label })
      await expect(link).toBeVisible()
      await expect(link).toHaveAttribute('href', item.url)
      await link.click()
      await expect(page).toHaveURL(item.url)
      await expect(page.getByRole('heading', { name: item.heading })).toBeVisible({
        timeout: 20_000,
      })
    }

    await gotoApp(page, '/admin')
    await expect(page.getByRole('link', { name: /View all transactions/ })).toHaveAttribute(
      'href',
      '/admin/transactions',
    )

    expectCleanConsole(consoleLog)
  })

  test('suspending and restoring an account shares the event identity with Audit Logs', async ({
    page,
  }) => {
    const consoleLog = collectConsole(page)
    await gotoApp(page, '/admin/users/admin-user-1237')
    await expect(page.getByRole('heading', { name: 'Drew Morgan' })).toBeVisible({
      timeout: 20_000,
    })

    await page.getByRole('button', { name: 'Account actions for Drew Morgan' }).click()
    await page.getByRole('menuitem', { name: 'Suspend account' }).click()
    const suspendDialog = page.getByRole('alertdialog')
    await suspendDialog.getByLabel('Reason').fill('Prototype QA suspension for audit verification')
    await suspendDialog.getByRole('button', { name: 'Suspend account' }).click()

    await expect(page.getByText('Suspended', { exact: true }).first()).toBeVisible({
      timeout: 20_000,
    })
    await page.getByRole('tab', { name: 'Account history' }).click()
    await expect(page.getByText(/Account suspended for 7 days/)).toBeVisible()

    await gotoApp(page, '/admin/audit-logs')
    await page.getByPlaceholder('Search action or target').fill('Drew Morgan')
    await expect(page.locator('tbody').getByText('Account suspended').first()).toBeVisible({
      timeout: 20_000,
    })
    await expect(page.getByText(/Drew Morgan/).first()).toBeVisible()

    await gotoApp(page, '/admin/users/admin-user-1237')
    await page.getByRole('button', { name: 'Account actions for Drew Morgan' }).click()
    await page.getByRole('menuitem', { name: 'Restore access' }).click()
    const restoreDialog = page.getByRole('alertdialog')
    await restoreDialog.getByLabel('Reason').fill('Prototype QA restore verification')
    await restoreDialog.getByRole('button', { name: /Restore/ }).click()
    await expect(page.getByText('Active', { exact: true }).first()).toBeVisible({
      timeout: 20_000,
    })

    await gotoApp(page, '/admin/audit-logs')
    await page.getByPlaceholder('Search action or target').fill('Drew Morgan')
    await expect(page.locator('tbody').getByText('Account access restored').first()).toBeVisible({
      timeout: 20_000,
    })

    expectCleanConsole(consoleLog)
  })

  test('system health refreshes deterministically and keeps the six service categories', async ({
    page,
  }) => {
    const consoleLog = collectConsole(page)
    await gotoApp(page, '/admin/system-health')
    await expect(page.getByRole('heading', { name: 'System Health' })).toBeVisible({
      timeout: 20_000,
    })
    for (const service of [
      'Application API',
      'Database',
      'Background workers',
      'AI provider',
      'Payment integration',
      'CLI synchronization',
    ]) {
      await expect(page.getByText(service, { exact: true }).first()).toBeVisible()
    }

    const lastCheckedBefore = await page
      .getByText(/Last checked:/)
      .first()
      .textContent()
    await page.getByRole('button', { name: 'Refresh status' }).click()
    await expect(page.getByText(/refreshed|up to date|Status refreshed/i).first()).toBeVisible({
      timeout: 20_000,
    })
    await expect(page.getByText(/Last checked:/).first()).toHaveText(lastCheckedBefore ?? /.*/)

    expectCleanConsole(consoleLog)
  })

  test('verifying a pending payment does not create a second transaction', async ({ page }) => {
    const consoleLog = collectConsole(page)
    await gotoApp(page, '/admin/transactions?status=pending')
    await expect(page.getByRole('heading', { name: 'Transactions' })).toBeVisible({
      timeout: 20_000,
    })
    await expect(page.getByText('3 matching transactions')).toBeVisible({ timeout: 20_000 })

    await page.locator('tbody').getByRole('link', { name: 'View' }).first().click()
    await expect(page.getByRole('button', { name: 'Verify payment status' })).toBeVisible({
      timeout: 20_000,
    })
    const transactionId = new URL(page.url()).pathname.split('/').pop()
    const heading = (await page.getByRole('heading').first().textContent()) ?? ''
    const displayId = heading.split('—')[0]?.trim() ?? ''

    await page.getByRole('button', { name: 'Verify payment status' }).click()
    await expect(page.getByText('Payment status verified').first()).toBeVisible({
      timeout: 20_000,
    })

    const adminState = await page.evaluate(() =>
      JSON.parse(localStorage.getItem('specenter.mock-admin.v1') ?? 'null'),
    )
    const overrides = Object.values(
      (adminState?.transactions ?? {}) as Record<string, { status: string }>,
    )
    expect(overrides).toHaveLength(1)
    expect(overrides[0]?.status).toBe('paid')

    await gotoApp(page, '/admin/transactions?status=pending')
    await expect(page.getByText('2 matching transactions')).toBeVisible({ timeout: 20_000 })
    expect(displayId.length).toBeGreaterThan(0)
    await expect(page.locator('tbody').getByText(displayId, { exact: false })).toHaveCount(0)
    expect(transactionId?.length).toBeGreaterThan(0)

    expectCleanConsole(consoleLog)
  })
})
