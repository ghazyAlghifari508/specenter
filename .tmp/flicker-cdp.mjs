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
const coords = await page.evaluate(() => {
  const out = {}
  for (const b of document.querySelectorAll('nav[aria-label="Workspace artifacts"] button')) {
    const r = b.getBoundingClientRect()
    if (!r.width) continue
    const t = b.textContent.replace(/\s+/g, ' ').trim()
    if (t.includes('Acceptance Criteria')) out.ac = { x: r.x + r.width / 2, y: r.y + r.height / 2 }
    else if (t.includes('Spec')) out.spec = { x: r.x + r.width / 2, y: r.y + r.height / 2 }
  }
  return out
})
const client = await context.newCDPSession(page)
let count = 0
const meta = []
client.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
  const n = String(count++).padStart(3, '0')
  meta.push({ n, ts: metadata.timestamp })
  fs.writeFileSync(`.tmp/flicker/screencast/f-${n}.jpg`, Buffer.from(data, 'base64'))
  client.send('Page.screencastFrameAck', { sessionId }).catch(() => {})
})
await client.send('Page.startScreencast', {
  format: 'jpeg',
  quality: 90,
  maxWidth: 1440,
  maxHeight: 900,
  everyNthFrame: 1,
})
await page.waitForTimeout(200)
for (let i = 0; i < 30; i++) {
  const p = i % 2 === 0 ? coords.ac : coords.spec
  await page.mouse.click(p.x, p.y)
  await page.waitForTimeout(45)
}
await page.waitForTimeout(1000)
await client.send('Page.stopScreencast').catch(() => {})
fs.writeFileSync('.tmp/flicker/screencast/meta.json', JSON.stringify(meta, null, 2))
console.log('frames', count, 'final', page.url())
await page.screenshot({ path: '.tmp/flicker/screencast-final.png' })
await browser.close()
