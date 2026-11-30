import { expect, test } from '@playwright/test'
import fs from 'node:fs'
import {
  BILLING_KEY,
  GOOGLE_USER,
  collectConsole,
  expectCleanConsole,
  gotoApp,
  seedCompletedProject,
  seedSession,
} from './helpers'

test.describe.configure({ timeout: 120_000 })

test.describe('Billing', () => {
  test('purchases a plan through simulated checkout, activates once, and downloads the invoice', async ({
    page,
  }) => {
    await seedSession(page.context(), GOOGLE_USER, 'completed')
    await seedCompletedProject(page.context())
    const consoleLog = collectConsole(page)

    await gotoApp(page, '/settings/billing')
    await expect(page.getByRole('heading', { name: 'Plan & billing' })).toBeVisible()
    await expect(page.getByText('Current plan')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Upgrade plan' })).toBeVisible()

    await page.getByRole('button', { name: 'Upgrade plan' }).click()
    await expect(page).toHaveURL(/\/settings\/billing\/plans$/)
    await expect(page.getByRole('heading', { name: 'Choose your plan' })).toBeVisible()

    await page.getByRole('button', { name: 'Upgrade' }).first().click()
    const confirmDialog = page.getByRole('dialog')
    await expect(confirmDialog.getByText('Upgrade Confirmation')).toBeVisible()
    await confirmDialog.getByRole('button', { name: 'Continue to checkout' }).click()

    await expect(page).toHaveURL(/\/settings\/billing\/checkout$/)
    await expect(page.getByRole('heading', { name: 'Checkout' })).toBeVisible()
    await expect(page.getByText('No real payment will be taken')).toBeVisible()
    await expect(page.getByText('$19.00').first()).toBeVisible()
    expect(await page.locator('input[type="password"], input[name*="card" i]').count()).toBe(0)

    await page.getByRole('button', { name: 'Subscribe' }).click()
    await expect(page).toHaveURL(/\/settings\/billing\/payments\//)
    await expect(page.getByRole('heading', { name: 'Payment pending' })).toBeVisible()

    const billingBefore = await page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key) ?? 'null'),
      BILLING_KEY,
    )
    const accountBefore = billingBefore.accounts[GOOGLE_USER.id]
    expect(accountBefore.subscription.planId).toBe('free')
    expect(accountBefore.transactions).toHaveLength(1)
    expect(accountBefore.invoices).toHaveLength(0)

    await page.getByRole('button', { name: 'Check payment status' }).click()
    await expect(page.getByRole('heading', { name: 'Your plan is active' })).toBeVisible({
      timeout: 30_000,
    })

    const billingAfter = await page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key) ?? 'null'),
      BILLING_KEY,
    )
    const accountAfter = billingAfter.accounts[GOOGLE_USER.id]
    expect(accountAfter.subscription.planId).toBe('pro')
    expect(
      accountAfter.transactions.filter((item: { status: string }) => item.status === 'paid'),
    ).toHaveLength(1)
    expect(accountAfter.invoices).toHaveLength(1)

    // Reloading the completed payment must not duplicate payment or invoice.
    await page.reload({ waitUntil: 'load' })
    await expect(page.getByRole('heading', { name: 'Your plan is active' })).toBeVisible()
    const billingReloaded = await page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key) ?? 'null'),
      BILLING_KEY,
    )
    expect(billingReloaded.accounts[GOOGLE_USER.id].transactions).toHaveLength(
      accountAfter.transactions.length,
    )
    expect(billingReloaded.accounts[GOOGLE_USER.id].invoices).toHaveLength(1)

    await page.getByRole('link', { name: 'View invoice' }).click()
    await expect(page.getByText('Demo invoice — no real payment')).toBeVisible()
    const downloadPromise = page.waitForEvent('download', { timeout: 30_000 })
    await page.getByRole('button', { name: 'Download invoice' }).click()
    const download = await downloadPromise
    expect(download.suggestedFilename()).toMatch(/\.html?$/i)
    const invoiceHtml = fs.readFileSync((await download.path())!, 'utf8')
    expect(invoiceHtml).toMatch(/demo invoice/i)
    expect(invoiceHtml).toContain('Jordan Lee')
    expect(invoiceHtml).toContain('19.00')

    expectCleanConsole(consoleLog)
  })
})
