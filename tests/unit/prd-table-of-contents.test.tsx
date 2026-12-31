// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PrdOutlinePicker, PrdTableOfContents } from '@/features/prd/components/table-of-contents'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const headings = [
  { sectionId: 'sec-overview', level: 2, text: '1. Overview', index: 0 },
  { sectionId: 'sec-background', level: 3, text: '1.1 Background', index: 1 },
  { sectionId: 'sec-users', level: 3, text: '1.2 Target users', index: 2 },
  { sectionId: 'sec-requirements', level: 2, text: '3. Requirements', index: 3 },
  { sectionId: 'sec-functional', level: 3, text: '3.1 Functional requirements', index: 4 },
]

describe('shared document outline', () => {
  let container: HTMLDivElement
  let root: Root

  afterEach(async () => {
    if (root) {
      await act(async () => root.unmount())
    }
    container?.remove()
  })

  async function renderOutline(activeSectionId: string | null, onSelectSection = vi.fn()) {
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
    await act(async () => {
      root.render(
        <PrdTableOfContents
          headings={headings}
          activeSectionId={activeSectionId}
          onSelectSection={onSelectSection}
        />,
      )
    })
    return onSelectSection
  }

  it('lists only top-level sections without numbering or subsection entries', async () => {
    await renderOutline('sec-overview')

    const nav = container.querySelector('nav[aria-label="On this page"]')
    expect(nav).not.toBeNull()
    expect(nav?.textContent).toContain('Overview')
    expect(nav?.textContent).toContain('Requirements')
    expect(nav?.textContent).not.toContain('1. Overview')
    expect(nav?.textContent).not.toContain('Background')
    expect(nav?.textContent).not.toContain('Functional requirements')
    expect(nav?.querySelectorAll('button')).toHaveLength(2)
    expect(nav?.querySelector('span.w-px')).not.toBeNull()
  })

  it('marks the first section while the reader is above every section', async () => {
    // Before any section scrolls into view, and when the document title is on top.
    await renderOutline(null)

    const current = container.querySelectorAll('[aria-current="location"]')
    expect(current).toHaveLength(1)
    expect(current[0]!.textContent).toContain('Overview')
  })

  it('keeps the active item transparent with a neutral vertical indicator', async () => {
    await renderOutline('sec-overview')

    const buttons = Array.from(container.querySelectorAll('button'))
    const active = buttons.find((button) => button.getAttribute('aria-current') === 'location')
    expect(active?.textContent).toContain('Overview')
    expect(active?.className).not.toContain('border')
    expect(active?.className).not.toContain('bg-surface')
    expect(active?.querySelector('span.bg-foreground')).not.toBeNull()
    const inactive = buttons.find((button) => button !== active)
    expect(inactive?.getAttribute('aria-current')).toBeNull()
    expect(inactive?.querySelector('span.bg-foreground')).toBeNull()
  })

  it('resolves a visible subsection to its owning main section', async () => {
    await renderOutline('sec-background')

    const active = Array.from(container.querySelectorAll('button')).find(
      (button) => button.getAttribute('aria-current') === 'location',
    )
    expect(active?.textContent).toContain('Overview')
  })

  it('navigates to the canonical section id when a label is selected', async () => {
    const onSelectSection = await renderOutline('sec-overview')

    const requirements = Array.from(container.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('Requirements'),
    )
    await act(async () => requirements?.click())
    expect(onSelectSection).toHaveBeenCalledWith('sec-requirements')
  })

  it('keeps the narrow-width picker on the same flat top-level entries', async () => {
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
    const onSelectSection = vi.fn()

    await act(async () => {
      root.render(
        <PrdOutlinePicker
          headings={headings}
          activeSectionId="sec-background"
          onSelectSection={onSelectSection}
        />,
      )
    })

    const picker = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Choose document section"]',
    )
    expect(picker?.textContent).toContain('Overview')

    await act(async () => picker?.click())
    const mobileMenu = document.body.querySelector('[data-testid="mobile-toc-popup"]')
    expect(mobileMenu).not.toBeNull()
    expect(mobileMenu?.textContent).toContain('Requirements')
    expect(mobileMenu?.textContent).not.toContain('1.1 Background')

    const requirementsButton = Array.from(mobileMenu!.querySelectorAll('button')).find(
      (button) => button.textContent?.trim() === 'Requirements',
    )
    expect(requirementsButton).toBeDefined()

    await act(async () => requirementsButton?.click())
    expect(onSelectSection).toHaveBeenCalledWith('sec-requirements')
    expect(document.body.querySelector('[data-testid="mobile-toc-popup"]')).toBeNull()
  })

  it('renders nothing for a document without headings', async () => {
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)

    await act(async () => {
      root.render(
        <PrdTableOfContents headings={[]} activeSectionId={null} onSelectSection={vi.fn()} />,
      )
    })

    expect(container.querySelector('nav[aria-label="On this page"]')).toBeNull()
  })
})
