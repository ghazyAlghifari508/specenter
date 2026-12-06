// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PrdTableOfContents } from '@/features/prd/components/table-of-contents'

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

  it('keeps each heading label and its disclosure control in one row with the control on the right', async () => {
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)

    await act(async () => {
      root.render(
        <PrdTableOfContents
          headings={headings}
          activeSectionId="sec-overview"
          onSelectSection={vi.fn()}
        />,
      )
    })

    const row = container.querySelector('[role="group"][aria-label="1. Overview"]')
    expect(row).not.toBeNull()
    const controls = Array.from(row!.querySelectorAll('button'))
    expect(controls[0]?.textContent).toContain('1. Overview')
    expect(controls[1]?.getAttribute('aria-label')).toBe('Collapse 1. Overview')
  })

  it('keeps the mobile outline collapsed behind the current-section picker and removes the left stripe', async () => {
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
    const onSelectSection = vi.fn()

    await act(async () => {
      root.render(
        <PrdTableOfContents
          headings={headings}
          activeSectionId="sec-overview"
          onSelectSection={onSelectSection}
        />,
      )
    })

    const picker = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Choose document section"]',
    )
    expect(picker?.textContent).toContain('1. Overview')
    expect(
      container.querySelector('[role="group"][aria-label="1. Overview"]')?.className,
    ).not.toContain('border-l')

    await act(async () => picker?.click())
    const mobileMenu = document.body.querySelector('[data-testid="mobile-toc-popup"]')
    expect(mobileMenu).not.toBeNull()
    const requirementsButton = Array.from(mobileMenu!.querySelectorAll('button')).find(
      (button) => button.textContent?.trim() === '3. Requirements',
    )
    expect(requirementsButton).toBeDefined()

    await act(async () => requirementsButton?.click())
    expect(onSelectSection).toHaveBeenCalledWith('sec-requirements')
    expect(document.body.querySelector('[data-testid="mobile-toc-popup"]')).toBeNull()
  })

  it('opens the first section group and keeps navigation separate from collapse controls', async () => {
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
    const onSelectSection = vi.fn()

    await act(async () => {
      root.render(
        <PrdTableOfContents
          headings={headings}
          activeSectionId="sec-overview"
          onSelectSection={onSelectSection}
        />,
      )
    })

    expect(container.querySelector('button[aria-label="Collapse 1. Overview"]')).not.toBeNull()
    expect(container.textContent).toContain('1.1 Background')
    expect(container.querySelector('button[aria-label="Expand 3. Requirements"]')).not.toBeNull()

    const overviewLink = Array.from(
      container.querySelectorAll<HTMLButtonElement>('nav button'),
    ).find((button) => button.textContent?.trim() === '1. Overview')!
    await act(async () => overviewLink.click())
    expect(onSelectSection).toHaveBeenCalledWith('sec-overview')
    expect(container.querySelector('button[aria-label="Collapse 1. Overview"]')).not.toBeNull()
  })

  it('collapses groups independently and expands the active heading path', async () => {
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)

    await act(async () => {
      root.render(
        <PrdTableOfContents
          headings={headings}
          activeSectionId="sec-overview"
          onSelectSection={vi.fn()}
        />,
      )
    })

    await act(async () => {
      container
        .querySelector<HTMLButtonElement>('button[aria-label="Collapse 1. Overview"]')
        ?.click()
    })
    expect(container.textContent).not.toContain('1.1 Background')
    expect(container.querySelector('button[aria-label="Expand 1. Overview"]')).not.toBeNull()

    await act(async () => {
      root.render(
        <PrdTableOfContents
          headings={headings}
          activeSectionId="sec-users"
          onSelectSection={vi.fn()}
        />,
      )
    })
    expect(container.textContent).toContain('1.2 Target users')
    expect(container.querySelector('button[aria-label="Collapse 1. Overview"]')).not.toBeNull()
  })
})
