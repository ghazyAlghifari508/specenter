import { expect, test } from '@playwright/test'
import { collectConsole, expectCleanConsole, gotoApp } from './helpers'
import { createAccount, createCompletedProject, signIn } from './support/accounts'
import { completePaymentWindow } from './support/payments'
import { findBuildView, findPaymentOrders, findSpecText, findSubscription } from './support/records'

test.describe.configure({ timeout: 120_000 })

test.describe('Persistence, isolation, and repeated actions', () => {
  test('Spec edits persist across reload and remain scoped to their project', async ({ page }) => {
    const account = await createAccount()
    const edited = await createCompletedProject(account, 'edited')
    const untouched = await createCompletedProject(account, 'untouched')
    await signIn(page.context(), account)
    const consoleLog = collectConsole(page)
    const paragraph = 'QA persisted paragraph for the garden workspace.'

    await gotoApp(page, `/projects/${edited.projectId}/prd`)
    const editor = page.getByRole('textbox', { name: /Product Specification editor$/ })
    await expect(editor).toBeVisible({ timeout: 30_000 })
    await editor.click()
    await page.keyboard.press('Control+End')
    await page.keyboard.press('Enter')
    await page.keyboard.type(paragraph)
    // A successful autosave is silent, so wait for the stored document.
    await expect
      .poll(() => findSpecText(edited.projectId), { timeout: 20_000 })
      .toContain(paragraph)

    await page.reload({ waitUntil: 'load' })
    await expect(editor.getByText(paragraph)).toBeVisible({ timeout: 30_000 })

    await gotoApp(page, `/projects/${untouched.projectId}/prd`)
    await expect(editor).toBeVisible({ timeout: 30_000 })
    await expect(page.getByText(paragraph)).toHaveCount(0)

    expectCleanConsole(consoleLog)
  })

  test('task view selection and admin filters survive reloads', async ({ page }) => {
    const account = await createAccount({ isAdmin: true })
    const { projectId } = await createCompletedProject(account, 'views')
    await signIn(page.context(), account)
    const consoleLog = collectConsole(page)

    await gotoApp(page, `/projects/${projectId}/tasks`)
    const board = page.getByRole('tab', { name: 'Board' })
    await board.click()
    await expect(board).toHaveAttribute('aria-selected', 'true')
    await expect.poll(() => findBuildView(projectId), { timeout: 20_000 }).toBe('kanban')
    await page.reload({ waitUntil: 'load' })
    await expect(board).toHaveAttribute('aria-selected', 'true')

    await gotoApp(page, '/admin/users?plan=pro&status=active')
    await expect(page.getByRole('heading', { name: 'Users', level: 1 })).toBeVisible({
      timeout: 20_000,
    })
    await page.reload({ waitUntil: 'load' })
    await expect(page).toHaveURL(/\/admin\/users\?.*plan=pro/)
    await expect(page).toHaveURL(/status=active/)
    await expect(page.getByRole('combobox', { name: 'Filter by plan' })).toHaveValue('pro')
    await expect(page.getByRole('combobox', { name: 'Filter by account status' })).toHaveValue(
      'active',
    )

    expectCleanConsole(consoleLog)
  })

  test('Build keeps a change made during a save and writes a failed one on retry', async ({
    page,
  }) => {
    const account = await createAccount()
    const { projectId } = await createCompletedProject(account, 'saving')
    await signIn(page.context(), account)
    await gotoApp(page, `/projects/${projectId}/tasks`)
    const open = (view: string) => page.getByRole('tab', { name: view }).click()
    await expect(page.getByRole('tab', { name: 'Phases' })).toHaveAttribute('aria-selected', 'true')

    // Hold the first save until the user has already moved on.
    let release = () => {}
    const held = new Promise<void>((resolve) => (release = resolve))
    let requests = 0
    await page.route('**/_serverFn/**', async (route) => {
      if (route.request().postData()?.includes('activeView')) {
        requests += 1
        if (requests === 1) await held
      }
      await route.continue()
    })
    await open('Board')
    await expect.poll(() => requests).toBe(1)
    await open('Map')
    release()
    await expect.poll(() => findBuildView(projectId), { timeout: 20_000 }).toBe('canvas')
    await page.unrouteAll({ behavior: 'wait' })

    // Without a connection the change stays on screen until the retry saves it.
    await page.route('**/_serverFn/**', (route) =>
      route.request().method() === 'POST' ? route.abort() : route.continue(),
    )
    await open('Board')
    const retry = page.getByRole('button', { name: 'Retry save' })
    await expect(retry).toBeVisible({ timeout: 20_000 })
    expect(await findBuildView(projectId)).toBe('canvas')
    await page.unrouteAll({ behavior: 'wait' })
    await retry.click()
    await expect.poll(() => findBuildView(projectId), { timeout: 20_000 }).toBe('kanban')
    await expect(retry).toBeHidden()
    await page.reload({ waitUntil: 'load' })
    await expect(page.getByRole('tab', { name: 'Board' })).toHaveAttribute('aria-selected', 'true')
  })

  test('a missing or foreign project shows an unavailable state instead of its content', async ({
    page,
  }) => {
    const foreign = await createCompletedProject(await createAccount(), 'foreign')
    await signIn(page.context(), await createAccount())
    const consoleLog = collectConsole(page)

    for (const path of ['/projects/proj-does-not-exist', `/projects/${foreign.projectId}/prd`]) {
      await gotoApp(page, path)
      await expect(page.getByRole('heading', { name: 'Project not found' })).toBeVisible({
        timeout: 20_000,
      })
      await expect(page.getByText(foreign.project.name)).toHaveCount(0)
    }
    await page
      .getByRole('link', { name: /Back to All projects/ })
      .first()
      .click()
    await expect(page).toHaveURL(/\/app$/)

    expectCleanConsole(consoleLog)
  })

  test('double-clicking Subscribe creates one pending payment only', async ({ page }) => {
    const account = await createAccount({ planId: 'free' })
    await signIn(page.context(), account)
    await completePaymentWindow(page)
    const consoleLog = collectConsole(page)

    await gotoApp(page, '/settings/billing/plans')
    await page
      .getByRole('dialog', { name: 'Choose your plan' })
      .getByRole('article')
      .filter({ has: page.getByRole('heading', { name: 'Pro', exact: true }) })
      .getByRole('button', { name: 'Upgrade' })
      .click()
    await page.getByRole('button', { name: 'Continue to checkout' }).click()
    await expect(page.getByRole('button', { name: 'Subscribe' })).toBeVisible()

    await page.getByRole('button', { name: 'Subscribe' }).dblclick()
    await expect(page).toHaveURL(/\/settings\/billing\/payments\//)
    const orders = await findPaymentOrders(account.accountId)
    expect(orders.map(({ status }) => status)).toEqual(['pending'])
    expect((await findSubscription(account.accountId))?.planId ?? 'free').toBe('free')

    await page.reload({ waitUntil: 'load' })
    await expect(page.getByRole('heading', { name: 'Payment pending' })).toBeVisible()
    expect(await findPaymentOrders(account.accountId)).toHaveLength(1)

    expectCleanConsole(consoleLog)
  })
})
