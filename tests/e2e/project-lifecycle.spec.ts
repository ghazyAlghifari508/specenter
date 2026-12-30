import { expect, test } from '@playwright/test'
import { createP08PlanningProject } from '../unit/p08-project-fixture'
import { collectConsole, expectCleanConsole, gotoApp } from './helpers'
import { createAccount, signIn } from './support/accounts'
import { findProjects } from './support/records'

test.describe.configure({ timeout: 120_000 })

test.describe('Project lifecycle', () => {
  test('rename, archive with undo, restore, and scoped delete keep one stable identity', async ({
    page,
  }) => {
    const account = await createAccount()
    const kept = await createP08PlanningProject(account, 'kept')
    const disposable = await createP08PlanningProject(account, 'disposable')
    await signIn(page.context(), account)
    const consoleLog = collectConsole(page)

    await gotoApp(page, '/app')
    await expect(page.getByRole('heading', { name: 'All projects' })).toBeVisible({
      timeout: 30_000,
    })
    await expect(page.getByRole('link', { name: kept.projectName })).toBeVisible()

    // Rename
    await page.getByRole('button', { name: `Actions for ${kept.projectName}` }).click()
    await page.getByRole('menuitem', { name: 'Rename' }).click()
    const renameDialog = page.getByRole('dialog')
    await renameDialog.getByLabel('Project name').fill('Garden QA')
    await renameDialog.getByRole('button', { name: /Save/ }).click()
    await expect(page.getByRole('link', { name: 'Garden QA' })).toBeVisible()
    await page.reload({ waitUntil: 'load' })
    await expect(page.getByRole('link', { name: 'Garden QA' })).toBeVisible()

    // Archive + Undo
    await page.getByRole('button', { name: 'Actions for Garden QA' }).click()
    await page.getByRole('menuitem', { name: 'Archive' }).click()
    await expect(page.getByText('Project archived.').first()).toBeVisible()
    await expect(page.getByRole('link', { name: 'Garden QA' })).toHaveCount(0)
    await page.getByRole('button', { name: /Undo archiving Garden QA/ }).click()
    await expect(page.getByRole('link', { name: 'Garden QA' })).toBeVisible()

    // Archive again and restore from the archive library
    await page.getByRole('button', { name: 'Actions for Garden QA' }).click()
    await page.getByRole('menuitem', { name: 'Archive' }).click()
    await expect(page.getByText('Project archived.').first()).toBeVisible()
    await gotoApp(page, '/app/archived')
    await expect(page.getByText('Garden QA').first()).toBeVisible()
    await page.getByRole('button', { name: 'Actions for Garden QA' }).click()
    await page.getByRole('menuitem', { name: 'Restore' }).click()
    await expect(page.getByText('Garden QA')).toHaveCount(0)
    await gotoApp(page, '/app')
    await expect(page.getByRole('link', { name: 'Garden QA' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Garden QA' })).toHaveAttribute(
      'href',
      new RegExp(`/projects/${kept.projectId}`),
    )

    // Scoped delete of a different disposable synthetic project
    await page.getByRole('button', { name: `Actions for ${disposable.projectName}` }).click()
    await page.getByRole('menuitem', { name: 'Delete' }).click()
    const deleteDialog = page.getByRole('alertdialog')
    await expect(deleteDialog.getByText('Delete project?')).toBeVisible()
    await deleteDialog.getByRole('button', { name: 'Delete' }).click()
    await expect(page.getByRole('link', { name: disposable.projectName })).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Garden QA' })).toBeVisible()

    expect((await findProjects(account.accountId)).map(({ id, name }) => ({ id, name }))).toEqual([
      { id: kept.projectId, name: 'Garden QA' },
    ])

    expectCleanConsole(consoleLog)
  })
})
