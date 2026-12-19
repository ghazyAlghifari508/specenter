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
const consoleMsgs = []
page.on('console', (m) => {
  if (m.type() === 'error' || m.type() === 'warning')
    consoleMsgs.push(m.type() + ': ' + m.text().slice(0, 180))
})
await page.goto('http://localhost:3000/projects/proj_campus_equipment_1/prd', { waitUntil: 'load' })
await page.waitForFunction(
  () => {
    const main = document.querySelector('main')
    const active = document.querySelector(
      'nav[aria-label="Workspace artifacts"] [aria-current="page"]',
    )
    return (
      Boolean(main) && active?.innerText?.trim() === 'Spec' && (main.innerText?.length ?? 0) > 500
    )
  },
  null,
  { timeout: 30000 },
)
await page.waitForTimeout(150)
await page.evaluate(() => {
  window.__events = []
  window.__long = []
  window.__raf = []
  const origPush = history.pushState.bind(history)
  const origReplace = history.replaceState.bind(history)
  history.pushState = (...args) => {
    window.__events.push({ kind: 'pushState', t: performance.now(), url: String(args[2]) })
    return origPush(...args)
  }
  history.replaceState = (...args) => {
    window.__events.push({ kind: 'replaceState', t: performance.now(), url: String(args[2]) })
    return origReplace(...args)
  }
  try {
    new PerformanceObserver((l) => {
      for (const e of l.getEntries())
        window.__long.push({ t: e.startTime, d: e.duration, name: e.name })
    }).observe({ type: 'longtask', buffered: true })
  } catch (e) {
    window.__longErr = String(e)
  }
  const tick = () => {
    const main = document.querySelector('main')
    const active = document.querySelector(
      'nav[aria-label="Workspace artifacts"] [aria-current="page"]',
    )
    const txt = (main?.innerText ?? '').replace(/\s+/g, ' ')
    window.__raf.push({
      t: performance.now(),
      path: location.pathname,
      active: active?.innerText?.trim() ?? null,
      len: txt.length,
      first: txt.slice(0, 34),
      saving:
        document.querySelector('[data-testid="workspace-save-indicator"]')?.textContent ?? null,
    })
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
})
await page.evaluate(() => {
  document
    .querySelector('nav[aria-label="Workspace artifacts"] button')
    ?.dispatchEvent(new MouseEvent('x'))
})
const click = async (label) => {
  await page.evaluate((label) => {
    const b = [...document.querySelectorAll('nav[aria-label="Workspace artifacts"] button')].find(
      (x) => x.innerText.trim() === label,
    )
    window.__clickAt = performance.now()
    window.__clickLabel = label
    b?.click()
  }, label)
  await page.waitForTimeout(1500)
}
await click('Acceptance Criteria')
await click('Spec')
await click('Acceptance Criteria')
await click('Spec')
const out = await page.evaluate(() => ({
  events: window.__events,
  long: window.__long,
  raf: window.__raf,
  clickAt: window.__clickAt,
}))
fs.writeFileSync('.tmp/flicker/single.json', JSON.stringify(out, null, 2))
const pathChanges = []
for (let i = 1; i < out.raf.length; i++) {
  if (out.raf[i].path !== out.raf[i - 1].path)
    pathChanges.push({
      t: Math.round(out.raf[i].t),
      path: out.raf[i].path,
      active: out.raf[i].active,
      len: out.raf[i].len,
      first: out.raf[i].first,
    })
}
const contentChanges = []
for (let i = 1; i < out.raf.length; i++) {
  if (out.raf[i].first !== out.raf[i - 1].first)
    contentChanges.push({
      t: Math.round(out.raf[i].t),
      path: out.raf[i].path,
      active: out.raf[i].active,
      len: out.raf[i].len,
      first: out.raf[i].first,
    })
}
console.log('pathChanges', pathChanges)
console.log('contentChanges', contentChanges)
console.log(
  'longtasks',
  out.long.filter((x) => x.d > 10).map((x) => ({ t: Math.round(x.t), d: Math.round(x.d) })),
)
console.log('historyEvents', out.events)
console.log('warnings', consoleMsgs.slice(0, 10))
await browser.close()
