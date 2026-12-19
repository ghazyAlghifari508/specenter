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
    if (window !== window.top) return
    if (!localStorage.getItem('specenter.mock-session.v1'))
      localStorage.setItem('specenter.mock-session.v1', JSON.stringify(session))
    if (!localStorage.getItem('specenter.mock-projects.v2'))
      localStorage.setItem('specenter.mock-projects.v2', JSON.stringify(projects))
    localStorage.setItem('specenter.theme', 'light')
  },
  { session, projects: fixture.projectEnvelope },
)
const page = await context.newPage()
const errors = []
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})
await page.goto('http://localhost:3000/projects/proj_campus_equipment_1/prd', { waitUntil: 'load' })
await page.getByText('Campus Equipment', { exact: true }).first().waitFor({ timeout: 30000 })
await page.waitForTimeout(300)
async function clickAndMeasure(label, marker, expectedPath) {
  const start = Date.now()
  await page.evaluate((label) => {
    const b = [...document.querySelectorAll('nav[aria-label="Workspace artifacts"] button')].find(
      (x) => x.innerText.trim() === label,
    )
    b?.click()
  }, label)
  const clicked = Date.now()
  await page.waitForURL(expectedPath, { timeout: 15000 })
  const urlAt = Date.now()
  await page.getByText(marker, { exact: false }).first().waitFor({ timeout: 15000 })
  const contentAt = Date.now()
  console.log(label, {
    clickMs: clicked - start,
    urlMs: urlAt - clicked,
    contentMs: contentAt - urlAt,
    total: contentAt - start,
  })
  await page.waitForTimeout(400)
}
for (let i = 0; i < 4; i++) {
  await clickAndMeasure('Acceptance Criteria', 'Acceptance Criteria', /\/ac$/)
  await clickAndMeasure('Spec', 'Product Specification', /\/prd$/)
}
console.log('errors', errors.slice(0, 5))
await browser.close()
