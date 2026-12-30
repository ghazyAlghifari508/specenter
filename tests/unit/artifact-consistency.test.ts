import { describe, expect, it } from 'vitest'
import type { FeatureHierarchyNode } from '@/features/feature-canvas/domain/hierarchy-schema'
import type {
  AcModelCriterion,
  AcModelOutput,
} from '@/features/ac/domain/generation/model-criteria'
import { ambiguousCriterionTitles, buildCanonicalAcResult } from '@/server/ai/ac-generation'
import { featuresWithoutScreen } from '@/server/ai/design-generation'
import { resolveSpecFeatureCoverage } from '@/server/ai/spec-generation'

const NOW = '2026-12-30T10:00:00.000Z'

function node(
  id: string,
  kind: FeatureHierarchyNode['kind'],
  title: string,
  parentId: string | null,
): FeatureHierarchyNode {
  return {
    id,
    projectId: 'proj_store',
    kind,
    parentId,
    title,
    description: '',
    priority: null,
    order: 0,
    createdAt: NOW,
    updatedAt: NOW,
  } as FeatureHierarchyNode
}

const nodes = [
  node('project', 'project', 'Furniture store', null),
  node('shop', 'module', 'Shop', 'project'),
  node('search', 'feature', 'Product search', 'shop'),
  node('search_filters', 'subfeature', 'Filters', 'search'),
  node('cart', 'feature', 'Shopping cart', 'shop'),
]
const features = nodes.filter((candidate) => candidate.kind === 'feature')

function rule(title: string, statement: string, extra: Partial<AcModelCriterion> = {}) {
  return {
    title,
    criterionKind: 'rule',
    statement,
    givenText: '',
    whenText: '',
    thenText: '',
    additionalConditions: [],
    scenarioType: null,
    featureRef: 'cart',
    requirementRefs: [],
    details: [],
    ...extra,
  } as AcModelCriterion
}

function acResult(criteria: AcModelCriterion[]) {
  const built = buildCanonicalAcResult(
    { criteria } as AcModelOutput,
    {
      projectId: 'proj_store',
      projectName: 'Furniture store',
      operationId: 'op',
      spec: {
        id: 'spec',
        documentRevision: 'r1',
        meaningfulRevision: 'm1',
        writeRevision: 1,
        content: { type: 'doc', content: [] },
        sectionMappings: [],
      },
      canvas: { nodes, hierarchyRevision: 'h1' } as never,
      validRequirementIds: new Set(['sec_a', 'sec_b']),
      validFeatureIds: new Set(features.map(({ id }) => id)),
    },
    NOW,
  )
  if (!built.ok) throw new Error(built.errors.join('\n'))
  return built.value.criteria
}

describe('acceptance criteria are consistent before they are accepted', () => {
  it('merges a repeated check and keeps the requirement links of both', () => {
    const criteria = acResult([
      rule('Keep quantity positive', 'A cart quantity must be at least 1.', {
        requirementRefs: ['sec_a'],
      }),
      rule('Reject empty quantities', 'A cart  quantity must be at least 1', {
        requirementRefs: ['sec_b'],
      }),
      rule('Limit quantity', 'A cart quantity must not exceed the stock.'),
    ])
    expect(criteria.map(({ displayId, title }) => [displayId, title])).toEqual([
      ['AC-001', 'Keep quantity positive'],
      ['AC-002', 'Limit quantity'],
    ])
    expect(criteria[0]?.sourceRequirementIds).toEqual(['sec_a', 'sec_b'])
    expect(criteria.map(({ order }) => order)).toEqual([0, 1])
  })

  it('keeps criteria whose supporting details differ', () => {
    const table = (cell: string) => ({
      details: [{ kind: 'table' as const, caption: null, headers: ['Case'], rows: [[cell]] }],
    })
    const statement = 'Totals follow the table.'
    expect(
      acResult([
        rule('Tax totals', statement, table('Tax')),
        rule('Discount totals', statement, table('Discount')),
      ]),
    ).toHaveLength(2)
  })

  it('keeps the same rule for two different features', () => {
    const statement = 'Results are paginated.'
    expect(
      acResult([
        rule('Paginate', statement),
        rule('Paginate', statement, { featureRef: 'search' }),
      ]),
    ).toHaveLength(2)
  })

  it('names titles that one feature uses for different behavior', () => {
    const criteria = acResult([
      rule('Update cart', 'Changing a quantity updates the total.'),
      rule('Update cart', 'Removing a product updates the total.'),
      rule('Update cart', 'Search results refresh.', { featureRef: 'search' }),
    ])
    expect(ambiguousCriterionTitles(criteria)).toEqual(['Update cart'])
  })
})

describe('Spec covers the confirmed scope before it is accepted', () => {
  const section = (heading: string, text: string, featureRefs: string[] = []) => ({
    heading,
    level: 2,
    featureRefs,
    blocks: [{ kind: 'paragraph' as const, text }],
  })

  it('links a feature the document describes without referencing it', () => {
    const { document, missing } = resolveSpecFeatureCoverage(
      {
        title: 'Store',
        summary: 'A store.',
        sections: [
          section('Overview', 'Customers use product search and pay.', []),
          section('Shopping cart rules', 'Quantities stay positive.', []),
          section('Product search', 'Search matches names.', ['search']),
        ],
      },
      features,
    )
    expect(missing).toEqual([])
    expect(document.sections.map(({ featureRefs }) => featureRefs)).toEqual([
      [],
      ['cart'],
      ['search'],
    ])
  })

  it('reports a confirmed feature that no section describes', () => {
    const { missing } = resolveSpecFeatureCoverage(
      {
        title: 'Store',
        summary: 'A store.',
        sections: [section('Overview', 'A shop.'), section('Search', 'Names.', ['search'])],
      },
      features,
    )
    expect(missing.map(({ id }) => id)).toEqual(['cart'])
  })
})

describe('Design covers the confirmed scope', () => {
  it('counts a subfeature link for its feature and reports features without a screen', () => {
    expect(featuresWithoutScreen([{ featureIds: ['search_filters'] }], nodes)).toEqual([
      { id: 'cart', title: 'Shopping cart' },
    ])
    expect(featuresWithoutScreen([{ featureIds: ['search', 'cart'] }], nodes)).toEqual([])
  })
})
