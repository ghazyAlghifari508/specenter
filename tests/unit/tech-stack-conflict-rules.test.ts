import { describe, expect, it } from 'vitest'
import { evaluateStackCompatibility } from '@/features/tech-stack/compatibility-rules'
import {
  buildRecommendedBaseline,
  createDraftFromBaseline,
} from '@/features/tech-stack/content/recommendation-fixtures'
import { searchCatalogTechnologies } from '@/features/tech-stack/content/technology-catalog'

function separateStack(picks: Record<string, string>) {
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
    ...draft.selections.filter((item) => !(item.categoryId in picks)),
    ...Object.entries(picks).map(([categoryId, technologyId]) => ({
      categoryId,
      technologyId,
      recommendationStatus: 'manual' as const,
      rationale: '',
    })),
  ]
  return { ...draft, selections }
}

function conflictMessages(picks: Record<string, string>): string[] {
  return evaluateStackCompatibility(separateStack(picks)).issues.map((issue) => issue.message)
}

describe('compatibility conflict copy', () => {
  it('names the required ecosystem as a product name, not an internal id', () => {
    expect(conflictMessages({ frontend: 'svelte', 'ui-library': 'shadcn-ui' })).toContain(
      'shadcn/ui is built for React and is incompatible with Svelte.',
    )
  })
})

describe('authentication against a dedicated backend', () => {
  const laravel = { frontend: 'svelte', 'backend-framework': 'laravel', 'backend-runtime': 'php' }

  it('rejects a TypeScript auth library on a PHP API even with a JavaScript UI', () => {
    expect(conflictMessages({ ...laravel, authentication: 'authjs' }).join(' ')).toContain(
      'Auth.js is designed for',
    )
  })

  it('accepts the backend’s own auth package', () => {
    expect(
      conflictMessages({ ...laravel, authentication: 'laravel-sanctum' }).join(' '),
    ).not.toContain('Sanctum')
  })

  it('keeps a TypeScript auth library valid on a Node.js API', () => {
    expect(
      conflictMessages({
        frontend: 'svelte',
        'backend-framework': 'express',
        'backend-runtime': 'nodejs',
        authentication: 'authjs',
      }).join(' '),
    ).not.toContain('Auth.js')
  })
})

describe('authentication choices for a PHP backend', () => {
  it('offers only options a Laravel API can run', () => {
    const offered = searchCatalogTechnologies(
      'authentication',
      '',
      {},
      { activeEcosystems: new Set(['php']), activeFrameworkIds: new Set(['laravel']) },
    ).map((technology) => technology.id)

    expect(offered).toContain('laravel-sanctum')
    expect(offered).not.toContain('authjs')
    expect(offered).not.toContain('better-auth')
  })
})
