import { expect, test, type Page } from '@playwright/test'
import { unzipSync } from 'fflate'
import fs from 'node:fs'
import {
  GOOGLE_USER,
  PROJECTS_KEY,
  collectConsole,
  expectCleanConsole,
  gotoApp,
  readStorage,
} from './helpers'

test.describe.configure({ timeout: 240_000 })
test.use({ permissions: ['clipboard-read', 'clipboard-write'] })

const IDEA = 'Campus equipment reservation app for students to borrow lab gear'

async function answerDiscovery(page: Page) {
  page.setDefaultTimeout(8_000)
  const navLabels = /^(Next|Back|Save & exit|Exit|Skip|Edit idea|Not sure yet|\+ )/
  for (let step = 0; step < 10; step += 1) {
    const heading = await page
      .locator('h1, h2')
      .first()
      .textContent()
      .catch(() => '?')
    console.log('DISCOVERY', step, heading?.slice(0, 60))
    const chooseTechStack = page.getByRole('button', { name: 'Continue to tech stack' })
    if (await chooseTechStack.isVisible().catch(() => false)) {
      console.log('DISCOVERY review reached')
      break
    }
    const checkLabels = page.locator('main label:has(input[type="checkbox"])')
    if ((await checkLabels.count()) > 0) {
      await checkLabels.first().scrollIntoViewIfNeeded()
      await checkLabels.first().click()
    } else {
      const buttons = page.locator('main button')
      const count = await buttons.count()
      for (let index = 0; index < count; index += 1) {
        const button = buttons.nth(index)
        const text = ((await button.textContent()) ?? '').trim()
        if (text.length === 0 || navLabels.test(text)) continue
        if (await button.isEnabled()) {
          await button.click()
          break
        }
      }
    }
    const textarea = page.locator('main textarea')
    if ((await textarea.count()) > 0 && (await textarea.first().inputValue()) === '') {
      await textarea
        .first()
        .fill('Students reserve lab equipment for weekly slots with staff approval.')
    }
    const next = page.getByRole('button', { name: /^Next$/ })
    if (await next.isEnabled().catch(() => false)) {
      await next.click()
      await page.waitForTimeout(250)
    }
  }
  await page.getByRole('button', { name: 'Continue to tech stack' }).click()
  page.setDefaultTimeout(30_000)
}

test('golden journey A: landing idea through implementation and export', async ({ page }) => {
  const consoleLog = collectConsole(page)

  console.log('STEP landing')
  // Landing idea handoff
  await gotoApp(page, '/')
  await page.getByPlaceholder('Describe the app you want to build').first().fill(IDEA)
  await page.getByRole('button', { name: 'Submit app idea' }).first().click()
  await expect(page).toHaveURL(/\/register$/)
  await page.getByRole('button', { name: 'Continue with Google' }).click()
  await expect(page).toHaveURL(/\/onboarding/)
  await page.getByRole('button', { name: 'Skip onboarding' }).click()
  await expect(page).toHaveURL(/\/projects\/new$/)

  const composer = page.getByRole('textbox', { name: 'Project idea description' })
  await expect(composer).toHaveValue(IDEA)
  await expect(page.getByText('Idea carried over from landing page')).toBeVisible()
  await page.getByRole('button', { name: 'Start planning' }).click()

  console.log('STEP discovery')
  // Discovery
  await expect(page).toHaveURL(/\/projects\/.+?\/discovery$/)
  await expect(page.getByRole('heading', { name: /What is the main focus/i })).toBeVisible()
  await expect(page.getByText(/Campus Equipment/i).first()).toBeVisible()
  await answerDiscovery(page)

  console.log('STEP tech stack')
  // Tech stack
  await expect(page).toHaveURL(/\/tech-stack$/)
  await expect(page.getByRole('heading', { name: 'Choose your tech stack' })).toBeVisible()
  await page.getByRole('button', { name: /Generate features/ }).click()
  await expect(page).toHaveURL(/\/features$/, { timeout: 60_000 })
  await expect(page.getByRole('button', { name: /Generate PRD/ })).toBeVisible({
    timeout: 30_000,
  })

  console.log('STEP features')
  // Feature canvas → PRD
  await page.getByRole('button', { name: /Generate PRD/ }).click()
  await expect(page).toHaveURL(/\/prd$/, { timeout: 60_000 })
  await expect(page.getByText('How can I help with your PRD?')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByRole('navigation', { name: 'On this page' })).toBeVisible()

  console.log('STEP prd')
  // PRD → AC
  await page.getByRole('button', { name: /Generate AC/ }).click()
  await expect(page).toHaveURL(/\/ac$/, { timeout: 60_000 })
  await expect(page.getByRole('heading', { name: 'Acceptance criteria' })).toBeVisible()

  console.log('STEP ac')
  // AC → Build
  await page.getByRole('button', { name: /Generate build plan/ }).click()
  await expect(page).toHaveURL(/\/tasks/, { timeout: 60_000 })
  await expect(page.getByText('T-001').first()).toBeVisible({ timeout: 30_000 })

  const projectUrl = new URL(page.url())
  const projectId = projectUrl.pathname.split('/')[2]!
  const projects = await readStorage<{
    owners: Record<string, { projects: Array<{ id: string; name: string; description: string }> }>
  }>(page, PROJECTS_KEY)
  const created = (projects?.owners[GOOGLE_USER.id]?.projects ?? []).filter(
    (project) => project.description === IDEA,
  )
  expect(created).toHaveLength(1)
  expect(created[0]?.id).toBe(projectId)

  console.log('STEP tasks')
  // Canvas, List, and Kanban share the same task collection.
  const firstTaskTitle = await page.getByText('T-001').first().textContent()
  expect(firstTaskTitle).toContain('T-001')
  await page.getByRole('tab', { name: 'List' }).click()
  await expect(page.getByText('T-001').first()).toBeVisible()
  await page.getByRole('tab', { name: 'Kanban' }).click()
  await expect(page.getByText('T-001').first()).toBeVisible()

  // Reload preserves the committed task workspace.
  await page.reload({ waitUntil: 'load' })
  await expect(page.getByText('T-001')).toBeVisible()

  console.log('STEP implement')
  // Implementation handoff and clipboard
  await page.getByRole('button', { name: 'Implementation actions' }).click()
  await page.getByRole('menuitem', { name: /Implement with AI/ }).click()
  await expect(page).toHaveURL(/\/implement$/)
  await expect(page.getByRole('heading', { name: 'Implement with AI' })).toBeVisible({
    timeout: 20_000,
  })
  await expect(page.getByText('Copy the implementation prompt')).toBeVisible({
    timeout: 20_000,
  })
  await page.getByRole('button', { name: 'Copy prompt' }).click()
  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible()
  const clipboard = await page.evaluate(() => navigator.clipboard.readText())
  expect(clipboard).toContain('Campus Equipment')
  expect(clipboard).toContain('Specenter')

  console.log('STEP export')
  // Return to the task workspace and export through the shared topbar.
  await page
    .locator('header')
    .getByRole('button', { name: /Back to workspace/ })
    .click()
  await expect(page).toHaveURL(/\/tasks/)
  await page.getByRole('button', { name: 'Export', exact: true }).click()
  await expect(page).toHaveURL(/\/export$/)
  await expect(page.getByText('Include in export')).toBeVisible()
  const downloadPromise = page.waitForEvent('download', { timeout: 30_000 })
  await page.getByRole('button', { name: 'Download ZIP' }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toMatch(/\.zip$/)
  const downloadPath = await download.path()
  expect(downloadPath).toBeTruthy()
  const archive = unzipSync(fs.readFileSync(downloadPath!))
  const entryNames = Object.keys(archive)
  expect(entryNames.some((name) => name.endsWith('prd.md'))).toBe(true)
  expect(entryNames.some((name) => name.endsWith('acceptance-criteria.md'))).toBe(true)
  expect(entryNames.some((name) => name.endsWith('tasks.md'))).toBe(true)
  const prdEntry = entryNames.find((name) => name.endsWith('prd.md'))!
  const prdContent = new TextDecoder().decode(archive[prdEntry])
  expect(prdContent).toContain('Campus Equipment')

  expectCleanConsole(consoleLog)
})
