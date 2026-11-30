import { expect, test } from '@playwright/test'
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

const PROJECT = 'proj_campus_equipment_1'

test.describe('Persistence, isolation, and repeated actions', () => {
  test('PRD edits persist across reload and remain scoped to their project', async ({ page }) => {
    await seedSession(page.context(), GOOGLE_USER, 'completed')
    await seedCompletedProject(page.context())
    const consoleLog = collectConsole(page)

    await gotoApp(page, `/projects/${PROJECT}/prd`)
    const editor = page.locator('[contenteditable="true"]').first()
    await expect(editor).toBeVisible({ timeout: 30_000 })
    await editor.click()
    await page.keyboard.press('Control+End')
    await page.keyboard.press('Enter')
    await page.keyboard.type('QA persisted paragraph for the campus equipment workspace.')
    await expect(page.getByText('Saved.', { exact: true }).first()).toBeVisible({
      timeout: 20_000,
    })

    await page.reload({ waitUntil: 'load' })
    await expect(
      page.getByText('QA persisted paragraph for the campus equipment workspace.').first(),
    ).toBeVisible({ timeout: 30_000 })

    await gotoApp(page, '/projects/proj_fintrack/prd')
    await expect(page.getByText('QA persisted paragraph', { exact: false })).toHaveCount(0)

    expectCleanConsole(consoleLog)
  })

  test('task view selection and admin filters survive reloads', async ({ page }) => {
    await seedSession(page.context(), GOOGLE_USER, 'completed')
    await seedCompletedProject(page.context())
    const consoleLog = collectConsole(page)

    await gotoApp(page, `/projects/${PROJECT}/tasks`)
    await expect(page.getByText('T-001').first()).toBeVisible({ timeout: 30_000 })
    await page.getByRole('tab', { name: 'Kanban' }).click()
    await expect(page.getByRole('tab', { name: 'Kanban' })).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByText('Saved.', { exact: true }).first()).toBeVisible({
      timeout: 20_000,
    })
    await page.reload({ waitUntil: 'load' })
    await expect(page.getByRole('tab', { name: 'Kanban' })).toHaveAttribute('aria-selected', 'true')

    await gotoApp(page, '/admin/users?plan=pro&status=active')
    await expect(page.getByRole('heading', { name: 'Users' })).toBeVisible({ timeout: 20_000 })
    await page.reload({ waitUntil: 'load' })
    await expect(page).toHaveURL(/\/admin\/users\?.*plan=pro/)
    await expect(page).toHaveURL(/status=active/)
    await expect(page.getByRole('heading', { name: 'Users' })).toBeVisible()

    expectCleanConsole(consoleLog)
  })

  test('invalid project records show an unavailable state instead of another project', async ({
    page,
  }) => {
    await seedSession(page.context(), GOOGLE_USER, 'completed')
    await seedCompletedProject(page.context())
    const consoleLog = collectConsole(page)

    await gotoApp(page, '/projects/proj-does-not-exist')
    await expect(page.getByRole('heading', { name: 'Project not found' })).toBeVisible({
      timeout: 20_000,
    })
    await expect(page.getByText('Campus Equipment')).toHaveCount(0)
    await expect(page.getByText('Fintrack')).toHaveCount(0)
    await page
      .getByRole('link', { name: /Back to All projects/ })
      .first()
      .click()
    await expect(page).toHaveURL(/\/app$/)

    expectCleanConsole(consoleLog)
  })

  test('double-clicking Subscribe creates one pending payment only', async ({ page }) => {
    await seedSession(page.context(), GOOGLE_USER, 'completed')
    await seedCompletedProject(page.context())
    const consoleLog = collectConsole(page)

    await gotoApp(page, '/settings/billing/plans')
    await page.getByRole('button', { name: 'Upgrade' }).first().click()
    await page.getByRole('button', { name: 'Continue to checkout' }).click()
    await expect(page.getByRole('button', { name: 'Subscribe' })).toBeVisible()

    await page.getByRole('button', { name: 'Subscribe' }).dblclick()
    await expect(page).toHaveURL(/\/settings\/billing\/payments\//)
    const billing = await page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key) ?? 'null'),
      BILLING_KEY,
    )
    const account = billing.accounts[GOOGLE_USER.id]
    expect(account.payments).toHaveLength(1)
    expect(account.payments[0].status).toBe('pending')
    expect(account.transactions).toHaveLength(1)
    expect(account.subscription.planId).toBe('free')

    await page.reload({ waitUntil: 'load' })
    const reloaded = await page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key) ?? 'null'),
      BILLING_KEY,
    )
    expect(reloaded.accounts[GOOGLE_USER.id].payments).toHaveLength(1)

    expectCleanConsole(consoleLog)
  })
})
