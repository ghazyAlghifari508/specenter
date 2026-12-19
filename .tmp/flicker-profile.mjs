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
await page.goto('http://localhost:3000/projects/proj_campus_equipment_1/prd', { waitUntil: 'load' })
await page.getByText('Campus Equipment', { exact: true }).first().waitFor({ timeout: 30000 })
await page.waitForTimeout(500)
const client = await context.newCDPSession(page)
await client.send('Profiler.enable')
await client.send('Profiler.setSamplingInterval', { interval: 100 })
await client.send('Profiler.start')
const start = Date.now()
await page.evaluate(() => {
  const b = [...document.querySelectorAll('nav[aria-label="Workspace artifacts"] button')].find(
    (x) => x.innerText.trim() === 'Acceptance Criteria',
  )
  b?.click()
})
const clicked = Date.now()
await page.getByText('Acceptance Criteria', { exact: false }).first().waitFor({ timeout: 15000 })
const ready = Date.now()
await page.waitForTimeout(200)
const { profile } = await client.send('Profiler.stop')
fs.writeFileSync('.tmp/flicker/profile.cpuprofile', JSON.stringify(profile))
console.log({ click: clicked - start, ready: ready - clicked })
const nodes = new Map(profile.nodes.map((n) => [n.id, n]))
const self = new Map()
const total = profile.samples.length
for (const id of profile.samples) {
  const n = nodes.get(id)
  if (!n) continue
  const cf = n.callFrame
  const key = `${cf.functionName || '(anonymous)'} @ ${cf.url || ''}:${cf.lineNumber + 1}`
  self.set(key, (self.get(key) || 0) + 1)
}
console.log('samples', total, 'duration ms', (profile.endTime - profile.startTime) / 1000)
for (const [k, v] of [...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, 40))
  console.log(((v / total) * 100).toFixed(1) + '%', v, k.slice(0, 160))
await browser.close()
