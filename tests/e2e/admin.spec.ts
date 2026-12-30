import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { collectConsole, expectCleanConsole, gotoApp } from './helpers'
import { createAccount, signIn } from './support/accounts'
import { createPendingOrder, reportPayment } from './support/payments'
import { findPaymentOrders, findSubscription } from './support/records'

test.describe.configure({ timeout: 120_000 })

test.describe('Admin application', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page.context(), await createAccount({ isAdmin: true }))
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
      await expect(page.getByRole('heading', { name: item.heading, level: 1 })).toBeVisible({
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
    browser,
  }) => {
    const name = `Drew Morgan ${randomUUID().slice(0, 8)}`
    const target = await createAccount({ name })
    const targetContext = await browser.newContext()
    await signIn(targetContext, target)
    const targetPage = await targetContext.newPage()
    const consoleLog = collectConsole(page)
    await gotoApp(page, `/admin/users/${target.accountId}`)
    await expect(page.getByRole('heading', { name })).toBeVisible({ timeout: 20_000 })

    await page.getByRole('button', { name: `Account actions for ${name}` }).click()
    await page.getByRole('menuitem', { name: 'Suspend account' }).click()
    const suspendDialog = page.getByRole('alertdialog')
    await suspendDialog.getByLabel('Reason').fill('QA suspension for audit verification')
    await suspendDialog.getByRole('button', { name: 'Suspend account' }).click()

    await expect(page.getByText('Suspended', { exact: true }).first()).toBeVisible({
      timeout: 20_000,
    })
    await page.getByRole('tab', { name: 'Account history' }).click()
    await expect(page.getByText(/Account suspended/).first()).toBeVisible()

    // The restriction reaches the account itself, not only the admin screens.
    await gotoApp(targetPage, '/app')
    await expect(targetPage.getByText(/suspended/i).first()).toBeVisible({ timeout: 20_000 })
    await expect(targetPage.getByRole('heading', { name: 'All projects' })).toHaveCount(0)

    await gotoApp(page, '/admin/audit-logs')
    await page.getByRole('searchbox', { name: 'Search audit logs' }).fill(target.accountId)
    const entries = page.locator('tbody').getByRole('row')
    await expect(entries).toHaveCount(1, { timeout: 20_000 })
    await expect(entries).toContainText('account.restriction.suspend')
    await expect(entries).toContainText(target.accountId.slice(0, 8))
    await entries.getByRole('button', { name: 'View' }).click()
    await expect(page.getByRole('dialog')).toContainText('QA suspension for audit verification')

    await gotoApp(page, `/admin/users/${target.accountId}`)
    await page.getByRole('button', { name: `Account actions for ${name}` }).click()
    await page.getByRole('menuitem', { name: 'Restore access' }).click()
    const restoreDialog = page.getByRole('alertdialog')
    await restoreDialog.getByLabel('Reason').fill('QA restore verification')
    await restoreDialog.getByRole('button', { name: /Restore/ }).click()
    await expect(page.getByText('Active', { exact: true }).first()).toBeVisible({
      timeout: 20_000,
    })

    await gotoApp(page, '/admin/audit-logs')
    await page.getByRole('searchbox', { name: 'Search audit logs' }).fill(target.accountId)
    await expect(entries).toHaveCount(2, { timeout: 20_000 })
    await expect(entries.first()).toContainText('account.restriction.restore')
    await gotoApp(targetPage, '/app')
    await expect(targetPage.getByRole('heading', { name: 'All projects' })).toBeVisible({
      timeout: 20_000,
    })
    await targetContext.close()

    expectCleanConsole(consoleLog)
  })

  test('system health refreshes from the server and keeps the six service categories', async ({
    page,
  }) => {
    const consoleLog = collectConsole(page)
    await gotoApp(page, '/admin/system-health')
    await expect(page.getByRole('heading', { name: 'System Health' })).toBeVisible({
      timeout: 20_000,
    })
    const services = page.getByRole('listitem')
    for (const service of [
      'Application API',
      'Database',
      'Background workers',
      'AI provider',
      'Payment integration',
      'CLI synchronization',
    ]) {
      await expect(services.filter({ hasText: service }).first()).toBeVisible()
    }
    // These two are measured, so they must report the running test services.
    await expect(services.filter({ hasText: 'Database' }).first()).toContainText('Operational')
    await expect(services.filter({ hasText: 'Background workers' }).first()).toContainText(
      'Operational',
    )

    await page.getByRole('button', { name: 'Refresh status' }).click()
    await expect(page.getByText('Service states were re-read from the server.')).toBeVisible({
      timeout: 20_000,
    })
    await expect(page.getByText(/Last checked:/).first()).toBeVisible()

    expectCleanConsole(consoleLog)
  })

  test('verifying a pending payment does not create a second transaction', async ({ page }) => {
    const buyer = await createAccount({ name: 'Drew Morgan', planId: 'free' })
    const order = await createPendingOrder(buyer)
    const displayId = `TRX-${order.id.slice(0, 8).toUpperCase()}`
    const consoleLog = collectConsole(page)
    await gotoApp(page, '/admin/transactions?status=pending')
    const search = page.getByRole('searchbox', { name: 'Search transactions' })
    await search.fill(buyer.email)
    await expect(page.getByText('1 matching transactions')).toBeVisible({ timeout: 20_000 })

    await page.locator('tbody').getByRole('link', { name: 'View' }).first().click()
    await expect(page.getByRole('heading', { name: `${displayId} — Drew Morgan` })).toBeVisible({
      timeout: 20_000,
    })

    await reportPayment(order.providerOrderId, 'settlement')
    await page.getByRole('button', { name: 'Verify payment status' }).click()
    await expect(page.getByText('Payment status verified').first()).toBeVisible({
      timeout: 20_000,
    })

    const orders = await findPaymentOrders(buyer.accountId)
    expect(orders.map(({ id, status }) => ({ id, status }))).toEqual([
      { id: order.id, status: 'paid' },
    ])
    expect(await findSubscription(buyer.accountId)).toMatchObject({
      planId: 'pro',
      status: 'active',
      sourcePaymentOrderId: order.id,
    })

    await gotoApp(page, '/admin/transactions?status=pending')
    await search.fill(buyer.email)
    await expect(page.getByText('0 matching transactions')).toBeVisible({ timeout: 20_000 })

    expectCleanConsole(consoleLog)
  })
})
