import { expect, test, type Page } from '@playwright/test'
import {
  GOOGLE_USER,
  collectConsole,
  expectCleanConsole,
  gotoApp,
  seedCompletedProject,
  seedSession,
} from './helpers'

test.describe.configure({ timeout: 120_000 })

const PROJECT = 'proj_campus_equipment_1'

async function openWorkspace(page: Page, artifact: string) {
  await seedSession(page.context(), GOOGLE_USER, 'completed')
  await seedCompletedProject(page.context())
  await gotoApp(page, `/projects/${PROJECT}/${artifact}`)
}

test.describe('Feature Canvas and PRD', () => {
  test('canvas renames a feature, undoes it, and zooms without losing nodes', async ({ page }) => {
    await openWorkspace(page, 'features')
    const consoleLog = collectConsole(page)

    await expect(page.getByText('Core Application').first()).toBeVisible({ timeout: 30_000 })
    await expect(page.getByRole('button', { name: 'Generate PRD' })).toBeVisible()

    await page.getByRole('button', { name: 'Actions for Create' }).click()
    await page.getByRole('menuitem', { name: 'Rename' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Name').fill('Create bookings')
    await dialog.getByRole('button', { name: 'Save name' }).click()
    await expect(page.getByText('Create bookings').first()).toBeVisible()
    await expect(page.getByRole('button', { name: 'Undo' })).toBeEnabled()
    await page.getByRole('button', { name: 'Undo' }).click()
    await expect(page.getByText('Create bookings')).toHaveCount(0)

    const zoomButton = page.getByRole('button', { name: /Zoom level presets/ })
    const before = (await zoomButton.textContent()) ?? ''
    await page.getByRole('button', { name: 'Zoom in' }).click()
    await expect(zoomButton).not.toHaveText(before)
    await expect(page.getByText('Core Application').first()).toBeVisible()

    expectCleanConsole(consoleLog)
  })

  test('PRD proposal diff applies once and marks Acceptance Criteria for review', async ({
    page,
  }) => {
    await openWorkspace(page, 'prd')
    const consoleLog = collectConsole(page)

    const assistant = page.getByRole('textbox', { name: 'PRD Assistant instruction' })
    await expect(assistant).toBeVisible({ timeout: 30_000 })
    await assistant.fill('Add recurring approval rules for weekly reservations.')
    await page.getByRole('button', { name: 'Send instruction' }).click()

    await page.getByRole('button', { name: 'Review changes' }).click({ timeout: 40_000 })
    await expect(page.getByText('Review proposed changes')).toBeVisible()
    await page.getByRole('button', { name: 'Side-by-side' }).click()
    await expect(page.getByText('Original document')).toBeVisible()
    await expect(page.getByText('Proposed document')).toBeVisible()
    await page.getByRole('button', { name: 'Apply changes' }).click()
    await expect(page.getByText('Applied to PRD')).toBeVisible({ timeout: 20_000 })

    await page
      .getByRole('navigation', { name: 'Workspace artifacts' })
      .getByRole('button', { name: /Acceptance Criteria/ })
      .click()
    await expect(page).toHaveURL(/\/ac$/)
    await expect(page.getByText(/Acceptance criteria need review/i)).toBeVisible({
      timeout: 20_000,
    })

    // Existing criteria remain available after the upstream change.
    await expect(page.getByText('AC-01').first()).toBeVisible()

    expectCleanConsole(consoleLog)
  })

  test('PRD discards a proposal without changing the document and restores a version', async ({
    page,
  }) => {
    await openWorkspace(page, 'prd')
    const consoleLog = collectConsole(page)

    const assistant = page.getByRole('textbox', { name: 'PRD Assistant instruction' })
    await expect(assistant).toBeVisible({ timeout: 30_000 })
    await assistant.fill('Add recurring booking rules for weekly reservations.')
    await page.getByRole('button', { name: 'Send instruction' }).click()
    await page.getByRole('button', { name: 'Review changes' }).click({ timeout: 40_000 })
    await page.getByRole('button', { name: 'Discard' }).click()
    await expect(page.getByText('Discarded').first()).toBeVisible()

    await page.getByRole('button', { name: 'Version History' }).first().click()
    await expect(page.getByLabel('Close version history')).toBeVisible()
    const versionRow = page
      .getByRole('button', { name: /Initial PRD|PRD update|Restored version/ })
      .first()
    await versionRow.click()
    await expect(page.getByText(/Viewing version from/i)).toBeVisible()
    await expect(page.getByText('(Read-only)')).toBeVisible()
    await page.getByRole('button', { name: 'Restore this version' }).click()
    await expect(page.getByText(/Restore this version\?/i)).toBeVisible()
    const confirm = page
      .getByRole('dialog')
      .getByRole('button', { name: /Restore|Confirm|Yes/i })
      .last()
    await confirm.click()
    await expect(page.getByText(/Viewing version from/i)).toBeHidden({ timeout: 20_000 })

    expectCleanConsole(consoleLog)
  })
})

test.describe('Acceptance Criteria and Task Workspace', () => {
  test('AC module filters are unique and coverage opens from real relationships', async ({
    page,
  }) => {
    await openWorkspace(page, 'ac')
    const consoleLog = collectConsole(page)

    await expect(page.getByRole('heading', { name: 'Acceptance criteria' })).toBeVisible({
      timeout: 30_000,
    })
    const moduleOptions = await page
      .locator('select[aria-label="Filter by module"] option')
      .allTextContents()
    expect(new Set(moduleOptions).size).toBe(moduleOptions.length)

    await page.getByRole('button', { name: 'Review coverage' }).click()
    await expect(page.getByRole('dialog').getByText('Requirement coverage')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByText('Requirement coverage')).toBeHidden()

    await page
      .getByRole('button', { name: /Open source/ })
      .first()
      .click()
    await expect(page.getByRole('dialog').getByText('Source requirement')).toBeVisible()
    await page.keyboard.press('Escape')

    expectCleanConsole(consoleLog)
  })

  test('task mutations synchronize across Canvas, List, and Kanban with the dependency warning', async ({
    page,
  }) => {
    await openWorkspace(page, 'tasks')
    const consoleLog = collectConsole(page)

    await expect(page.getByText('T-001').first()).toBeVisible({ timeout: 30_000 })

    await page.getByRole('button', { name: 'Add task' }).first().click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Title').fill('Add booking approval step')
    await dialog.getByLabel('Objective').fill('Approve reservations before pickup.')
    await dialog.getByRole('button', { name: 'Add task' }).click()
    await expect(page.getByText('Add booking approval step').first()).toBeVisible()

    await page.getByRole('tab', { name: 'List' }).click()
    await expect(page.getByText('Add booking approval step').first()).toBeVisible()
    await page.getByRole('tab', { name: 'Kanban' }).click()
    await expect(page.getByText('Add booking approval step').first()).toBeVisible()

    // Status change propagates to the shared task collection.
    await page.getByRole('tab', { name: 'Canvas' }).click()
    await page.getByRole('group', { name: /T-001/ }).click()
    const inspector = page.locator('aside[aria-label="Task details"]')
    await inspector.getByRole('button', { name: 'To do', exact: true }).click()
    await page.getByRole('menuitem', { name: 'In progress' }).click()
    await expect(page.getByRole('group', { name: /T-001/ }).getByText('In progress')).toBeVisible()
    await page.getByRole('tab', { name: 'List' }).click()
    await expect(page.getByText('In progress').first()).toBeVisible()

    // Marking a task Done with unfinished prerequisites keeps the approved warning.
    await page.getByRole('tab', { name: 'Canvas' }).click()
    await expect(page.getByRole('group', { name: /T-001/ }).getByText('In progress')).toBeVisible()

    expectCleanConsole(consoleLog)
  })

  test('marking a task Done with unfinished prerequisites keeps the approved warning', async ({
    page,
  }) => {
    await openWorkspace(page, 'tasks')
    const consoleLog = collectConsole(page)

    await expect(page.getByText('T-001').first()).toBeVisible({ timeout: 30_000 })
    await page.getByRole('group', { name: /T-002/ }).click()
    const inspector = page.locator('aside[aria-label="Task details"]')
    await expect(inspector).toBeVisible()
    await inspector.getByRole('button', { name: 'To do', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Done', exact: true }).click()

    await expect(page.getByText('Unfinished prerequisites')).toBeVisible()
    await expect(page.getByText(/incomplete prerequisites/i).first()).toBeVisible()
    await page.getByRole('button', { name: 'Mark Done anyway' }).click()
    await expect(page.getByRole('group', { name: /T-002/ }).getByText('Done')).toBeVisible()
    await expect(page.getByRole('group', { name: /T-002/ }).getByText('Review')).toBeVisible()

    expectCleanConsole(consoleLog)
  })
})
