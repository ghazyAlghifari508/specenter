import { describe, expect, it } from 'vitest'
import { resolveLegacyProjectPlatform } from '@/features/projects/domain/project-platform'
import { detectRecommendationTemplate } from '@/features/tech-stack/content/recommendation-fixtures'
import type { ConfirmedDiscoveryContext } from '@/schemas/discovery'
import { CreateDraftProjectInputSchema } from '@/schemas/project'
import { ProjectTechStackDraftSchema } from '@/schemas/tech-stack'

describe('first-class project platform contracts', () => {
  it('defaults new project creation to Web and accepts an explicit Mobile selection', () => {
    const base = {
      name: 'Atlas',
      description: 'A planning tool',
      discoveryDraft: {
        ideaText: 'A planning tool',
        categoryKey: 'generic' as const,
        inferredName: 'Atlas',
        analysisSummary: 'Summary',
        currentQuestionIndex: 0,
        viewMode: 'questions' as const,
        questions: [],
        answers: {},
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    }
    expect(CreateDraftProjectInputSchema.parse(base).platform).toBe('web')
    expect(CreateDraftProjectInputSchema.parse({ ...base, platform: 'mobile' }).platform).toBe(
      'mobile',
    )
    expect(CreateDraftProjectInputSchema.safeParse({ ...base, platform: 'desktop' }).success).toBe(
      false,
    )
  })

  it('lets the explicit project platform drive technology recommendation templates', () => {
    const confirmed: ConfirmedDiscoveryContext = {
      projectId: 'proj_1',
      projectName: 'Fintrack',
      ideaText: 'A personal finance web application for monthly budgets',
      categoryKey: 'finance-fintrack',
      analysisSummary: 'Finance tracking.',
      items: [],
      confirmedAt: '2026-01-01T00:00:00.000Z',
    }
    expect(detectRecommendationTemplate(confirmed, 'web')).toBe('fintrack-web')
    expect(detectRecommendationTemplate(confirmed, 'mobile')).toBe('generic-mobile')
  })

  it('resolves legacy mobile projects as Mobile without turning mobile-first responsive web into Mobile', () => {
    expect(
      resolveLegacyProjectPlatform({
        description: 'A native mobile app for tracking fitness on Android and iOS',
      }),
    ).toBe('mobile')
    expect(resolveLegacyProjectPlatform({ description: 'An Android expense tracker' })).toBe(
      'mobile',
    )
    expect(
      resolveLegacyProjectPlatform({
        description: 'A mobile-first responsive website and web app for booking salons',
      }),
    ).toBe('web')
    expect(resolveLegacyProjectPlatform({ description: 'A team planning tool' })).toBe('web')

    const mobileStack = ProjectTechStackDraftSchema.parse({
      projectId: 'proj_legacy',
      discoveryRevision: 'disc_rev',
      stackRevision: 'stack_rev',
      categories: [
        { id: 'mobile-framework', name: 'Mobile framework', description: '', required: true },
      ],
      baseline: null,
      selections: [
        {
          categoryId: 'mobile-framework',
          technologyId: 'flutter',
          recommendationStatus: 'recommended',
          rationale: 'One codebase for both stores.',
        },
      ],
      customTechnologies: {},
      compatibility: { stackRevision: 'stack_rev', status: 'not-checked', issues: [] },
      updatedAt: '2026-01-01T00:00:00.000Z',
    })
    expect(
      resolveLegacyProjectPlatform({
        description: 'A personal finance product',
        techStackDraft: mobileStack,
      }),
    ).toBe('mobile')
  })
})
