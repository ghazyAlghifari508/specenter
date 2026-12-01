import fs from 'node:fs'
import path from 'node:path'
import { chromium } from '@playwright/test'

/**
 * Records the real Specenter workspace for the landing hero preview.
 *
 * Each scene runs in its own browser context so page-load frames are dropped,
 * then the clips are concatenated by `scripts/encode-workspace-video.mjs`.
 * The fixture project is synthetic demo data from `tests/e2e/fixtures`; no real
 * account, credential or private project is used.
 */

const OUT_DIR = path.join(process.cwd(), 'recording')
const SCENE_DIR = path.join(OUT_DIR, 'scenes')
const FIXTURE = path.join(process.cwd(), 'tests/e2e/fixtures/completed-project.json')

const SESSION_KEY = 'specenter.mock-session.v1'
const PROJECTS_KEY = 'specenter.mock-projects.v2'
const BILLING_KEY = 'specenter.mock-account-subscriptions.v1'
const PROJECT_ID = 'proj_campus_equipment_1'
const BASE = 'http://localhost:3000'

const fixture = JSON.parse(fs.readFileSync(FIXTURE, 'utf8'))

const EMPTY_PREFERENCES = {
  role: null,
  experienceLevel: null,
  codingTools: [],
  planningHabit: null,
  softwareTypes: [],
  planningGoals: [],
}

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
  draftPreferences: EMPTY_PREFERENCES,
  committedPreferences: EMPTY_PREFERENCES,
  updatedAt: new Date().toISOString(),
}

/**
 * Playwright video capture does not render the OS cursor, so an arrow is drawn
 * at the pointer position reported by real browser input events.
 */
const CURSOR_INIT = `(() => {
  if (window.__specenterCursorInstalled) return;
  window.__specenterCursorInstalled = true;
  const mount = () => {
    const node = document.createElement('div');
    node.setAttribute('data-recording-cursor', '');
    node.style.cssText = [
      'position:fixed','left:0','top:0','z-index:2147483647','pointer-events:none',
      'width:18px','height:18px','transform:translate3d(-100px,-100px,0)',
      'transition:transform 90ms linear',
      'filter:drop-shadow(0 1px 2px rgba(0,0,0,0.35))'
    ].join(';');
    node.innerHTML = '<svg viewBox="0 0 20 20" width="18" height="18" fill="none"><path d="M4 2.5 L15.5 11 L10.2 11.8 L13 17.2 L10.6 18.3 L7.9 12.9 L4 16 Z" fill="#ffffff" stroke="#171717" stroke-width="1.2" stroke-linejoin="round"/></svg>';
    document.body.appendChild(node);
    const place = (event) => {
      node.style.transform = 'translate3d(' + (event.clientX - 2) + 'px,' + (event.clientY - 2) + 'px,0)';
    };
    window.addEventListener('mousemove', place, true);
  };
  if (document.body) mount();
  else document.addEventListener('DOMContentLoaded', mount, { once: true });
})();`

async function createContext(browser) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
    recordVideo: { dir: SCENE_DIR, size: { width: 1440, height: 900 } },
  })

  await context.addInitScript(
    ({ sessionKey, sessionValue, projectsKey, projectsValue, billingKey, billingValue }) => {
      if (!localStorage.getItem(sessionKey)) {
        localStorage.setItem(sessionKey, JSON.stringify(sessionValue))
      }
      if (!localStorage.getItem(projectsKey)) {
        localStorage.setItem(projectsKey, JSON.stringify(projectsValue))
      }
      if (billingValue && !localStorage.getItem(billingKey)) {
        localStorage.setItem(billingKey, JSON.stringify(billingValue))
      }
    },
    {
      sessionKey: SESSION_KEY,
      sessionValue: session,
      projectsKey: PROJECTS_KEY,
      projectsValue: fixture.projectEnvelope,
      billingKey: BILLING_KEY,
      billingValue: fixture.billing,
    },
  )

  await context.addInitScript({ content: CURSOR_INIT })
  return context
}

async function open(page, pathname, readyText) {
  await page.goto(`${BASE}${pathname}`, { waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => document.body.innerText.trim().length > 60, null, {
    timeout: 25000,
  })
  if (readyText) {
    await page.waitForFunction(
      (text) => document.body.innerText.includes(text),
      readyText,
      { timeout: 25000 },
    )
  }
  await page.waitForTimeout(700)
}

async function glide(page, x, y, steps = 20) {
  await page.mouse.move(x, y, { steps })
}

const timings = {}

async function recordScene(browser, name, run) {
  const context = await createContext(browser)
  const page = await context.newPage()
  page.setDefaultTimeout(25000)
  const startedAt = Date.now()

  // Marks the moment the recorded UI is actually on screen, so the encoder can
  // drop the navigation/hydration frames that precede it.
  const mark = () => (Date.now() - startedAt) / 1000
  const marks = await run(page, mark)
  const video = page.video()
  await page.close()
  await context.close()
  const source = await video.path()
  const target = path.join(SCENE_DIR, `${name}.webm`)
  fs.copyFileSync(source, target)
  timings[name] = marks
  console.log('scene', name, '->', target, JSON.stringify(marks))
}

async function main() {
  fs.rmSync(OUT_DIR, { recursive: true, force: true })
  fs.mkdirSync(SCENE_DIR, { recursive: true })

  const browser = await chromium.launch()

  await recordScene(browser, '01-idea', async (page, mark) => {
    await open(page, '/projects/new', 'What are you building?')
    const start = mark()
    const composer = page.locator('textarea').first()
    await composer.click()
    await page.waitForTimeout(200)
    await composer.pressSequentially('Campus equipment reservation app for students', {
      delay: 32,
    })
    await page.waitForTimeout(1500)
    return { start: start + 0.3, end: mark() }
  })

  await recordScene(browser, '02-prd', async (page, mark) => {
    await open(page, `/projects/${PROJECT_ID}`, 'Product Requirements Document')
    const start = mark()
    await glide(page, 860, 430, 18)
    await page.waitForTimeout(700)
    await page.mouse.wheel(0, 320)
    await page.waitForTimeout(1800)
    return { start: start + 0.3, end: mark() }
  })

  await recordScene(browser, '03-tech-stack', async (page, mark) => {
    await open(page, `/projects/${PROJECT_ID}/tech-stack`, 'Choose your tech stack')
    const start = mark()
    await glide(page, 780, 400, 18)
    await page.waitForTimeout(600)
    await page.mouse.wheel(0, 260)
    await page.waitForTimeout(1600)
    return { start: start + 0.3, end: mark() }
  })

  await recordScene(browser, '04-features', async (page, mark) => {
    await open(page, `/projects/${PROJECT_ID}/features`, 'Feature Canvas')
    const start = mark()
    await glide(page, 690, 279, 18)
    await page.waitForTimeout(400)
    await page.mouse.click(690, 279)
    await page.waitForTimeout(1200)
    await glide(page, 900, 460, 18)
    await page.waitForTimeout(900)
    return { start: start + 0.3, end: mark() }
  })

  await recordScene(browser, '05-revision', async (page, mark) => {
    await open(page, `/projects/${PROJECT_ID}`, 'Product Requirements Document')
    const start = mark()
    const composer = page.locator('textarea').last()
    await composer.click()
    await page.waitForTimeout(300)
    await composer.pressSequentially('Add a recurring reminders section to the product scope.', {
      delay: 28,
    })
    await page.waitForTimeout(400)
    await page.keyboard.press('Enter')
    await page.waitForTimeout(3200)
    await glide(page, 150, 300, 16)
    await page.waitForTimeout(600)
    const review = page.getByRole('button', { name: 'Review changes' })
    if (await review.count()) {
      await review.first().click()
      await page.waitForTimeout(2600)
    }
    return { start: start + 0.3, end: mark() }
  })

  await recordScene(browser, '06-ac', async (page, mark) => {
    await open(page, `/projects/${PROJECT_ID}/ac`, 'Acceptance criteria')
    const start = mark()
    await glide(page, 820, 470, 18)
    await page.waitForTimeout(500)
    await page.mouse.wheel(0, 300)
    await page.waitForTimeout(1700)
    return { start: start + 0.3, end: mark() }
  })

  await recordScene(browser, '07-tasks', async (page, mark) => {
    await open(page, `/projects/${PROJECT_ID}/tasks`, 'Auto layout')
    const start = mark()
    await glide(page, 700, 460, 18)
    await page.waitForTimeout(500)
    await page.mouse.wheel(0, 220)
    await page.waitForTimeout(1700)
    return { start: start + 0.3, end: mark() }
  })

  await recordScene(browser, '08-export', async (page, mark) => {
    await open(page, `/projects/${PROJECT_ID}/export`, 'Download your planning files')
    const start = mark()
    await glide(page, 900, 520, 18)
    await page.waitForTimeout(1900)
    return { start: start + 0.3, end: mark() }
  })

  fs.writeFileSync(path.join(SCENE_DIR, 'timings.json'), JSON.stringify(timings, null, 2))

  await browser.close()
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
