import { describe, expect, it } from 'vitest'
import { evaluateStackCompatibility } from '@/features/tech-stack/compatibility-rules'
import {
  buildRecommendedBaseline,
  createDraftFromBaseline,
} from '@/features/tech-stack/content/recommendation-fixtures'

describe('compatibility conflict copy', () => {
  it('names the required ecosystem as a product name, not an internal id', () => {
    const draft = createDraftFromBaseline({
      projectId: 'proj_conflict',
      baseline: buildRecommendedBaseline({
        projectName: 'StockTrack',
        platform: 'web',
        architectureMode: 'separate-frontend-backend',
        confirmedDiscovery: {
          projectId: 'proj_conflict',
          projectName: 'StockTrack',
          ideaText: 'An inventory system for a small business.',
          categoryKey: 'generic',
          analysisSummary: 'Inventory management.',
          items: [],
          confirmedAt: '2026-12-31T00:00:00.000Z',
        },
      }),
    })
    const selections = [
      ...draft.selections.filter(
        (item) => item.categoryId !== 'frontend' && item.categoryId !== 'ui-library',
      ),
      {
        categoryId: 'frontend',
        technologyId: 'svelte',
        recommendationStatus: 'manual' as const,
        rationale: '',
      },
      {
        categoryId: 'ui-library',
        technologyId: 'shadcn-ui',
        recommendationStatus: 'manual' as const,
        rationale: '',
      },
    ]

    const messages = evaluateStackCompatibility({ ...draft, selections }).issues.map(
      (issue) => issue.message,
    )

    expect(messages).toContain('shadcn/ui is built for React and is incompatible with Svelte.')
  })
})
