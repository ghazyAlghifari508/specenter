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
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  recordVideo: { dir: '.tmp/flicker/real-video', size: { width: 1440, height: 900 } },
})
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
  if (m.type() === 'error') errors.push(m.text().slice(0, 160))
})
await page.goto('http://localhost:3000/projects/proj_campus_equipment_1/prd', { waitUntil: 'load' })
await page.getByText('Campus Equipment', { exact: true }).first().waitFor({ timeout: 30000 })
await page.waitForTimeout(800)
const coords = await page.evaluate(() => {
  const btns = [...document.querySelectorAll('nav[aria-label="Workspace artifacts"] button')]
  const out = {}
  for (const b of btns) {
    const r = b.getBoundingClientRect()
    if (r.width === 0) continue
    const t = b.textContent.replace(/\s+/g, ' ').trim()
    if (t.includes('Acceptance Criteria')) out['Acceptance Criteria'] = r.toJSON()
    else if (t.includes('Spec')) out['Spec'] = r.toJSON()
  }
  return out
})
console.log('COORDS', coords)
const spec = coords['Spec']
const ac = coords['Acceptance Criteria']
const sx = spec.x + spec.width / 2,
  sy = spec.y + spec.height / 2,
  ax = ac.x + ac.width / 2,
  ay = ac.y + ac.height / 2
const positions = []
for (let i = 0; i < 24; i++) {
  const x = i % 2 === 0 ? ax : sx
  const y = i % 2 === 0 ? ay : sy
  await page.mouse.click(x, y)
  positions.push({ i, label: i % 2 === 0 ? 'AC' : 'Spec', x, y, t: Date.now() })
  await page.waitForTimeout(55)
}
await page.waitForTimeout(1200)
console.log(
  'FINAL',
  page.url(),
  await page
    .locator('nav[aria-label="Workspace artifacts"] [aria-current="page"]')
    .first()
    .innerText(),
)
console.log('ERRORS', errors.slice(0, 5))
await page.screenshot({ path: '.tmp/flicker/real-final.png' })
await browser.close()
