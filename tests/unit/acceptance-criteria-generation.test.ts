import { describe, expect, it } from 'vitest'
import { unwrapAcResult } from './workspace-generation-test-helpers'
import type { PrdDocument } from '@/schemas/prd'
import type { ProjectRecord } from '@/schemas/project'
import { createMockAcceptanceCriteriaGenerationService } from '@/services/mock/acceptance-criteria-generation'

const requestContext = {
  project: {
    id: 'project-finance-test',
    name: 'LedgerLeaf',
    description: 'Personal finance ledger for recording and reviewing transactions.',
    featureCanvasState: {
      nodes: [
        {
          id: 'module-transactions',
          kind: 'module',
          parentId: 'root',
          title: 'Transactions',
          description: 'Record and review money movements.',
          priority: null,
          order: 0,
        },
        {
          id: 'feature-add-transaction',
          kind: 'feature',
          parentId: 'module-transactions',
          title: 'Add transaction',
          description: '',
          priority: 'must-have',
          order: 0,
        },
      ],
    },
  } as unknown as ProjectRecord,
  document: {
    id: 'prd-project-finance-test',
    projectId: 'project-finance-test',
    documentRevision: 'revision-1',
    meaningfulRevision: 'meaningful-1',
    sourceFeatureRevision: 'feature-revision-1',
    content: {
      type: 'doc',
      content: [
        {
          type: 'heading',
          attrs: { level: 2, blockId: 'sec-core-features' },
          content: [{ type: 'text', text: '4. Core Features' }],
        },
        {
          type: 'heading',
          attrs: { level: 3, blockId: 'req-add-transaction' },
          content: [{ type: 'text', text: '4.1 Add transaction' }],
        },
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: 'Users can submit a transaction with an amount, category, and date. The application saves valid transactions and displays them in transaction history.',
            },
          ],
        },
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'Amounts must be greater than zero.' }],
        },
      ],
    },
    sectionMappings: [
      {
        sectionId: 'req-add-transaction',
        headingText: '4.1 Add transaction',
        level: 3,
        sourceFeatureIds: ['feature-add-transaction'],
      },
    ],
  } as unknown as PrdDocument,
}

describe('mock acceptance criteria generation', () => {
  it('produces specific, testable scenarios linked to their stable PRD requirement', async () => {
    const service = createMockAcceptanceCriteriaGenerationService()
    const request = {
      operationId: 'ac-test-1',
      ...requestContext,
      delayMs: 0,
    }

    const result = unwrapAcResult(await service.generateAcceptanceCriteria(request))
    const repeated = unwrapAcResult(await service.generateAcceptanceCriteria(request))

    expect(result.criteria).toHaveLength(2)
    expect(result.criteria).toEqual(repeated.criteria)
    for (const criterion of result.criteria) {
      expect(criterion.featureId).toBe('feature-add-transaction')
      expect(criterion.sourceRequirementIds).toEqual(['req-add-transaction'])
      expect(criterion.givenText).not.toContain('working in the')
      expect(criterion.whenText).not.toContain('uses add transaction')
      expect(criterion.thenText).not.toContain('Users can submit a transaction with an amount')
      expect(criterion.givenText.length).toBeGreaterThan(0)
      expect(criterion.whenText.length).toBeGreaterThan(0)
      expect(criterion.thenText.length).toBeGreaterThan(0)
    }

    expect(result.criteria[0]?.thenText).toMatch(/saved|displays/i)
    expect(result.criteria[1]?.title).toMatch(/amount/i)
    expect(result.criteria[1]?.scenarioType).toBe('validation')
  })

  it('falls back to the confirmed Feature Canvas when no requirement sentence matches', async () => {
    const service = createMockAcceptanceCriteriaGenerationService()
    const source = requestContext.document as unknown as PrdDocument
    const content = (source.content.content ?? []).slice(0, 3)
    const paragraphNode = content[2]
    if (paragraphNode?.content?.[0]) {
      paragraphNode.content[0].text =
        'Visitors browse the project summaries and open a detail view.'
    }
    const document = {
      ...source,
      content: { ...source.content, content },
    }

    const result = unwrapAcResult(
      await service.generateAcceptanceCriteria({
        operationId: 'ac-test-fallback',
        project: requestContext.project,
        document,
        delayMs: 0,
      }),
    )

    expect(result.criteria.length).toBeGreaterThan(0)
    for (const criterion of result.criteria) {
      expect(criterion.featureId).toBe('feature-add-transaction')
      expect(criterion.sourceRequirementIds).toEqual(['req-add-transaction'])
      expect(criterion.givenText.length).toBeGreaterThan(0)
      expect(criterion.whenText.length).toBeGreaterThan(0)
      expect(criterion.thenText.length).toBeGreaterThan(0)
    }
    expect(result.criteria[0]?.title).toBe('Add Transaction')
  })
})
