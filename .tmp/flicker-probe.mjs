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
  recordVideo: { dir: '.tmp/flicker/video', size: { width: 1440, height: 900 } },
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
page.on('console', (m) => {
  if (m.type() === 'error') console.log('CONSOLE', m.text().slice(0, 200))
})
page.on('pageerror', (e) => {
  if (!/sandboxed/.test(e.message)) console.log('PAGEERR', e.message.slice(0, 200))
})
await page.goto('http://localhost:3000/projects/proj_campus_equipment_1/prd', { waitUntil: 'load' })
await page.waitForTimeout(1500)
console.log('START', page.url())

const client = await context.newCDPSession(page)
const frames = []
client.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
  const n = String(frames.length).padStart(3, '0')
  frames.push({ n, ts: metadata.timestamp, data })
  fs.writeFileSync(`.tmp/flicker/frames/frame-${n}.jpg`, Buffer.from(data, 'base64'))
  await client.send('Page.screencastFrameAck', { sessionId }).catch(() => {})
})
await client.send('Page.startScreencast', {
  format: 'jpeg',
  quality: 75,
  maxWidth: 1440,
  maxHeight: 900,
  everyNthFrame: 1,
})

await page.evaluate(() => {
  window.__flickerFrames = []
  window.__flickerStop = false
  const snap = () => {
    if (window.__flickerStop) return
    const nav = document.querySelector('nav[aria-label="Workspace artifacts"]')
    const active = nav?.querySelector('[aria-current="page"]')
    const main = document.querySelector('main')
    const workspace = document.querySelector('header')?.parentElement
    const topbar = document.querySelector('header')
    const bodyText = main?.innerText ?? ''
    window.__flickerFrames.push({
      t: performance.now(),
      path: location.pathname,
      active: active?.innerText?.trim() ?? null,
      activeAria: active?.getAttribute('aria-label') ?? null,
      mainTextLen: bodyText.length,
      mainFirst: bodyText.replace(/\s+/g, ' ').slice(0, 90),
      skeleton: document.querySelectorAll('[data-testid*="loading"],[data-testid*="skeleton"]')
        .length,
      navCount: document.querySelectorAll('nav[aria-label="Workspace artifacts"]').length,
      headerCount: document.querySelectorAll('header').length,
      rootChildren: document.getElementById('root')?.childElementCount ?? -1,
      bodyChildren: document.body.childElementCount,
      mainExists: Boolean(main),
      workspaceClass: workspace?.className?.slice(0, 80) ?? null,
      topbarH: topbar?.getBoundingClientRect().height ?? null,
      mainH: main?.getBoundingClientRect().height ?? null,
      scrollY: window.scrollY,
      hash: document.querySelector('[data-testid="prd-editor-scroll-region"]')?.scrollTop ?? null,
      acScroll: document.querySelector('[data-testid="ac-scroll-region"]')?.scrollTop ?? null,
    })
    requestAnimationFrame(snap)
  }
  requestAnimationFrame(snap)
})

await page.evaluate(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms))
  const findTab = (label) =>
    [...document.querySelectorAll('nav[aria-label="Workspace artifacts"] button')].find(
      (b) => b.innerText.trim() === label,
    )
  window.__clicks = []
  for (let i = 0; i < 16; i += 1) {
    const label = i % 2 === 0 ? 'Acceptance Criteria' : 'Spec'
    const tab = findTab(label)
    tab?.click()
    window.__clicks.push({ i, label, clicked: Boolean(tab), path: location.pathname })
    await wait(55)
  }
  await wait(700)
  window.__flickerStop = true
})
const records = await page.evaluate(() => window.__flickerFrames)
fs.writeFileSync('.tmp/flicker/frames.json', JSON.stringify(records, null, 2))
await client.send('Page.stopScreencast').catch(() => {})
await page.waitForTimeout(500)
await page.screenshot({ path: '.tmp/flicker/final.png' })
console.log(
  'FRAMES',
  records.length,
  'SCREENSHOTS',
  frames.length,
  'CLICKS',
  await page.evaluate(() => window.__clicks),
)
const anomalies = []
for (let i = 1; i < records.length; i++) {
  const prev = records[i - 1],
    cur = records[i]
  const reasons = []
  if (!cur.mainExists) reasons.push('no-main')
  if (cur.skeleton > prev.skeleton || (cur.skeleton > 0 && prev.skeleton === 0))
    reasons.push('skeleton')
  if (cur.navCount !== 1) reasons.push('nav-count-' + cur.navCount)
  if (cur.headerCount !== 1) reasons.push('header-count-' + cur.headerCount)
  if (cur.mainTextLen < 200 && prev.mainTextLen > 500) reasons.push('content-collapse')
  if (cur.mainH && cur.mainH < 300 && prev.mainH > 500) reasons.push('height-collapse')
  if (cur.active !== cur.path.endsWith('/ac') ? 'Acceptance Criteria' : 'Spec') {
    /* route mapping below */
  }
  const expected = cur.path.endsWith('/ac')
    ? 'Acceptance Criteria'
    : cur.path.endsWith('/prd')
      ? 'Spec'
      : null
  if (expected && cur.active && cur.active !== expected) reasons.push('tab-route-mismatch')
  if (reasons.length)
    anomalies.push({
      i,
      t: Math.round(cur.t),
      path: cur.path,
      prevPath: prev.path,
      active: cur.active,
      prevActive: prev.active,
      len: [prev.mainTextLen, cur.mainTextLen],
      skel: [prev.skeleton, cur.skeleton],
      mainH: [prev.mainH, cur.mainH],
      reasons,
      first: cur.mainFirst,
    })
}
console.log('ANOMALIES', anomalies.length)
for (const a of anomalies.slice(0, 40)) console.log(JSON.stringify(a))
const distinct = []
for (const r of records) {
  if (
    !distinct.length ||
    distinct[distinct.length - 1].path !== r.path ||
    distinct[distinct.length - 1].active !== r.active ||
    distinct[distinct.length - 1].mainTextLen !== r.mainTextLen
  )
    distinct.push({
      t: Math.round(r.t),
      path: r.path,
      active: r.active,
      len: r.mainTextLen,
      skel: r.skeleton,
      mainH: r.mainH,
      first: r.mainFirst,
    })
}
console.log('DISTINCT', JSON.stringify(distinct.slice(0, 24)))
await browser.close()
