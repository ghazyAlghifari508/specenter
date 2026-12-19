import fs from 'node:fs'
import { chromium } from '@playwright/test'
const fixture = JSON.parse(fs.readFileSync('tests/e2e/fixtures/completed-project.json', 'utf8'))
const session = {
  version: 1,
  user: {
    id: 'mock-user-google-01',
    displayName: 'Jordan Lee',
    email: 'jordan.lee@example.com',
    provider: 'google',
    avatar: null,
    providerAccountId: 'google-mock-user-google-01',
    providerUsername: null,
  },
  onboardingStatus: 'completed',
  currentStep: 1,
  draftPreferences: {
    role: null,
    experienceLevel: null,
    codingTools: [],
    planningHabit: null,
    softwareTypes: [],
    planningGoals: [],
  },
  committedPreferences: {
    role: null,
    experienceLevel: null,
    codingTools: [],
    planningHabit: null,
    softwareTypes: [],
    planningGoals: [],
  },
  updatedAt: new Date().toISOString(),
}
const browser = await chromium.launch({ headless: true })
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
await context.addInitScript(
  ({ session, projects }) => {
    localStorage.setItem('specenter.mock-session.v1', JSON.stringify(session))
    localStorage.setItem('specenter.mock-projects.v2', JSON.stringify(projects))
    localStorage.setItem('specenter.theme', 'light')
  },
  { session, projects: fixture.projectEnvelope },
)
const page = await context.newPage()
await page.goto('http://localhost:3000/projects/proj_campus_equipment_1/design', {
  waitUntil: 'load',
})
await page.getByTestId('design-edit-tool').waitFor({ timeout: 30000 })
await page.getByTestId('design-edit-tool').click()
const state = await page.evaluate(() =>
  Object.fromEntries(
    ['Select tool', 'Pan tool'].map((name) => {
      const el = document.querySelector(`[aria-label="${name}"]`)
      return [
        name,
        { pressed: el?.getAttribute('aria-pressed'), bg: getComputedStyle(el).backgroundColor },
      ]
    }),
  ),
)
const edit = await page.evaluate(() => {
  const el = document.querySelector('[data-testid="design-edit-tool"]')
  return { pressed: el?.getAttribute('aria-pressed'), bg: getComputedStyle(el).backgroundColor }
})
await page.screenshot({
  path: '.tmp/tool-state-fixed.png',
  clip: { x: 0, y: 60, width: 260, height: 520 },
})
console.log(JSON.stringify({ select: state['Select tool'], pan: state['Pan tool'], edit }, null, 2))
await browser.close()
