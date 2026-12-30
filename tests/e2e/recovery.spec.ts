import { expect, test, type Page } from '@playwright/test'
import { AC_GENERATION_SYSTEM_PROMPT } from '@/server/ai/ac-generation'
import { BUILD_GENERATION_SYSTEM_PROMPT } from '@/server/ai/build-generation'
import {
  DESIGN_GENERATION_SYSTEM_PROMPT,
  DESIGN_SCREEN_SYSTEM_PROMPT,
} from '@/server/ai/design-generation'
import { SPEC_GENERATION_SYSTEM_PROMPT } from '@/server/ai/spec-generation'
import { createP08PlanningProject } from '../unit/p08-project-fixture'
import { gotoApp } from './helpers'
import { createAccount, signIn } from './support/accounts'
import { DESIGN_SCREENS } from './support/ai-answers'
import { countAiRequests, failAiRequests } from './support/ai-failures'
import { findSpecText } from './support/records'

test.describe.configure({ timeout: 240_000 })

// The purpose appears only in the request of its own frame.
const [OVERVIEW, DETAILS] = DESIGN_SCREENS

const assistantOf = (page: Page) => page.getByRole('complementary', { name: 'AI assistant' })
const retryActions = (page: Page) => page.getByRole('button', { name: /^(Retry|Try again)/ })

/** The assistant explains the failure and offers the one way to recover it. */
async function expectOneRecovery(page: Page) {
  const answer = assistantOf(page).locator('[data-ai-answer-status="error"]')
  await expect(answer).toHaveCount(1, { timeout: 90_000 })
  await expect(answer.getByRole('button', { name: /^Retry/ })).toBeVisible()
  await expect(retryActions(page)).toHaveCount(1)
  await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Notifications' })).toHaveText('')
}

/** The failure is still there, and still recoverable, after a refresh. */
async function recoverAfterRefresh(page: Page) {
  await expectOneRecovery(page)
  await page.reload({ waitUntil: 'load' })
  await expectOneRecovery(page)
}

const retry = (page: Page) => retryActions(page).click()

test('a failed generation is recovered from the assistant in every workspace', async ({ page }) => {
  const account = await createAccount()
  // Its own feature name makes the requests of this project recognizable.
  const id = account.accountId.slice(0, 8)
  const FEATURE = `Water plots ${id}`
  const { projectId } = await createP08PlanningProject(account, `recovery-${id}`, [
    { id: `feat_water_${id}`, title: FEATURE },
  ])
  await signIn(page.context(), account)

  await test.step('Spec', async () => {
    const failure = await failAiRequests(SPEC_GENERATION_SYSTEM_PROMPT, FEATURE)
    await gotoApp(page, `/projects/${projectId}/features`)
    await page.getByRole('button', { name: 'Generate Spec' }).click()
    await recoverAfterRefresh(page)
    await failure.stop()
    await retry(page)
    await expect(page.getByRole('button', { name: 'Generate AC' })).toBeEnabled({
      timeout: 60_000,
    })
  })
  const spec = await findSpecText(projectId)
  expect(spec).toContain(`${FEATURE} requirements`)

  await test.step('Acceptance Criteria', async () => {
    const failure = await failAiRequests(AC_GENERATION_SYSTEM_PROMPT, FEATURE)
    await page.getByRole('button', { name: 'Generate AC' }).click()
    await recoverAfterRefresh(page)
    await failure.stop()
    await retry(page)
    await expect(page.getByText('AC-1.1').first()).toBeVisible({ timeout: 60_000 })
  })

  await test.step('Design', async () => {
    const planFailure = await failAiRequests(DESIGN_GENERATION_SYSTEM_PROMPT, FEATURE)
    const frameFailure = await failAiRequests(DESIGN_SCREEN_SYSTEM_PROMPT, FEATURE, DETAILS.purpose)
    await page.getByRole('button', { name: 'Generate Design' }).click({ timeout: 60_000 })
    await recoverAfterRefresh(page)
    await planFailure.stop()
    await retry(page)

    // One frame fails; the finished one stays, and the canvas keeps its size.
    const main = page.getByRole('main')
    const ready = main.getByRole('article', { name: 'Frame Overview' })
    await expect(ready).toBeVisible({ timeout: 60_000 })
    await main.getByRole('button', { name: 'Fit canvas to view' }).click()
    const size = await main.boundingBox()
    const toolbar = await main.getByRole('toolbar', { name: 'Design canvas tools' }).boundingBox()
    const retryFrame = main.getByRole('button', { name: 'Retry frame Record details' })
    await expect(retryFrame).toBeVisible({ timeout: 90_000 })
    await expect(main.getByRole('button', { name: /^Retry frame/ })).toHaveCount(1)
    expect(await main.boundingBox()).toEqual(size)
    expect(await main.getByRole('toolbar', { name: 'Design canvas tools' }).boundingBox()).toEqual(
      toolbar,
    )

    // The frame retry asks for that frame only, once, even when pressed twice.
    const overviewRequests = () =>
      countAiRequests(DESIGN_SCREEN_SYSTEM_PROMPT, FEATURE, OVERVIEW.purpose)
    const detailRequests = () =>
      countAiRequests(DESIGN_SCREEN_SYSTEM_PROMPT, FEATURE, DETAILS.purpose)
    const planRequests = () => countAiRequests(DESIGN_GENERATION_SYSTEM_PROMPT, FEATURE)
    const before = {
      overview: await overviewRequests(),
      details: await detailRequests(),
      plan: await planRequests(),
    }
    await frameFailure.stop()
    await retryFrame.dblclick()
    await expect(main.getByRole('article', { name: 'Frame Record details' })).toBeVisible({
      timeout: 60_000,
    })
    await expect(page.getByRole('button', { name: 'Generate build plan' })).toBeEnabled({
      timeout: 60_000,
    })
    await expect(retryFrame).toHaveCount(0)
    expect({
      overview: await overviewRequests(),
      details: await detailRequests(),
      plan: await planRequests(),
    }).toEqual({ ...before, details: before.details + 1 })
  })

  await test.step('Build', async () => {
    const failure = await failAiRequests(BUILD_GENERATION_SYSTEM_PROMPT, FEATURE)
    await page.getByRole('button', { name: 'Generate build plan' }).click()
    const answer = assistantOf(page).locator('[data-ai-answer-status="error"]')
    await expect(answer).toHaveCount(1, { timeout: 90_000 })
    await failure.stop()
    await page.reload({ waitUntil: 'load' })
    await expect(answer.getByRole('button', { name: /^Retry/ })).toBeVisible({ timeout: 60_000 })
    await answer.getByRole('button', { name: /^Retry/ }).click()
    await page.getByRole('tab', { name: 'Phases' }).click()
    await expect(
      page.getByRole('main').getByRole('button', { name: 'Implement: Validate planting quantity' }),
    ).toBeVisible({ timeout: 60_000 })
  })

  // Recovering a later artifact never touched the ones that had succeeded.
  expect(await findSpecText(projectId)).toBe(spec)
})
