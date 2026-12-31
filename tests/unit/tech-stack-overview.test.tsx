// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RecommendationOverview } from '@/features/tech-stack/components/recommendation-overview'
import {
  buildRecommendedBaseline,
  createDraftFromBaseline,
} from '@/features/tech-stack/content/recommendation-fixtures'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const draft = createDraftFromBaseline({
  projectId: 'proj_overview',
  baseline: buildRecommendedBaseline({
    projectName: 'StockTrack',
    platform: 'web',
    architectureMode: 'full-stack-framework',
    confirmedDiscovery: {
      projectId: 'proj_overview',
      projectName: 'StockTrack',
      ideaText: 'An inventory system for a small business.',
      categoryKey: 'generic',
      analysisSummary: 'Inventory management.',
      items: [],
      confirmedAt: '2026-12-31T00:00:00.000Z',
    },
  }),
})

describe('stack overview after an architecture change', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
  })

  it('does not present the other architecture’s summary as the current stack', () => {
    const onReset = vi.fn()
    act(() => {
      root.render(
        <RecommendationOverview
          draft={{ ...draft, architectureMode: 'separate-frontend-backend' }}
          modifiedCount={0}
          onResetToRecommended={onReset}
        />,
      )
    })

    const summary = draft.baseline?.summary
    expect(summary).toBeTruthy()
    expect(container.textContent).not.toContain(summary)
    expect(container.textContent).not.toContain('AI recommended stack')
    expect(container.textContent).toContain('recommendation was made for Full-stack framework')

    const reset = [...container.querySelectorAll('button')].find((button) =>
      button.textContent?.includes('Reset to recommended'),
    )
    act(() => reset?.click())
    expect(onReset).toHaveBeenCalledTimes(1)
  })

  it('keeps the recommendation summary while the architecture is unchanged', () => {
    act(() => {
      root.render(
        <RecommendationOverview draft={draft} modifiedCount={0} onResetToRecommended={() => {}} />,
      )
    })

    expect(container.textContent).toContain('AI recommended stack')
    expect(container.textContent).toContain(draft.baseline?.summary)
  })
})
