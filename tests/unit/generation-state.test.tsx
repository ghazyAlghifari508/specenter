// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AnalysisState } from '@/features/discovery/components/analysis-state'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

describe('shared generation presentation', () => {
  let root: Root | null = null
  let container: HTMLDivElement | null = null

  afterEach(async () => {
    if (root) {
      await act(async () => root?.unmount())
    }
    container?.remove()
    root = null
    container = null
    vi.restoreAllMocks()
  })

  it('uses the animated Specenter mark without a generic diagram or outer card', async () => {
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)

    await act(async () => {
      root?.render(<AnalysisState status="loading" onCancel={() => undefined} />)
    })

    expect(container.textContent).toContain('Understanding your project')
    expect(container.textContent).toContain('Reviewing your idea to prepare the planning process.')
    expect(container.querySelector('.sp-logo')).not.toBeNull()
    expect(container.textContent).not.toContain('App idea')
    expect(container.textContent).not.toContain('Product context')
    expect(container.querySelector('section.rounded-\\[12px\\]')).toBeNull()
    expect(container.textContent).toContain('Cancel')
  })
})
