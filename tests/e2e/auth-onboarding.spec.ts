import { expect, test } from '@playwright/test'
import {
  GITHUB_USER,
  GOOGLE_USER,
  PENDING_IDEA_KEY,
  PROJECTS_KEY,
  SESSION_KEY,
  collectConsole,
  expectCleanConsole,
  gotoApp,
  readSessionStorage,
  readStorage,
  seedSession,
} from './helpers'

test.describe.configure({ timeout: 45_000 })

test.describe('Authentication and onboarding', () => {
  test('Google sign-in opens onboarding, skip reaches the dashboard, logout clears the session', async ({
    page,
  }) => {
    const consoleLog = collectConsole(page)
    await gotoApp(page, '/login')
    await page.getByRole('button', { name: 'Continue with Google' }).click()

    await expect(page).toHaveURL(/\/onboarding/)
    await expect(page.getByRole('heading', { name: 'Tell us about yourself' })).toBeVisible()

    await page.getByRole('button', { name: 'Skip onboarding' }).click()
    await expect(page).toHaveURL(/\/app$/)
    await expect(page.getByRole('heading', { name: 'All projects' })).toBeVisible()

    await page.reload({ waitUntil: 'load' })
    await expect(page.getByRole('heading', { name: 'All projects' })).toBeVisible()

    await page.getByRole('button', { name: /Account menu for Jordan Lee/ }).click()
    await page.getByRole('menuitem', { name: 'Log out' }).click()
    await expect(page).toHaveURL(/\/login(\?|$)/)

    const session = await readStorage<unknown>(page, SESSION_KEY)
    expect(session).toBeNull()

    expectCleanConsole(consoleLog)
  })

  test('onboarding supports selection, Back, Next, and completion persistence', async ({
    page,
  }) => {
    await seedSession(page.context(), GOOGLE_USER, 'not-started')
    const consoleLog = collectConsole(page)
    await gotoApp(page, '/onboarding')

    await page.getByRole('radio', { name: 'Vibe coder' }).click()
    await page.getByRole('button', { name: /Continue/ }).click()

    await expect(page.getByRole('heading', { name: 'Your coding workflow' })).toBeVisible()
    await page.locator('main').getByRole('button', { name: /Back/ }).click()
    await expect(page.getByRole('heading', { name: 'Tell us about yourself' })).toBeVisible()

    await page.getByRole('button', { name: /Continue/ }).click()
    await expect(page.getByRole('heading', { name: 'Your coding workflow' })).toBeVisible()
    await page.getByRole('checkbox').first().click()
    await page.getByRole('button', { name: /Continue/ }).click()

    await expect(page.getByRole('heading', { name: 'Project preferences' })).toBeVisible()
    await page.getByRole('checkbox').first().click()
    await page.getByRole('button', { name: /Get started/ }).click()

    await expect(page).toHaveURL(/\/app$/)
    const session = await readStorage<{ onboardingStatus: string; committedPreferences: unknown }>(
      page,
      SESSION_KEY,
    )
    expect(session?.onboardingStatus).toBe('completed')
    expect(session?.committedPreferences).toBeTruthy()

    expectCleanConsole(consoleLog)
  })

  test('protected routes redirect to login and return to the requested destination', async ({
    page,
  }) => {
    const consoleLog = collectConsole(page)
    await gotoApp(page, '/app')
    await expect(page).toHaveURL(/\/login\?redirect=%2Fapp$/)

    await page.getByRole('button', { name: 'Continue with GitHub' }).click()
    await expect(page).toHaveURL(/\/onboarding\?redirect=%2Fapp$/)
    await page.getByRole('button', { name: 'Skip onboarding' }).click()
    await expect(page).toHaveURL(/\/app$/)

    expectCleanConsole(consoleLog)
  })

  test('landing idea survives auth and onboarding and prefills the composer', async ({ page }) => {
    const consoleLog = collectConsole(page)
    await gotoApp(page, '/')
    const idea = 'Equipment reservation system for a university fabrication lab'
    await page.getByPlaceholder('Describe the app you want to build').first().fill(idea)
    await page.getByRole('button', { name: 'Submit app idea' }).first().click()

    await expect(page).toHaveURL(/\/register$/)
    await page.getByRole('button', { name: 'Continue with Google' }).click()
    await expect(page).toHaveURL(/\/onboarding\?redirect=%2Fprojects%2Fnew$/)
    await page.getByRole('button', { name: 'Skip onboarding' }).click()

    await expect(page).toHaveURL(/\/projects\/new$/)
    const composer = page.getByRole('textbox', { name: 'Project idea description' })
    await expect(composer).toHaveValue(idea)
    await expect(page.getByText('Idea carried over from landing page')).toBeVisible()

    const pendingBefore = await readSessionStorage<{ idea: string }>(page, PENDING_IDEA_KEY)
    expect(pendingBefore?.idea).toBe(idea)

    await page.getByRole('button', { name: 'Start planning' }).click()
    await expect(page).toHaveURL(/\/projects\/.+?\/discovery$/)
    await expect(page.getByText(/Campus|Equipment|Fabrication/i).first()).toBeVisible()

    const projects = await readStorage<{
      owners: Record<string, { projects: Array<{ id: string; name: string; description: string }> }>
    }>(page, PROJECTS_KEY)
    const ownedProjects = projects?.owners[GOOGLE_USER.id]?.projects ?? []
    const created = ownedProjects.filter((project) => project.description === idea)
    expect(created).toHaveLength(1)
    expect(created[0]?.name).not.toBe('Fintrack')
    expect(created[0]?.name).toBe('Equipment Reservation')

    const pendingAfter = await readSessionStorage<unknown>(page, PENDING_IDEA_KEY)
    expect(pendingAfter).toBeNull()

    await page.reload({ waitUntil: 'load' })
    await expect(page).toHaveURL(/\/projects\/.+?\/discovery$/)
    expect(await readStorage<unknown>(page, PROJECTS_KEY)).not.toBeNull()

    expectCleanConsole(consoleLog)
  })

  test('administrative routes deny ordinary accounts and allow the configured identity', async ({
    page,
  }) => {
    await seedSession(page.context(), GITHUB_USER, 'completed')
    const consoleLog = collectConsole(page)
    await gotoApp(page, '/admin')
    await expect(page.getByRole('heading', { name: 'Access denied' })).toBeVisible()
    await expect(page.getByText('Overview')).toHaveCount(0)

    await page.context().clearCookies()
    await page.evaluate(() => localStorage.clear())
    await page.getByRole('link', { name: /Back to Specenter/ }).click()
    await expect(page).toHaveURL(/\/app$/)

    expectCleanConsole(consoleLog)
  })

  test('configured administrative identity reaches the Overview shell', async ({ page }) => {
    await seedSession(page.context(), GOOGLE_USER, 'completed')
    const consoleLog = collectConsole(page)
    await gotoApp(page, '/admin')
    await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Needs attention' })).toBeVisible()
    expectCleanConsole(consoleLog)
  })
})
