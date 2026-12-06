// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { GenerationState } from '@/components/brand/generation-state'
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

  it.each([
    ['project-analysis', 'Analyzing your project'],
    ['discovery', 'Preparing your questions'],
    ['tech-stack', 'Preparing your tech stack'],
    ['features', 'Generating your features'],
    ['prd', 'Generating your PRD'],
    ['acceptance-criteria', 'Generating acceptance criteria'],
    ['tasks', 'Generating implementation tasks'],
  ] as const)('uses the shared progress state for %s', async (operation, label) => {
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)

    await act(async () => {
      root?.render(<GenerationState operation={operation} />)
    })

    expect(container.textContent).toContain(label)
    expect(container.querySelector('.sp-logo')).not.toBeNull()
    expect(container.textContent).not.toContain('Structuring')
    expect(container.textContent).not.toContain('Organizing')
    expect(container.querySelector('button')).toBeNull()

    const progress = container.querySelector('[role="progressbar"]')
    expect(progress?.getAttribute('aria-label')).toBe('Generation progress')
    expect(progress?.getAttribute('aria-valuetext')).toBe('In progress')
    expect(progress?.hasAttribute('aria-valuenow')).toBe(false)
  })

  it('uses the project analysis operation without exposing a cancel action', async () => {
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)

    await act(async () => {
      root?.render(<AnalysisState status="loading" />)
    })

    expect(container.textContent).toContain('Analyzing your project')
    expect(container.querySelector('button')).toBeNull()
  })
})
