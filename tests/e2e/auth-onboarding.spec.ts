import { expect, test } from '@playwright/test'
import {
  PENDING_IDEA_KEY,
  collectConsole,
  expectCleanConsole,
  gotoApp,
  readSessionStorage,
} from './helpers'
import { createAccount, signIn } from './support/accounts'
import { approveSignIn, newIdentity } from './support/oauth'
import { findAccountByEmail, findOnboardingPreferences, findProjects } from './support/records'

test.describe.configure({ timeout: 60_000 })

test.describe('Authentication and onboarding', () => {
  test('Google sign-in opens onboarding, skip reaches the dashboard, logout clears the session', async ({
    page,
  }) => {
    const identity = newIdentity('Jordan Lee')
    await approveSignIn(page, 'google', identity)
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

    const cookies = await page.context().cookies()
    expect(cookies.filter(({ name }) => name.includes('session_token'))).toEqual([])
    await gotoApp(page, '/app')
    await expect(page).toHaveURL(/\/login\?redirect=%2Fapp$/)

    expectCleanConsole(consoleLog)
  })

  test('onboarding supports selection, Back, Next, and completion persistence', async ({
    page,
  }) => {
    const account = await createAccount({ onboarded: false })
    await signIn(page.context(), account)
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
    expect((await findAccountByEmail(account.email)).onboardingStatus).toBe('completed')
    const stored = await findOnboardingPreferences(account.accountId)
    expect(stored?.preferences).toMatchObject({ role: 'vibe-coder' })

    expectCleanConsole(consoleLog)
  })

  test('protected routes redirect to login and return to the requested destination', async ({
    page,
  }) => {
    await approveSignIn(page, 'github', newIdentity('Alex Rivera'))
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
    const identity = newIdentity('Jordan Lee')
    await approveSignIn(page, 'google', identity)
    const consoleLog = collectConsole(page)
    await gotoApp(page, '/')
    const idea = 'Equipment reservation system for a university fabrication lab'
    await page.getByRole('textbox', { name: 'Describe your app idea' }).first().fill(idea)
    await page.getByRole('button', { name: 'Submit app idea' }).first().click()

    await expect(page).toHaveURL(/\/register$/)
    await page.getByRole('button', { name: 'Continue with Google' }).click()
    await expect(page).toHaveURL(/\/onboarding\?redirect=%2Fprojects%2Fnew$/)
    await page.getByRole('button', { name: 'Skip onboarding' }).click()

    await expect(page).toHaveURL(/\/projects\/new$/)
    const composer = page.getByRole('textbox', { name: 'Describe your project idea' })
    await expect(composer).toHaveValue(idea)
    await expect(page.getByText('Idea carried over from landing page')).toBeVisible()

    const pendingBefore = await readSessionStorage<{ idea: string }>(page, PENDING_IDEA_KEY)
    expect(pendingBefore?.idea).toBe(idea)

    await page.getByRole('button', { name: 'Submit app idea' }).click()
    await expect(page).toHaveURL(/\/projects\/.+?\/discovery$/)
    await expect(page.getByText('Equipment reservation').first()).toBeVisible()

    const account = await findAccountByEmail(identity.email)
    const projects = await findProjects(account.id)
    expect(projects.map(({ name, description }) => ({ name, description }))).toEqual([
      { name: 'Equipment reservation', description: idea },
    ])

    const pendingAfter = await readSessionStorage<unknown>(page, PENDING_IDEA_KEY)
    expect(pendingAfter).toBeNull()

    await page.reload({ waitUntil: 'load' })
    await expect(page).toHaveURL(new RegExp(`/projects/${projects[0]?.id}/discovery$`))
    expect(await findProjects(account.id)).toHaveLength(1)

    expectCleanConsole(consoleLog)
  })

  test('administrative routes deny ordinary accounts and return them to their projects', async ({
    page,
  }) => {
    await signIn(page.context(), await createAccount({ name: 'Alex Rivera' }))
    const consoleLog = collectConsole(page)
    await gotoApp(page, '/admin')
    await expect(page.getByRole('heading', { name: 'Access denied' })).toBeVisible()
    await expect(page.getByText('Overview')).toHaveCount(0)

    await page.getByRole('link', { name: /Back to Specenter/ }).click()
    await expect(page).toHaveURL(/\/app$/)

    expectCleanConsole(consoleLog)
  })

  test('configured administrative identity reaches the Overview shell', async ({ page }) => {
    await signIn(page.context(), await createAccount({ isAdmin: true }))
    const consoleLog = collectConsole(page)
    await gotoApp(page, '/admin')
    await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Needs attention' })).toBeVisible()
    expectCleanConsole(consoleLog)
  })
})
