import { expect, test } from '@playwright/test'
import { collectConsole, expectCleanConsole, gotoApp } from './helpers'
import { createAccount, signIn } from './support/accounts'
import { completePaymentWindow, reportPayment } from './support/payments'
import { findPaymentOrders, findSubscription } from './support/records'

test.describe.configure({ timeout: 120_000 })

test.describe('Billing', () => {
  test('purchases a plan through checkout, and activates it once', async ({ page }) => {
    const account = await createAccount({ planId: 'free' })
    await signIn(page.context(), account)
    await completePaymentWindow(page)
    const consoleLog = collectConsole(page)

    await gotoApp(page, '/settings/billing')
    await expect(page.getByRole('heading', { name: 'Plan & billing' })).toBeVisible()
    await expect(page.getByText('Current plan')).toBeVisible()
    await page.getByRole('button', { name: 'Upgrade plan' }).click()

    const plans = page.getByRole('dialog', { name: 'Choose your plan' })
    await expect(plans).toBeVisible()
    // Only the plan with a configured price can be bought.
    await plans
      .getByRole('article')
      .filter({ has: page.getByRole('heading', { name: 'Pro', exact: true }) })
      .getByRole('button', { name: 'Upgrade' })
      .click()
    await expect(page.getByText('Upgrade Confirmation')).toBeVisible()
    await page.getByRole('button', { name: 'Continue to checkout' }).click()

    await expect(page).toHaveURL(/\/settings\/billing\/checkout$/)
    await expect(page.getByRole('heading', { name: 'Checkout' })).toBeVisible()
    await expect(page.getByText('Specenter never stores card details.')).toBeVisible()
    expect(await page.locator('input[type="password"], input[name*="card" i]').count()).toBe(0)

    await page.getByRole('button', { name: 'Subscribe' }).click()
    await expect(page).toHaveURL(/\/settings\/billing\/payments\//)
    await expect(page.getByRole('heading', { name: 'Payment pending' })).toBeVisible()

    // Closing the payment window is no proof of payment.
    const [order, ...others] = await findPaymentOrders(account.accountId)
    expect(others).toEqual([])
    expect(order?.status).toBe('pending')
    expect((await findSubscription(account.accountId))?.planId ?? 'free').toBe('free')

    await reportPayment(order?.providerOrderId ?? '', 'settlement')
    await page.getByRole('button', { name: 'Check payment status' }).click()
    await expect(page.getByRole('heading', { name: 'Your plan is active' })).toBeVisible({
      timeout: 30_000,
    })
    const activated = await findSubscription(account.accountId)
    expect(activated).toMatchObject({
      planId: 'pro',
      status: 'active',
      sourcePaymentOrderId: order?.id,
    })

    // Reloading the completed payment must not pay or activate again.
    await page.reload({ waitUntil: 'load' })
    await expect(page.getByRole('heading', { name: 'Your plan is active' })).toBeVisible()
    const ordersAfter = await findPaymentOrders(account.accountId)
    expect(ordersAfter.map(({ id, status }) => ({ id, status }))).toEqual([
      { id: order?.id, status: 'paid' },
    ])
    expect(await findSubscription(account.accountId)).toEqual(activated)

    await page.getByRole('link', { name: 'Back to billing' }).click()
    const history = page.getByRole('table', { name: 'Billing transactions for this account' })
    await expect(history.locator('tbody').getByRole('row')).toHaveCount(1)
    await expect(history.locator('tbody')).toContainText('Paid')
    await expect(page.getByRole('region', { name: 'Current plan' })).toContainText('Pro')

    expectCleanConsole(consoleLog)
  })
})
