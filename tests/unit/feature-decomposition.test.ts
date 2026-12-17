import { describe, expect, it } from 'vitest'
import {
  decomposeFeatureTitle,
  validateFeatureDecomposition,
} from '@/features/tech-stack/content/feature-decomposition'
import { buildFeatureSeedNodes } from '@/features/tech-stack/content/recommendation-fixtures'
import type { ConfirmedDiscoveryContext } from '@/schemas/discovery'

function confirmed(options: {
  ideaText: string
  projectName?: string
  answers?: Record<string, string>
}): ConfirmedDiscoveryContext {
  return {
    projectId: 'proj_r3840',
    projectName: options.projectName ?? 'Test Project',
    ideaText: options.ideaText,
    categoryKey: 'generic',
    analysisSummary: '',
    items: Object.entries(options.answers ?? {}).map(([code, displayValue]) => ({
      questionId: `q_${code}`,
      code,
      sectionTitle: 'Discovery',
      prompt: code,
      displayValue,
      rawAnswer: {
        questionId: `q_${code}`,
        selectedIds: [],
        otherSelected: false,
        otherText: '',
        customItems: [],
        freeText: '',
        uncertain: false,
        optionalDeclined: false,
      },
    })),
    confirmedAt: '2026-01-01T00:00:00.000Z',
  }
}

function featureTrees(context: ConfirmedDiscoveryContext) {
  const nodes = buildFeatureSeedNodes({
    projectName: context.projectName,
    confirmedDiscovery: context,
  })
  const moduleById = new Map(
    nodes.filter((node) => node.kind === 'module').map((node) => [node.id, node]),
  )
  const childrenByParent = new Map<string, typeof nodes>()
  for (const node of nodes) {
    if (!node.parentId) {
      continue
    }
    const children = childrenByParent.get(node.parentId) ?? []
    children.push(node)
    childrenByParent.set(node.parentId, children)
  }
  return {
    nodes,
    features: nodes
      .filter((node) => node.kind === 'feature')
      .map((feature) => ({
        feature,
        moduleTitle: moduleById.get(feature.parentId ?? '')?.title ?? '',
        subfeatures: (childrenByParent.get(feature.id) ?? []).filter(
          (node) => node.kind === 'subfeature',
        ),
      })),
  }
}

const FALLBACK_ANSWERS = {
  BL01: 'Individual budgeters',
  BL02: 'Using spreadsheets or documents',
  BL03: 'Save users time',
  BL04: 'Track expenses',
  BL05: 'Ease of use',
  BL06: 'No additional requirements',
}

describe('canonical feature decomposition (R38.40 §4–§6)', () => {
  it('gives every generated product feature meaningful, distinct subfeatures', () => {
    const context = confirmed({
      ideaText:
        'A personal finance app for students to track expenses, categorize transactions, set monthly budgets, and view spending reports.',
      projectName: 'Fintrack',
      answers: FALLBACK_ANSWERS,
    })
    const { nodes, features } = featureTrees(context)

    expect(features.length).toBeGreaterThan(3)
    for (const { feature, subfeatures } of features) {
      expect(subfeatures.length).toBeGreaterThanOrEqual(2)
      const titles = subfeatures.map((subfeature) => subfeature.title.toLowerCase())
      expect(new Set(titles).size).toBe(titles.length)
      for (const subfeature of subfeatures) {
        expect(subfeature.title.toLowerCase()).not.toBe(feature.title.toLowerCase())
        expect(subfeature.title.trim().length).toBeGreaterThan(3)
        expect((subfeature.subtitle ?? '').trim().length).toBeGreaterThan(0)
        expect(subfeature.parentId).toBe(feature.id)
      }
    }
    expect(validateFeatureDecomposition(nodes)).toEqual([])
    expect(new Set(nodes.map((node) => node.id)).size).toBe(nodes.length)
  })

  it('decomposes add-transaction with the confirmed behaviours instead of a generic list', () => {
    const context = confirmed({
      ideaText:
        'A personal finance app to record income and expenses, categorize transactions, set monthly budgets, and review spending reports.',
      projectName: 'Fintrack',
      answers: FALLBACK_ANSWERS,
    })
    const { features } = featureTrees(context)
    const addTransaction = features.find(({ feature }) =>
      /add transaction|record transactions/i.test(feature.title),
    )!
    const titles = addTransaction.subfeatures.map((subfeature) => subfeature.title)

    expect(titles.join(' ')).toMatch(/amount/i)
    expect(titles.join(' ')).toMatch(/category/i)
    expect(titles.join(' ')).toMatch(/note/i)
    expect(titles.join(' ')).toMatch(/submit/i)
  })

  it('adapts booking and marketplace decompositions to the confirmed domain', () => {
    const booking = featureTrees(
      confirmed({
        ideaText:
          'An appointment booking app for independent salons; customers choose a staff member, reserve a slot, pay a deposit, and can reschedule.',
        projectName: 'Bookwise',
      }),
    )
    const bookingTitles = booking.features
      .flatMap(({ subfeatures }) => subfeatures.map((subfeature) => subfeature.title))
      .join(' ')
    expect(bookingTitles).toMatch(/appointment slot/i)
    expect(bookingTitles).toMatch(/booking information/i)
    expect(bookingTitles).toMatch(/staff/i)
    expect(bookingTitles).toMatch(/deposit|payment/i)

    const marketplace = featureTrees(
      confirmed({
        ideaText:
          'A marketplace where sellers list products with stock, buyers search the catalog, filter results, check out, and track deliveries.',
        projectName: 'Shoply',
      }),
    )
    const marketplaceTitles = marketplace.features
      .flatMap(({ subfeatures }) => subfeatures.map((subfeature) => subfeature.title))
      .join(' ')
    expect(marketplaceTitles).toMatch(/search products/i)
    expect(marketplaceTitles).toMatch(/payment|order/i)
    expect(marketplaceTitles).toMatch(/stock/i)
    expect(marketplaceTitles).toMatch(/fulfilment|order status/i)
  })

  it('keeps multi-domain modules separate and decomposed', () => {
    const context = confirmed({
      ideaText:
        'Cartflow combines appointment booking for salons with a marketplace where sellers list products and buyers check out.',
      projectName: 'Cartflow',
    })
    const { features } = featureTrees(context)
    const modules = new Set(features.map(({ moduleTitle }) => moduleTitle))
    expect(modules.size).toBeGreaterThanOrEqual(2)
    for (const { subfeatures } of features) {
      expect(subfeatures.length).toBeGreaterThanOrEqual(2)
    }
    const bookingFeature = features.find(({ feature }) =>
      /appointment availability/i.test(feature.title),
    )
    const marketplaceFeature = features.find(({ feature }) =>
      /product catalog/i.test(feature.title),
    )
    expect(bookingFeature).toBeDefined()
    expect(marketplaceFeature).toBeDefined()
    expect(bookingFeature!.moduleTitle).not.toBe(marketplaceFeature!.moduleTitle)
  })

  it('respects explicit exclusions in the confirmed scope', () => {
    const context = confirmed({
      ideaText:
        'A personal finance app with monthly budgets and reports. The plan explicitly excludes online payments and has no bank synchronization.',
      projectName: 'Fintrack',
      answers: { ...FALLBACK_ANSWERS, BL06: 'No online payments or bank synchronization.' },
    })
    const { nodes } = featureTrees(context)
    const titles = nodes
      .filter((node) => node.kind === 'subfeature')
      .map((node) => node.title.toLowerCase())
      .join(' ')
    expect(titles).not.toMatch(/payment/)
    expect(titles).not.toMatch(/bank/)
  })

  it('supports non-UI backend hierarchies with decomposed service capabilities', () => {
    const context = confirmed({
      ideaText:
        'A ledger backend service exposing a ledger api with API key verification, journal entries, balance queries, and statement export.',
      projectName: 'Ledger API',
    })
    const { nodes, features } = featureTrees(context)
    const modules = nodes.filter((node) => node.kind === 'module').map((node) => node.title)
    expect(modules.length).toBeGreaterThan(0)
    expect(validateFeatureDecomposition(nodes)).toEqual([])
    for (const { subfeatures } of features) {
      expect(subfeatures.length).toBeGreaterThanOrEqual(2)
    }
    const allTitles = features
      .flatMap(({ subfeatures }) => subfeatures.map((subfeature) => subfeature.title))
      .join(' ')
    expect(allTitles).toMatch(/entry|balance|audit|export/i)
  })

  it('falls back to meaningful generic behaviours without repeating the feature title', () => {
    const context = confirmed({
      ideaText: 'A small tool that manages a collection of recipes for a single household.',
      projectName: 'Recipe Box',
    })
    const specs = decomposeFeatureTitle('Manage recipe collection', {
      confirmedDiscovery: context,
      scopeText: context.ideaText.toLowerCase(),
    })
    expect(specs.length).toBeGreaterThanOrEqual(2)
    for (const spec of specs) {
      expect(spec.title.toLowerCase()).not.toBe('manage recipe collection')
      expect(spec.title.toLowerCase()).not.toContain('recipe collection management')
      expect(spec.description.trim().length).toBeGreaterThan(0)
    }
  })

  it('derives real capability features from confirmed BL04 answers instead of a generic Core workflow', () => {
    const context = confirmed({
      ideaText:
        'An internal support ticket application for a product team covering ticket management, assignment, priority and status management, internal notes, reporting, and administration.',
      projectName: 'Helpdesk',
      answers: {
        BL04: 'Ticket management, Assignment, Priority and status management, Internal notes, Reporting, Administration',
      },
    })
    const { nodes, features } = featureTrees(context)
    const titles = nodes.map((node) => node.title)
    const featureTitles = features.map(({ feature }) => feature.title)

    expect(titles).not.toContain('Core Application')
    expect(titles).not.toContain('Core workflow')
    expect(features.some(({ moduleTitle }) => moduleTitle === 'Ticket Management')).toBe(true)
    expect(featureTitles).toEqual(
      expect.arrayContaining([
        'Ticket management',
        'Assignment',
        'Priority and status management',
        'Internal notes',
        'Reporting',
        'Administration',
      ]),
    )
    expect(validateFeatureDecomposition(nodes)).toEqual([])
    const subfeatures = nodes.filter((node) => node.kind === 'subfeature').map((node) => node.title)
    expect(subfeatures).not.toContain('Outline the supported behaviour')
    expect(subfeatures).not.toContain('Cover the confirmed states')
    expect(subfeatures).not.toContain('Present the confirmed outcome')
    expect(subfeatures.join(' ')).toMatch(/assignee|ticket|priority|status/i)
  })

  it('produces different structures for different domains and stays honest for insufficient input', () => {
    const recipe = confirmed({
      ideaText: 'A recipe box app for a household.',
      projectName: 'Recipe Box',
      answers: {
        BL04: 'Recipe collection management, Grocery list planning, Meal history',
      },
    })
    const recipeTrees = featureTrees(recipe)
    expect(recipeTrees.features.map(({ feature }) => feature.title)).toEqual(
      expect.arrayContaining([
        'Recipe collection management',
        'Grocery list planning',
        'Meal history',
      ]),
    )
    expect(recipeTrees.nodes.some((node) => node.title === 'Ticket Management')).toBe(false)

    const insufficient = confirmed({
      ideaText: 'Something useful.',
      projectName: 'Unclear',
    })
    const insufficientTrees = featureTrees(insufficient)
    expect(insufficientTrees.nodes.map((node) => node.kind)).toEqual(['project'])
    expect(insufficientTrees.features).toEqual([])
  })
})
