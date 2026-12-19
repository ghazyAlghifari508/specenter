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
const measure = async (label) => {
  const data = await page.evaluate(() => {
    const r = (el) => (el ? el.getBoundingClientRect().toJSON() : null)
    const nav = document.querySelector('nav[aria-label="Workspace artifacts"]')
    const header = document.querySelector('header')
    const aside = document.querySelector('aside[aria-label="Workspace secondary panel"]')
    const main = document.querySelector('main')
    return {
      path: location.pathname,
      nav: r(nav),
      header: r(header),
      aside: r(aside),
      main: r(main),
      tabs: [...nav.querySelectorAll('button')].map((b) => ({
        t: b.textContent.replace(/\s+/g, ' ').trim(),
        r: r(b),
      })),
      right: [...header.querySelectorAll('button')]
        .slice(-4)
        .map((b) => ({ t: b.textContent.replace(/\s+/g, ' ').trim(), r: r(b) })),
    }
  })
  console.log(label, JSON.stringify(data))
}
await measure('SPEC')
await page.locator('nav[aria-label="Workspace artifacts"] button').nth(1).click()
await page.waitForURL('**/ac')
await page.waitForTimeout(200)
await measure('AC')
await page.locator('nav[aria-label="Workspace artifacts"] button').nth(0).click()
await page.waitForURL('**/prd')
await page.waitForTimeout(200)
await measure('SPEC2')
await browser.close()
