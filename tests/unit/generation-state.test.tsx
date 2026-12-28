// @vitest-environment jsdom
import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { GenerationErrorView } from '@/components/brand/generation-error-view'
import { GenerationState } from '@/components/brand/generation-state'
import { AnalysisState } from '@/features/discovery/components/analysis-state'
import {
  FeatureGenerationFailureCard,
  RecommendationFailureCard,
} from '@/features/tech-stack/components/generation-state'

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
    ['prd', 'Generating your Spec'],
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

  it('renders measurable progress with real counts and a determinate bar', async () => {
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)

    await act(async () => {
      root?.render(
        <GenerationState
          label="Generating questions"
          detail="2 of 6"
          progress={{ value: 2, max: 6 }}
        />,
      )
    })

    expect(container.textContent).toContain('Generating questions · 2 of 6')
    const progress = container.querySelector('[role="progressbar"]')
    expect(progress?.getAttribute('aria-valuemin')).toBe('0')
    expect(progress?.getAttribute('aria-valuemax')).toBe('6')
    expect(progress?.getAttribute('aria-valuenow')).toBe('2')
    expect(progress?.getAttribute('aria-valuetext')).toBe('2 of 6')
    expect(progress?.querySelector('.generation-progress-value')).not.toBeNull()
    expect(progress?.querySelector('.generation-progress-indicator')).toBeNull()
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

  it('renders the Unfinished Document artwork with the recovery actions on a bare background', async () => {
    const onBack = vi.fn()
    const onRetry = vi.fn()
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)

    await act(async () => {
      root?.render(
        <GenerationErrorView
          title="Couldn't generate your Spec"
          description="Your feature plan is saved. You can try again."
          backLabel="Back to features"
          onBack={onBack}
          onRetry={onRetry}
        />,
      )
    })

    const artwork = container.querySelector('svg.generation-error-art')
    expect(artwork?.getAttribute('viewBox')).toBe('0 0 280 190')
    expect(artwork?.getAttribute('width')).toBeNull()
    expect(artwork?.querySelector('path')?.getAttribute('d')).toContain('M9 0 H88 L116 28')
    // No surrounding error card, border, shadow or colored icon container.
    expect(container.querySelector('.bg-danger-soft')).toBeNull()
    expect(container.querySelector('section')?.className).not.toMatch(/border|shadow-|bg-/)
    expect(container.textContent).toContain('Your feature plan is saved. You can try again.')
    expect(container.textContent).toContain('Back to features')
    expect(container.textContent).toContain('Try again')

    const buttons = Array.from(container.querySelectorAll('button'))
    const retry = buttons.find((button) => button.textContent === 'Try again')
    const back = buttons.find((button) => button.textContent?.includes('Back to features'))
    expect(back?.querySelector('svg')).not.toBeNull()
    expect(back?.textContent).not.toContain('←')

    await act(async () => {
      retry?.click()
      back?.click()
    })
    expect(onRetry).toHaveBeenCalledTimes(1)
    expect(onBack).toHaveBeenCalledTimes(1)
  })

  it('gives every mounted artwork its own gradient identity', async () => {
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)

    await act(async () => {
      root?.render(
        <>
          <GenerationErrorView title="One" description="A" backLabel="Back" />
          <GenerationErrorView title="Two" description="B" backLabel="Back" />
        </>,
      )
    })

    const gradientIds = Array.from(
      container.querySelectorAll('linearGradient'),
      (gradient) => gradient.getAttribute('id') ?? '',
    )
    const gradientFills = Array.from(
      container.querySelectorAll('path[fill^="url(#"]'),
      (path) => path.getAttribute('fill') ?? '',
    )
    expect(gradientIds).toHaveLength(2)
    expect(gradientIds[0]).not.toBe(gradientIds[1])
    expect(gradientFills).toHaveLength(2)
    for (const id of gradientIds) {
      expect(gradientFills.some((fill) => fill.includes(id))).toBe(true)
    }
  })

  it('shows the approved concise copy and recovery actions for tech-stack and feature errors', async () => {
    const renderOnce = async (node: ReactNode) => {
      container = document.createElement('div')
      document.body.appendChild(container)
      root = createRoot(container)
      await act(async () => {
        root?.render(node)
      })
      const text = container.textContent ?? ''
      await act(async () => root?.unmount())
      container.remove()
      container = null
      root = null
      return text
    }

    const features = await renderOnce(
      <FeatureGenerationFailureCard onBackToTechStack={vi.fn()} onTryAgain={vi.fn()} />,
    )
    expect(features).toContain("Couldn't generate scope")
    expect(features).toContain('You can return to your tech stack or try again.')
    expect(features).toContain('Back to tech stack')
    expect(features).toContain('Try again')

    const techStack = await renderOnce(
      <RecommendationFailureCard
        onBack={vi.fn()}
        onChooseManually={vi.fn()}
        onTryAgain={vi.fn()}
      />,
    )
    expect(techStack).toContain("Couldn't generate a tech stack")
    expect(techStack).toContain('You can return to Discovery or try again.')
    expect(techStack).toContain('Back to Discovery')
    expect(techStack).toContain('Choose manually')
    expect(techStack).toContain('Try again')
  })
})
