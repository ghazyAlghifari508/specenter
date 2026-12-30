import { expect, test, type Page } from '@playwright/test'
import { createP08PlanningProject } from '../unit/p08-project-fixture'
import { collectConsole, expectCleanConsole, gotoApp } from './helpers'
import { createAccount, createCompletedProject, signIn } from './support/accounts'
import { PROPOSED_SECTION } from './support/ai-answers'

test.describe.configure({ timeout: 120_000 })

const INSTRUCTION = 'Add recurring approval rules for weekly reservations.'

async function openWorkspace(page: Page, artifact: string) {
  const account = await createAccount()
  const { projectId } = await createCompletedProject(account, 'workspace')
  await signIn(page.context(), account)
  await gotoApp(page, `/projects/${projectId}/${artifact}`)
  return projectId
}

/** The document text without the empty line the editor keeps for the cursor. */
async function specText(page: Page) {
  return (await specEditor(page).innerText()).trimEnd()
}

async function requestSpecChange(page: Page) {
  const assistant = page.getByRole('complementary', { name: 'AI assistant' })
  await assistant
    .getByRole('textbox', { name: 'Ask anything about your project' })
    .fill(INSTRUCTION)
  await assistant.getByRole('button', { name: 'Send message' }).click()
  await assistant.getByRole('button', { name: 'Review', exact: true }).click({ timeout: 40_000 })
  await expect(page.getByRole('button', { name: 'Apply changes' })).toBeVisible()
  return assistant
}

function specEditor(page: Page) {
  return page.getByRole('textbox', { name: /Product Specification editor$/ })
}

test.describe('Scope canvas and Spec', () => {
  test('canvas opens capability details, collapses a branch, and zooms without losing nodes', async ({
    page,
  }) => {
    const account = await createAccount()
    const { projectId } = await createP08PlanningProject(account, 'canvas')
    await signIn(page.context(), account)
    const consoleLog = collectConsole(page)
    await gotoApp(page, `/projects/${projectId}/features`)

    const canvas = page.getByRole('application')
    await expect(canvas.getByText('Record plantings')).toBeVisible({ timeout: 30_000 })
    await expect(page.getByRole('button', { name: 'Generate Spec' })).toBeVisible()

    await canvas.getByText('Record plantings').click()
    const inspector = page.getByRole('complementary', { name: 'Node inspector' })
    await expect(inspector.getByRole('heading', { name: 'Record plantings' })).toBeVisible()
    await expect(inspector.getByText('Must have')).toBeVisible()
    await inspector.getByRole('button', { name: 'Close inspector' }).click()
    await expect(inspector).toBeHidden()

    await canvas.getByRole('button', { name: 'Collapse Plot management' }).click()
    await expect(canvas.getByText('Record plantings')).toHaveCount(0)
    await canvas.getByRole('button', { name: 'Expand Plot management' }).click()
    await expect(canvas.getByText('Record plantings')).toBeVisible()

    const zoom = page.getByRole('button', { name: 'Zoom level presets' })
    const before = (await zoom.textContent()) ?? ''
    await page.getByRole('button', { name: 'Zoom out' }).click()
    await expect(zoom).not.toHaveText(before)
    await expect(canvas.getByText('Plot management')).toBeVisible()
    await expect(canvas.getByText('Record plantings')).toBeVisible()

    expectCleanConsole(consoleLog)
  })

  test('Spec proposal diff applies once and keeps the existing criteria', async ({ page }) => {
    await openWorkspace(page, 'prd')
    const consoleLog = collectConsole(page)
    await expect(specEditor(page)).toBeVisible({ timeout: 30_000 })
    await expect(page.getByRole('heading', { name: PROPOSED_SECTION })).toHaveCount(0)

    const assistant = await requestSpecChange(page)
    await expect(
      page
        .getByRole('navigation', { name: 'Changed sections' })
        .getByRole('button', { name: PROPOSED_SECTION }),
    ).toHaveCount(1)
    await page.getByRole('button', { name: 'Side-by-side' }).click()
    await expect(page.getByText('Original document').first()).toBeVisible()
    await expect(page.getByText('Proposed document').first()).toBeVisible()
    await page.getByRole('button', { name: 'Apply changes' }).click()
    await expect(assistant.getByText('Applied to Spec')).toBeVisible({ timeout: 20_000 })
    await expect(assistant.getByRole('button', { name: 'Apply', exact: true })).toHaveCount(0)

    // The change is stored, once.
    await page.reload({ waitUntil: 'load' })
    await expect(specEditor(page).getByRole('heading', { name: PROPOSED_SECTION })).toHaveCount(1, {
      timeout: 30_000,
    })
    await expect(specEditor(page).getByText(INSTRUCTION)).toHaveCount(1)

    await page
      .getByRole('navigation', { name: 'Workspace artifacts' })
      .getByRole('button', { name: /^Acceptance Criteria/ })
      .click()
    await expect(page).toHaveURL(/\/ac$/)
    await expect(page.getByText('AC-1.1').first()).toBeVisible({ timeout: 20_000 })
    await expect(page.getByRole('button', { name: 'Review affected criteria' })).toBeVisible()

    expectCleanConsole(consoleLog)
  })

  test('Spec discards a proposal without changing the document and restores a version', async ({
    page,
  }) => {
    await openWorkspace(page, 'prd')
    const consoleLog = collectConsole(page)
    await expect(specEditor(page)).toBeVisible({ timeout: 30_000 })
    const original = await specText(page)

    const assistant = await requestSpecChange(page)
    await page.getByRole('button', { name: 'Discard', exact: true }).last().click()
    await expect(assistant.getByText('Discarded').first()).toBeVisible()
    expect(await specText(page)).toBe(original)

    await requestSpecChange(page)
    await page.getByRole('button', { name: 'Apply changes' }).click()
    const added = specEditor(page).getByRole('heading', { name: PROPOSED_SECTION })
    await expect(added).toBeVisible({ timeout: 20_000 })

    await page.getByRole('button', { name: 'Version History' }).click()
    const versions = page.getByRole('complementary', { name: 'Workspace secondary panel' })
    await versions
      .getByRole('button')
      .filter({ has: page.locator('time') })
      .last()
      .click()
    await page
      .getByRole('button', { name: /^Restore/ })
      .first()
      .click()
    const dialog = page.getByRole('dialog', { name: 'Restore this version?' })
    await dialog.getByRole('button', { name: /Restore/ }).click()
    await expect(dialog).toBeHidden({ timeout: 20_000 })
    await expect(added).toHaveCount(0)

    await page.reload({ waitUntil: 'load' })
    await expect(specEditor(page)).toBeVisible({ timeout: 30_000 })
    expect(await specText(page)).toBe(original)

    expectCleanConsole(consoleLog)
  })
})

test.describe('Acceptance Criteria and Build', () => {
  test('acceptance criteria are grouped by capability and can be sent to the assistant', async ({
    page,
  }) => {
    await openWorkspace(page, 'ac')
    const consoleLog = collectConsole(page)

    await expect(page.getByRole('heading', { name: '1. Record plantings' })).toHaveCount(1, {
      timeout: 30_000,
    })
    const outline = page.getByRole('navigation', { name: 'On this page' })
    await expect(outline.getByRole('button', { name: 'Record plantings' })).toHaveCount(1)
    await expect(page.getByText('The planting is saved and listed under the plot.')).toBeVisible()

    await page.getByRole('button', { name: 'Ask AI to revise AC-001' }).click()
    await expect(
      page.getByRole('textbox', { name: 'Ask anything about your project' }),
    ).toHaveValue(/AC-001/)

    expectCleanConsole(consoleLog)
  })

  test('task rows have no status dropdown while Phases, Board, and Map stay in sync', async ({
    page,
  }) => {
    await openWorkspace(page, 'tasks')
    const consoleLog = collectConsole(page)
    const title = 'Implement: Validate planting quantity'

    await expect(page.getByRole('button', { name: title })).toBeVisible({ timeout: 30_000 })
    await expect(page.getByRole('button', { name: /^Status for/ })).toHaveCount(0)

    await page.getByRole('tab', { name: 'Board' }).click()
    await expect(page.getByText(title).first()).toBeVisible()
    await expect(page.getByText(/^(To do|Not started)$/).first()).toBeVisible()

    await page.getByRole('tab', { name: 'Map' }).click()
    await expect(page.getByRole('button', { name: `T-001: ${title}` })).toBeVisible()

    expectCleanConsole(consoleLog)
  })
})
