import { describe, expect, it } from 'vitest'
import {
  CATALOG_BY_ID,
  CORE_CATEGORY_DEFINITIONS,
} from '@/features/tech-stack/content/technology-catalog'
import { getTemplateCategoryIds } from '@/features/tech-stack/content/recommendation-fixtures'
import type { ConfirmedDiscoveryContext } from '@/schemas/discovery'
import { validateTechStackRecommendationOutput } from '@/server/ai/tech-stack-operations'

const confirmedDiscovery: ConfirmedDiscoveryContext = {
  projectId: 'proj_tech_stack_validation',
  projectName: 'Fintrack',
  ideaText: 'A personal finance web application for daily expenses and monthly budgets.',
  categoryKey: 'finance-fintrack',
  analysisSummary: 'Personal finance tracking for individuals.',
  items: [],
  confirmedAt: '2026-01-01T00:00:00.000Z',
}

const webCategories = getTemplateCategoryIds('fintrack-web')

function catalogTechnologyFor(categoryId: string): string {
  const technology = Object.values(CATALOG_BY_ID).find(
    (candidate) => candidate.categoryId === categoryId,
  )
  if (!technology) {
    throw new Error(`Missing catalog fixture for ${categoryId}`)
  }
  return technology.id
}

function validSelections(): Array<{
  categoryId: string
  technologyId: string | null
  rationale: string
}> {
  return webCategories.map((categoryId) => ({
    categoryId,
    technologyId: catalogTechnologyFor(categoryId),
    rationale: `Selected for ${categoryId}.`,
  }))
}

function validate(selections: ReturnType<typeof validSelections>) {
  return validateTechStackRecommendationOutput({
    output: {
      selections,
      summary: 'Focused finance stack for the confirmed web product.',
    },
    confirmedDiscovery,
    projectName: confirmedDiscovery.projectName,
  })
}

describe('Tech Stack recommendation output validation', () => {
  it('accepts complete catalog-backed coverage for the deterministic template categories', () => {
    const result = validate(validSelections())

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.value.templateKey).toBe('fintrack-web')
      expect(result.value.mode).toBe('complete')
      expect(result.value.items).toHaveLength(webCategories.length)
      expect(result.value.categories.map((category) => category.id)).toEqual(webCategories)
      expect(
        result.value.items.every(
          (item) =>
            item.recommendationStatus === 'recommended' &&
            item.technologyId !== null &&
            CORE_CATEGORY_DEFINITIONS[item.categoryId] !== undefined,
        ),
      ).toBe(true)
      expect(result.value.subtitle).toContain(confirmedDiscovery.projectName)
    }
  })

  it('preserves explicit manual selections when no catalog technology fits', () => {
    const selections = validSelections()
    const databaseSelection = selections.find((item) => item.categoryId === 'database')
    if (!databaseSelection) throw new Error('Missing database category fixture')
    databaseSelection.technologyId = null

    const result = validate(selections)

    expect(result.ok).toBe(true)
    if (result.ok) {
      const databaseItem = result.value.items.find((item) => item.categoryId === 'database')
      expect(databaseItem).toMatchObject({
        technologyId: null,
        recommendationStatus: 'manual',
      })
      expect(result.value.mode).toBe('partial')
    }
  })

  it('rejects invented technologies and cross-category catalog references', () => {
    const invented = validSelections()
    const first = invented[0]
    if (!first) throw new Error('Missing selection fixture')
    first.technologyId = 'invented-custom-framework'
    expect(validate(invented).ok).toBe(false)

    const wrongCategory = validSelections()
    const databaseSelection = wrongCategory.find((item) => item.categoryId === 'database')
    if (!databaseSelection) throw new Error('Missing database category fixture')
    databaseSelection.technologyId = 'react'
    expect(validate(wrongCategory).ok).toBe(false)
  })

  it('rejects unknown categories and missing required template coverage', () => {
    const unknownCategory = validSelections()
    unknownCategory.push({
      categoryId: 'quantum-blockchain',
      technologyId: null,
      rationale: 'Not part of the confirmed stack.',
    })
    expect(validate(unknownCategory).ok).toBe(false)

    const missingRequired = validSelections().filter((item) => item.categoryId !== 'database')
    expect(validate(missingRequired).ok).toBe(false)

    const duplicateCategory = [...validSelections(), validSelections()[0]!]
    expect(validate(duplicateCategory).ok).toBe(false)
  })
})

describe('architecture of a mobile recommendation', () => {
  const plants: ConfirmedDiscoveryContext = {
    projectId: 'proj_tech_stack_offline',
    projectName: 'Plant Watering Tracker',
    ideaText: 'A mobile app to keep plants watered. It works offline with no accounts and no sync.',
    categoryKey: 'generic',
    analysisSummary: 'An offline plant watering tracker.',
    items: [],
    confirmedAt: '2026-01-01T00:00:00.000Z',
  }

  function recommend(backendService: string | null, architectureMode?: 'mobile-baas') {
    const chosen: Record<string, string | null> = {
      'mobile-framework': 'flutter',
      'programming-language': 'dart',
      'backend-service': backendService,
      'local-storage': 'sqlite',
    }
    const result = validateTechStackRecommendationOutput({
      output: {
        selections: Object.entries(chosen).map(([categoryId, technologyId]) => ({
          categoryId,
          technologyId,
          rationale: `Decision for ${categoryId}.`,
        })),
        summary: 'On-device stack.',
      },
      confirmedDiscovery: plants,
      projectName: plants.projectName,
      platform: 'mobile',
      ...(architectureMode ? { architectureMode } : {}),
    })
    if (!result.ok) throw new Error(result.errors.join(' '))
    return result.value
  }

  it('is client-only when no backend service is recommended', () => {
    const baseline = recommend(null)

    expect(baseline.architectureMode).toBe('mobile-client-only')
    expect(baseline.categories.map((category) => category.id)).toEqual([
      'mobile-framework',
      'programming-language',
      'local-storage',
    ])
    expect(baseline.items.map((item) => item.categoryId)).not.toContain('backend-service')
    expect(baseline.mode).toBe('complete')
  })

  it('keeps the backend service architecture when one is recommended', () => {
    expect(recommend('supabase').architectureMode).toBe('mobile-baas')
  })

  it('keeps the architecture the person chose', () => {
    expect(recommend(null, 'mobile-baas').architectureMode).toBe('mobile-baas')
  })
})
