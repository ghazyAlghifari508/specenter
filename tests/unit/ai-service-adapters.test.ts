import { beforeEach, describe, expect, it, vi } from 'vitest'
import { buildConfirmedDiscoveryContext } from '@/schemas/discovery'
import type { ConfirmedDiscoveryContext } from '@/schemas/discovery'
import { evaluateStackCompatibility } from '@/features/tech-stack/compatibility-rules'
import {
  buildRecommendedBaseline,
  createDraftFromBaseline,
  getTemplateCategoryIds,
} from '@/features/tech-stack/content/recommendation-fixtures'
import { CATALOG_BY_ID } from '@/features/tech-stack/content/technology-catalog'

const aiFns = vi.hoisted(() => ({
  analyzeIdeaAiFn: vi.fn(),
  generateAdaptiveQuestionsAiFn: vi.fn(),
  generateFollowUpQuestionsAiFn: vi.fn(),
  recommendDiscoveryAnswerAiFn: vi.fn(),
  recommendAllDiscoveryAnswersAiFn: vi.fn(),
  recommendTechStackAiFn: vi.fn(),
  retryTechStackCategoryAiFn: vi.fn(),
  getAiOperationStatusFn: vi.fn(),
  cancelAiOperationFn: vi.fn(),
  startDurableTechStackRecommendationFn: vi.fn(),
  startFeatureGenerationFn: vi.fn(),
}))

vi.mock('@/services/ai-functions', () => aiFns)

import { serverDiscoveryService } from '@/services/discovery-client'
import { serverTechStackService } from '@/services/tech-stack-client'
import { makeCompletableIntegrationDiscoveryDraft } from './project-integration-helpers'

const confirmedDiscovery: ConfirmedDiscoveryContext = buildConfirmedDiscoveryContext({
  projectId: 'proj_adapter_test',
  projectName: 'Fintrack',
  draft: makeCompletableIntegrationDiscoveryDraft({
    ideaText: 'Personal finance web application for daily expenses and monthly budgets.',
    inferredName: 'Fintrack',
    analysisSummary: 'Finance tracking for individuals.',
    categoryKey: 'finance-fintrack',
  }),
  confirmedAt: '2026-01-01T00:00:00.000Z',
})

describe('runtime AI service adapters', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('routes Discovery operations through server functions and maps safe failure distinctions', async () => {
    const controller = new AbortController()
    aiFns.analyzeIdeaAiFn.mockResolvedValueOnce({
      ok: false,
      reason: 'network',
      message: 'Could not reach the AI provider.',
    })
    await expect(
      serverDiscoveryService.analyzeIdea({ ideaText: 'Idea text', signal: controller.signal }),
    ).rejects.toMatchObject({ code: 'network-interrupted' })
    expect(aiFns.analyzeIdeaAiFn).toHaveBeenCalledWith({
      data: { ideaText: 'Idea text' },
      signal: controller.signal,
    })

    aiFns.analyzeIdeaAiFn.mockResolvedValueOnce({
      ok: false,
      reason: 'cancelled',
      message: 'Cancelled.',
    })
    await expect(
      serverDiscoveryService.analyzeIdea({ ideaText: 'Idea text' }),
    ).rejects.toMatchObject({ code: 'cancelled' })

    aiFns.analyzeIdeaAiFn.mockResolvedValueOnce({
      ok: false,
      reason: 'concurrency-limit',
      message: 'Too many AI requests are running.',
    })
    await expect(
      serverDiscoveryService.analyzeIdea({ ideaText: 'Idea text' }),
    ).rejects.toMatchObject({ code: 'failed' })

    const aborted = new AbortController()
    aborted.abort()
    aiFns.analyzeIdeaAiFn.mockRejectedValueOnce(new Error('request aborted'))
    await expect(
      serverDiscoveryService.analyzeIdea({ ideaText: 'Idea text', signal: aborted.signal }),
    ).rejects.toMatchObject({ code: 'cancelled' })
  })

  it('maps Tech Stack AI failures without fabricating insufficient-usage classification', async () => {
    aiFns.recommendTechStackAiFn.mockResolvedValueOnce({
      ok: false,
      reason: 'network',
      message: 'Could not reach the AI provider.',
    })
    await expect(
      serverTechStackService.recommendStack({
        projectId: confirmedDiscovery.projectId,
        projectName: confirmedDiscovery.projectName,
        confirmedDiscovery,
      }),
    ).rejects.toMatchObject({ code: 'network-interrupted' })

    aiFns.recommendTechStackAiFn.mockResolvedValueOnce({
      ok: false,
      reason: 'concurrency-limit',
      message: 'Too many AI requests are running.',
    })
    await expect(
      serverTechStackService.recommendStack({
        projectId: confirmedDiscovery.projectId,
        projectName: confirmedDiscovery.projectName,
        confirmedDiscovery,
      }),
    ).rejects.toMatchObject({ code: 'failed' })

    aiFns.retryTechStackCategoryAiFn.mockResolvedValueOnce({
      ok: false,
      reason: 'stale',
      message: 'Project context changed.',
    })
    await expect(
      serverTechStackService.retryCategoryRecommendation({
        projectId: confirmedDiscovery.projectId,
        projectName: confirmedDiscovery.projectName,
        confirmedDiscovery,
        categoryId: 'database',
      }),
    ).rejects.toMatchObject({ code: 'failed' })
  })

  it('keeps compatibility deterministic and surfaces a durable Feature Generation failure', async () => {
    const baseline = buildRecommendedBaseline({
      projectName: confirmedDiscovery.projectName,
      confirmedDiscovery,
      mode: 'complete',
    })
    const draft = createDraftFromBaseline({
      projectId: confirmedDiscovery.projectId,
      baseline,
    })
    const compatibility = await serverTechStackService.checkCompatibility({ draft })
    expect(compatibility).toEqual(evaluateStackCompatibility(draft))
    expect(aiFns.recommendTechStackAiFn).not.toHaveBeenCalled()

    const operationId = globalThis.crypto.randomUUID()
    aiFns.startFeatureGenerationFn.mockResolvedValueOnce({ ok: true, operationId })
    aiFns.getAiOperationStatusFn.mockResolvedValueOnce({
      ok: true,
      operation: {
        status: 'failed',
        errorCode: 'provider',
        errorMessage: 'Feature Generation is unavailable.',
      },
    })
    await expect(
      serverTechStackService.generateFeatures({
        projectId: confirmedDiscovery.projectId,
        projectName: confirmedDiscovery.projectName,
        confirmedDiscovery,
        draft,
        operationId,
        expectedStackWriteRevision: 3,
      }),
    ).rejects.toMatchObject({ message: 'Feature Generation is unavailable.' })
    expect(aiFns.startFeatureGenerationFn).toHaveBeenCalledWith({
      data: { projectId: confirmedDiscovery.projectId, operationId, expectedStackWriteRevision: 3 },
    })
    expect(aiFns.getAiOperationStatusFn).toHaveBeenCalledWith({ data: { operationId } })
    expect(aiFns.recommendTechStackAiFn).not.toHaveBeenCalled()
    expect(aiFns.retryTechStackCategoryAiFn).not.toHaveBeenCalled()
  })

  it('keeps the template category contract aligned with catalog fixtures', () => {
    for (const categoryId of getTemplateCategoryIds('fintrack-web')) {
      expect(
        Object.values(CATALOG_BY_ID).some((technology) => technology.categoryId === categoryId),
      ).toBe(true)
    }
    expect(confirmedDiscovery.items.length).toBeGreaterThan(0)
  })
})
