import { expect, test, type Page } from '@playwright/test'
import { unzipSync } from 'fflate'
import fs from 'node:fs'
import { collectConsole, expectCleanConsole, gotoApp } from './helpers'
import { approveSignIn, newIdentity } from './support/oauth'
import { findAccountByEmail, findBuildView, findProjects } from './support/records'

test.describe.configure({ timeout: 240_000 })
test.use({ permissions: ['clipboard-read', 'clipboard-write'] })

const IDEA = 'Campus equipment reservation app for students to borrow lab gear'

/** Answers every Discovery question with its first option, until the review. */
async function answerDiscovery(page: Page) {
  const finish = page.getByRole('button', { name: 'Continue to tech stack' })
  const next = page.getByRole('button', { name: 'Next', exact: true })
  for (let step = 0; step < 20; step += 1) {
    await expect(finish.or(next).first()).toBeVisible({ timeout: 30_000 })
    if (await finish.isVisible()) break
    const question = await page.getByRole('heading', { level: 1 }).innerText()
    await page
      .getByRole('main')
      .getByRole('radio')
      .or(page.getByRole('main').getByRole('checkbox'))
      .first()
      .click()
    await next.click()
    await expect(
      finish.or(page.getByRole('heading', { level: 1 }).filter({ hasNotText: question })).first(),
    ).toBeVisible({ timeout: 30_000 })
  }
  await finish.click()
}

test('golden journey A: landing idea through implementation and export', async ({ page }) => {
  const consoleLog = collectConsole(page)
  const identity = newIdentity('Jordan Lee')
  await approveSignIn(page, 'google', identity)

  await test.step('landing idea survives sign-up and onboarding', async () => {
    await gotoApp(page, '/')
    await page.getByRole('textbox', { name: 'Describe your app idea' }).fill(IDEA)
    await page.getByRole('button', { name: 'Submit app idea' }).first().click()
    await expect(page).toHaveURL(/\/register$/)
    await page.getByRole('button', { name: 'Continue with Google' }).click()
    await expect(page).toHaveURL(/\/onboarding/)
    await page.getByRole('button', { name: 'Skip onboarding' }).click()
    await expect(page).toHaveURL(/\/projects\/new$/)
    await expect(page.getByRole('textbox', { name: 'Describe your project idea' })).toHaveValue(
      IDEA,
    )
    await page.getByRole('button', { name: 'Submit app idea' }).click()
  })

  await test.step('Discovery', async () => {
    await expect(page).toHaveURL(/\/projects\/.+?\/discovery$/, { timeout: 60_000 })
    await answerDiscovery(page)
  })

  await test.step('tech stack', async () => {
    await expect(page).toHaveURL(/\/tech-stack$/)
    await page.getByRole('button', { name: /Generate scope/i }).click()
    await expect(page).toHaveURL(/\/features$/, { timeout: 60_000 })
  })

  await test.step('scope to Spec', async () => {
    const canvas = page.getByRole('application')
    await expect(canvas.getByText('Reserve equipment').first()).toBeVisible({ timeout: 60_000 })
    await page.getByRole('button', { name: 'Generate Spec' }).click()
    await expect(page).toHaveURL(/\/prd/, { timeout: 60_000 })
    await expect(page.getByRole('navigation', { name: 'On this page' })).toBeVisible({
      timeout: 60_000,
    })
  })

  await test.step('Spec to acceptance criteria', async () => {
    await page.getByRole('button', { name: 'Generate AC' }).click({ timeout: 60_000 })
    await expect(page).toHaveURL(/\/ac/, { timeout: 60_000 })
    await expect(page.getByText('AC-1.1').first()).toBeVisible({ timeout: 60_000 })
  })

  await test.step('acceptance criteria to Design', async () => {
    await page.getByRole('button', { name: 'Generate Design' }).click({ timeout: 60_000 })
    await expect(page).toHaveURL(/\/design/, { timeout: 60_000 })
    await expect(page.getByRole('article', { name: /^Frame / }).first()).toBeVisible({
      timeout: 60_000,
    })
  })

  const taskTitle = 'Implement: Show available equipment'
  const task = page.getByRole('main').getByRole('button', { name: taskTitle })
  await test.step('Design to Build', async () => {
    await page.getByRole('button', { name: 'Generate build plan' }).click({ timeout: 60_000 })
    await expect(page).toHaveURL(/\/tasks/, { timeout: 60_000 })
    // Every view shows the same task.
    for (const view of ['Map', 'Board', 'Phases']) {
      await page.getByRole('tab', { name: view }).click({ timeout: 60_000 })
      await expect(task).toBeVisible({ timeout: 60_000 })
    }
  })

  await test.step('exactly one project was stored, and the plan survives a reload', async () => {
    const projectId = new URL(page.url()).pathname.split('/')[2]
    const account = await findAccountByEmail(identity.email)
    const projects = await findProjects(account.id)
    expect(projects.map(({ id, description }) => ({ id, description }))).toEqual([
      { id: projectId, description: IDEA },
    ])
    await expect.poll(() => findBuildView(projectId ?? ''), { timeout: 20_000 }).toBe('phases')
    await page.reload({ waitUntil: 'load' })
    await expect(task).toBeVisible({ timeout: 30_000 })
  })

  await test.step('implementation handoff', async () => {
    await page.getByRole('button', { name: 'Implementation actions' }).click()
    await page.getByRole('menuitem', { name: /Implement with AI/ }).click()
    const dialog = page.getByRole('dialog', { name: 'Implement with AI' })
    await dialog.getByRole('button', { name: 'Copy prompt' }).click()
    await expect(page.getByText('Prompt copied.').first()).toBeVisible()
    const clipboard = await page.evaluate(() => navigator.clipboard.readText())
    expect(clipboard).toContain('Campus equipment')
    expect(clipboard).toContain('Specenter')
  })

  await test.step('export holds every committed artifact', async () => {
    await gotoApp(page, page.url().replace(/\/tasks.*$/, '/export'))
    await expect(page.getByRole('heading', { name: 'Include in export' })).toBeVisible()
    const downloadPromise = page.waitForEvent('download', { timeout: 30_000 })
    await page.getByRole('button', { name: 'Download ZIP' }).click()
    const download = await downloadPromise
    expect(download.suggestedFilename()).toMatch(/\.zip$/)
    const archive = unzipSync(fs.readFileSync(await download.path()))
    const text = (suffix: string) => {
      const entry = Object.keys(archive).find((name) => name.endsWith(suffix))
      return new TextDecoder().decode(entry ? archive[entry] : undefined)
    }
    expect(text('spec.md')).toContain('Reserve equipment')
    expect(text('acceptance-criteria.md')).toContain('Reserve equipment')
    expect(text('design.md')).not.toBe('')
    expect(text('tasks.md')).toContain('T-001')
  })

  expectCleanConsole(consoleLog)
})
