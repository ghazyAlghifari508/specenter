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
page.on('console', (m) => {
  if (m.type() === 'error') console.log('CONSOLE', m.text().slice(0, 160))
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
await page.waitForTimeout(100)

const client = await context.newCDPSession(page)
let frameCount = 0
const frameMeta = []
client.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
  const n = String(frameCount++).padStart(3, '0')
  frameMeta.push({ n, ts: metadata.timestamp })
  fs.writeFileSync(`.tmp/flicker/hud-frames/f-${n}.jpg`, Buffer.from(data, 'base64'))
  client.send('Page.screencastFrameAck', { sessionId }).catch(() => {})
})
await client.send('Page.startScreencast', {
  format: 'jpeg',
  quality: 80,
  maxWidth: 1440,
  maxHeight: 900,
  everyNthFrame: 1,
})

await page.evaluate(() => {
  window.__hudRecords = []
  window.__shifts = []
  window.__events = []
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        window.__shifts.push({
          t: e.startTime,
          value: e.value,
          hadRecentInput: e.hadRecentInput,
          sources: (e.sources || []).map((s) => ({
            node: s.node ? `${s.node.tagName}.${s.node.className}`.slice(0, 140) : null,
            prev: s.previousRect,
            cur: s.currentRect,
          })),
        })
      }
    }).observe({ type: 'layout-shift', buffered: true })
  } catch (e) {
    window.__shiftErr = String(e)
  }
  const hud = document.createElement('div')
  hud.id = 'flicker-hud'
  hud.style.cssText =
    'position:fixed;left:4px;bottom:4px;z-index:2147483647;background:#111;color:#0f0;font:11px/14px monospace;padding:4px 6px;border-radius:4px;max-width:900px;white-space:pre;pointer-events:none'
  document.body.appendChild(hud)
  window.__stop = false
  const snap = () => {
    if (window.__stop) return
    const nav = document.querySelector('nav[aria-label="Workspace artifacts"]')
    const active = nav?.querySelector('[aria-current="page"]')
    const main = document.querySelector('main')
    const mainText = (main?.innerText ?? '').replace(/\s+/g, ' ')
    const assistant = document.querySelector('aside[aria-label="Workspace secondary panel"]')
    const assistantTitle =
      assistant?.querySelector('h2, [data-testid="assistant-title"]')?.textContent?.trim() ?? null
    const assistantText = assistant?.innerText?.replace(/\s+/g, ' ').slice(0, 70) ?? null
    const primary = [...document.querySelectorAll('header button')]
      .map((b) => b.innerText.trim())
      .filter(Boolean)
      .slice(-4)
    const headerH = document.querySelector('header')?.getBoundingClientRect().height ?? null
    const asideW = assistant?.getBoundingClientRect().width ?? null
    const mainTop = main?.getBoundingClientRect().top ?? null
    const mainLeft = main?.getBoundingClientRect().left ?? null
    const record = {
      t: performance.now(),
      path: location.pathname,
      active: active?.innerText?.trim() ?? null,
      mainFirst: mainText.slice(0, 60),
      mainLen: mainText.length,
      assistantTitle,
      assistantText,
      primary,
      headerH,
      asideW,
      mainTop,
      mainLeft,
      mainExists: Boolean(main),
      hud: hud.textContent,
    }
    window.__hudRecords.push(record)
    hud.textContent = `${record.path.replace('/projects/proj_campus_equipment_1', '')} | active=${record.active} | main=${record.mainFirst.slice(0, 26)} | aside=${assistantTitle}/${asideW}`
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
  for (let i = 0; i < 20; i += 1) {
    const label = i % 2 === 0 ? 'Acceptance Criteria' : 'Spec'
    const tab = findTab(label)
    tab?.click()
    window.__events.push({
      i,
      label,
      clicked: Boolean(tab),
      path: location.pathname,
      t: performance.now(),
    })
    await wait(55)
  }
  await wait(800)
  window.__stop = true
})

const records = await page.evaluate(() => window.__hudRecords)
const shifts = await page.evaluate(() => window.__shifts)
const events = await page.evaluate(() => window.__events)
fs.writeFileSync(
  '.tmp/flicker/hud.json',
  JSON.stringify({ records, shifts, events, frameCount, frameMeta }, null, 2),
)
await client.send('Page.stopScreencast').catch(() => {})
await page.waitForTimeout(300)
await page.screenshot({ path: '.tmp/flicker/hud-final.png' })
console.log('records', records.length, 'frames', frameCount, 'shifts', shifts.length)
console.log('events', events.map((e) => `${e.label}:${e.path.split('/').pop()}`).join(' '))
const anomalies = []
for (let i = 1; i < records.length; i++) {
  const r = records[i],
    p = records[i - 1]
  const rs = []
  if (!r.mainExists) rs.push('no-main')
  if (r.active !== p.active) rs.push('tab-change')
  if (r.mainFirst.split(' ').slice(0, 3).join(' ') !== p.mainFirst.split(' ').slice(0, 3).join(' '))
    rs.push('content-change')
  if (r.assistantTitle !== p.assistantTitle) rs.push('assistant-change')
  if (r.primary.join('|') !== p.primary.join('|')) rs.push('primary-change')
  if ((r.asideW ?? 0) !== (p.asideW ?? 0)) rs.push('aside-width')
  if ((r.headerH ?? 0) !== (p.headerH ?? 0)) rs.push('header-height')
  if (rs.length)
    anomalies.push({
      i,
      t: Math.round(r.t),
      path: r.path,
      active: r.active,
      pactive: p.active,
      main: r.mainFirst,
      pmain: p.mainFirst,
      assistant: r.assistantTitle,
      passistant: p.assistantTitle,
      primary: r.primary,
      pprimary: p.primary,
      asideW: r.asideW,
      pasideW: p.asideW,
      headerH: r.headerH,
      pheaderH: p.headerH,
      rs,
    })
}
for (const a of anomalies) console.log(JSON.stringify(a))
console.log(
  'SHIFTS',
  shifts.slice(0, 30).map((s) => ({
    t: Math.round(s.t),
    v: +s.value.toFixed(4),
    src: s.sources
      .map((x) => x.node)
      .filter(Boolean)
      .slice(0, 3),
  })),
)
await browser.close()
