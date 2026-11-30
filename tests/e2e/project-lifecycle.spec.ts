import { expect, test } from '@playwright/test'
import {
  GOOGLE_USER,
  collectConsole,
  expectCleanConsole,
  gotoApp,
  seedCompletedProject,
  seedSession,
} from './helpers'

test.describe.configure({ timeout: 120_000 })

test.describe('Project lifecycle', () => {
  test('rename, archive with undo, restore, and scoped delete keep one stable identity', async ({
    page,
  }) => {
    await seedSession(page.context(), GOOGLE_USER, 'completed')
    await seedCompletedProject(page.context())
    const consoleLog = collectConsole(page)

    await gotoApp(page, '/app')
    await expect(page.getByRole('heading', { name: 'All projects' })).toBeVisible({
      timeout: 30_000,
    })
    await expect(page.getByRole('link', { name: 'Fintrack' })).toBeVisible()

    // Rename
    await page.getByRole('button', { name: 'Actions for Fintrack' }).click()
    await page.getByRole('menuitem', { name: 'Rename' }).click()
    const renameDialog = page.getByRole('dialog')
    await renameDialog.getByLabel('Project name').fill('Fintrack QA')
    await renameDialog.getByRole('button', { name: /Save/ }).click()
    await expect(page.getByRole('link', { name: 'Fintrack QA' })).toBeVisible()
    await page.reload({ waitUntil: 'load' })
    await expect(page.getByRole('link', { name: 'Fintrack QA' })).toBeVisible()

    // Archive + Undo
    await page.getByRole('button', { name: 'Actions for Fintrack QA' }).click()
    await page.getByRole('menuitem', { name: 'Archive' }).click()
    await expect(page.getByText('Project archived.').first()).toBeVisible()
    await expect(page.getByRole('link', { name: 'Fintrack QA' })).toHaveCount(0)
    await page.getByRole('button', { name: /Undo archiving Fintrack QA/ }).click()
    await expect(page.getByRole('link', { name: 'Fintrack QA' })).toBeVisible()

    // Archive again and restore from the archive library
    await page.getByRole('button', { name: 'Actions for Fintrack QA' }).click()
    await page.getByRole('menuitem', { name: 'Archive' }).click()
    await expect(page.getByText('Project archived.').first()).toBeVisible()
    await gotoApp(page, '/app/archived')
    await expect(page.getByText('Fintrack QA').first()).toBeVisible()
    await page.getByRole('button', { name: 'Actions for Fintrack QA' }).click()
    await page.getByRole('menuitem', { name: 'Restore' }).click()
    await expect(page.getByText('Fintrack QA')).toHaveCount(0)
    await gotoApp(page, '/app')
    await expect(page.getByRole('link', { name: 'Fintrack QA' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Fintrack QA' })).toHaveAttribute(
      'href',
      /\/projects\/proj_fintrack/,
    )

    // Scoped delete of a different disposable synthetic project
    await page.getByRole('button', { name: 'Actions for Campus Hub' }).click()
    await page.getByRole('menuitem', { name: 'Delete' }).click()
    const deleteDialog = page.getByRole('alertdialog')
    await expect(deleteDialog.getByText('Delete project?')).toBeVisible()
    await deleteDialog.getByRole('button', { name: 'Delete' }).click()
    await expect(page.getByRole('link', { name: 'Campus Hub' })).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Fintrack QA' })).toBeVisible()

    expectCleanConsole(consoleLog)
  })
})
