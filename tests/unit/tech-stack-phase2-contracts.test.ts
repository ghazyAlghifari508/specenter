import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  buildResolutionOptions,
  evaluateStackCompatibility,
} from '@/features/tech-stack/compatibility-rules'
import {
  applyResetToRecommended,
  buildRecommendedBaseline,
  createDraftFromBaseline,
  detectRecommendationTemplate,
} from '@/features/tech-stack/content/recommendation-fixtures'
import {
  CATALOG_BY_ID,
  CATALOG_TECHNOLOGIES,
  CORE_CATEGORY_DEFINITIONS,
  resolveCatalogTechnologyId,
  resolveTechnology,
  searchCatalogTechnologies,
  supportsCategory,
} from '@/features/tech-stack/content/technology-catalog'
import {
  TECH_LOGO_DARK_MAP,
  TECH_LOGO_MAP,
} from '@/features/tech-stack/content/technology-logo-map'
import {
  resolveArchitectureMode,
  switchArchitectureMode,
} from '@/features/tech-stack/domain/architecture'
import {
  resolveBaaSProvidedCapabilities,
  resolveCategoryRequirementStatus,
  resolveConfirmedTechnologyContext,
} from '@/features/tech-stack/domain/stack-capabilities'
import {
  validateTechStackDraftForSave,
  validateTechStackForCompletion,
} from '@/features/tech-stack/domain/stack-validation'
import { buildUpstreamContextSummary } from '@/features/prd/domain/context-sync'
import { buildTechStackContent } from '@/features/prd/domain/generation/sections/tech-stack'
import { resolvePrdContext } from '@/features/prd/domain/generation/project-context'
import { validateTechStackRecommendationOutput } from '@/server/ai/tech-stack-operations'
import type { ConfirmedDiscoveryContext } from '@/schemas/discovery'
import type { ProjectRecord } from '@/schemas/project'
import {
  computeDiscoveryRevision,
  computeStackRevision,
  type ArchitectureMode,
  type ProjectTechStackDraft,
  type StackSelectionItem,
} from '@/schemas/tech-stack'
import { createMockTechStackService } from '@/services/mock/tech-stack'

function makeDiscovery(options: {
  projectId?: string
  projectName?: string
  ideaText: string
  categoryKey?: ConfirmedDiscoveryContext['categoryKey']
}): ConfirmedDiscoveryContext {
  return {
    projectId: options.projectId ?? 'proj_p2_test',
    projectName: options.projectName ?? 'Phase 2 App',
    ideaText: options.ideaText,
    categoryKey: options.categoryKey ?? 'generic',
    analysisSummary: options.ideaText,
    items: [],
    confirmedAt: '2026-12-29T00:00:00.000Z',
  }
}

function makeDraft(
  discovery: ConfirmedDiscoveryContext,
  architectureMode: ArchitectureMode,
  entries: Array<[string, string | null]>,
): ProjectTechStackDraft {
  const categories = entries.map(([catId]) => ({
    ...(CORE_CATEGORY_DEFINITIONS[catId] ?? {
      id: catId,
      name: catId,
      description: '',
      required: false,
      isCustom: false,
    }),
  }))
  const selections: StackSelectionItem[] = entries.map(([catId, techId]) => ({
    categoryId: catId,
    technologyId: techId,
    recommendationStatus: techId ? 'manual' : 'manual',
    rationale: '',
  }))
  const stackRevision = computeStackRevision({
    architectureMode,
    categories,
    selections,
    customTechnologies: {},
  })
  const draft: ProjectTechStackDraft = {
    projectId: discovery.projectId,
    discoveryRevision: computeDiscoveryRevision(discovery),
    stackRevision,
    architectureMode,
    categories,
    baseline: null,
    selections,
    customTechnologies: {},
    compatibility: { stackRevision, status: 'not-checked', issues: [] },
    updatedAt: '2026-12-29T00:00:00.000Z',
  }
  return {
    ...draft,
    compatibility: evaluateStackCompatibility(draft),
  }
}

describe('Phase 02 canonical catalog, architecture, compatibility & downstream context', () => {
  it('supports cross-language separate frontend/backend and mobile architectures without false conflicts', () => {
    const discovery = makeDiscovery({ ideaText: 'Cross-language planning app.' })

    const svelteLaravel = makeDraft(discovery, 'separate-frontend-backend', [
      ['frontend', 'svelte'],
      ['backend-framework', 'laravel'],
      ['database', 'mysql'],
      ['orm', 'eloquent'],
      ['authentication', 'laravel-sanctum'],
      ['package-manager', 'composer'],
    ])
    expect(svelteLaravel.compatibility.status).toBe('compatible')
    expect(
      validateTechStackDraftForSave({
        projectId: discovery.projectId,
        draft: svelteLaravel,
        confirmedDiscovery: discovery,
      }).ok,
    ).toBe(true)

    const reactFastapi = makeDraft(discovery, 'separate-frontend-backend', [
      ['frontend', 'react'],
      ['backend-framework', 'fastapi'],
      ['database', 'postgresql'],
      ['orm', 'sqlalchemy'],
      ['package-manager', 'uv'],
    ])
    expect(reactFastapi.compatibility.status).toBe('compatible')

    const vueSpring = makeDraft(discovery, 'separate-frontend-backend', [
      ['frontend', 'vuejs'],
      ['backend-framework', 'spring-boot'],
      ['database', 'postgresql'],
      ['orm', 'hibernate'],
      ['authentication', 'spring-security'],
      ['package-manager', 'gradle'],
    ])
    expect(vueSpring.compatibility.status).toBe('compatible')

    const rnNest = makeDraft(discovery, 'mobile-with-backend', [
      ['mobile-framework', 'react-native'],
      ['backend-framework', 'nestjs'],
      ['database', 'postgresql'],
      ['orm', 'drizzle'],
      ['ui-library', 'react-native-paper'],
      ['styling', 'nativewind'],
    ])
    expect(rnNest.compatibility.status).toBe('compatible')
  })

  it('rejects hard incompatibilities while treating BaaS overlaps as non-blocking context advisories', () => {
    const discovery = makeDiscovery({ ideaText: 'Compatibility checks app.' })

    expect(
      evaluateStackCompatibility(
        makeDraft(discovery, 'separate-frontend-backend', [
          ['frontend', 'react'],
          ['backend-framework', 'fastapi'],
          ['database', 'postgresql'],
          ['orm', 'eloquent'],
        ]),
      ).status,
    ).toBe('conflict')

    expect(
      evaluateStackCompatibility(
        makeDraft(discovery, 'full-stack-framework', [
          ['frontend', 'react'],
          ['framework', 'nextjs'],
          ['database', 'mongodb'],
          ['orm', 'drizzle'],
        ]),
      ).status,
    ).toBe('conflict')

    expect(
      evaluateStackCompatibility(
        makeDraft(discovery, 'full-stack-framework', [
          ['frontend', 'vuejs'],
          ['framework', 'nuxt'],
          ['ui-library', 'shadcn-ui'],
        ]),
      ).status,
    ).toBe('conflict')

    expect(
      evaluateStackCompatibility(
        makeDraft(discovery, 'separate-frontend-backend', [
          ['frontend', 'react'],
          ['backend-framework', 'fastapi'],
          ['authentication', 'laravel-sanctum'],
        ]),
      ).status,
    ).toBe('conflict')

    expect(
      evaluateStackCompatibility(
        makeDraft(discovery, 'separate-frontend-backend', [
          ['frontend', 'react'],
          ['backend-framework', 'fastapi'],
          ['backend-service', 'supabase'],
          ['authentication', 'clerk'],
        ]),
      ),
    ).toMatchObject({
      status: 'compatible',
      issues: expect.arrayContaining([
        expect.objectContaining({ severity: 'context', resolutionKind: 'baas-overlap' }),
      ]),
    })
  })

  it('flags a programming language that no selected framework uses and offers the matching one', () => {
    const discovery = makeDiscovery({ ideaText: 'Mobile finance app.' })

    const contradictory = makeDraft(discovery, 'mobile-baas', [
      ['mobile-framework', 'expo'],
      ['programming-language', 'dart'],
      ['backend-service', 'supabase'],
    ])
    expect(contradictory.compatibility.status).toBe('conflict')
    expect(contradictory.compatibility.issues[0]).toMatchObject({
      severity: 'hard',
      affectedCategoryIds: ['programming-language'],
      message: 'Dart is not used by Expo. Choose TypeScript or change the framework.',
    })
    const { choices } = buildResolutionOptions({
      selections: contradictory.selections,
      issues: contradictory.compatibility.issues,
    })
    expect(choices.find((choice) => choice.id === 'switch-language')?.applyChanges).toEqual([
      { categoryId: 'programming-language', technologyId: 'typescript' },
    ])

    // The language only has to match one selected framework, so cross-language stacks stay valid.
    const compatibleStacks: Array<[ArchitectureMode, Array<[string, string]>]> = [
      [
        'mobile-with-backend',
        [
          ['mobile-framework', 'expo'],
          ['backend-framework', 'gin'],
          ['programming-language', 'go'],
        ],
      ],
      [
        'mobile-baas',
        [
          ['mobile-framework', 'flutter'],
          ['programming-language', 'dart'],
        ],
      ],
      [
        'full-stack-framework',
        [
          ['framework', 'nextjs'],
          ['programming-language', 'typescript'],
        ],
      ],
      [
        'separate-frontend-backend',
        [
          ['frontend', 'svelte'],
          ['backend-framework', 'laravel'],
          ['programming-language', 'php'],
        ],
      ],
      [
        'separate-frontend-backend',
        [
          ['backend-framework', 'spring-boot'],
          ['programming-language', 'kotlin'],
        ],
      ],
    ]
    for (const [mode, entries] of compatibleStacks) {
      expect(makeDraft(discovery, mode, entries).compatibility.status, entries.join(' ')).toBe(
        'compatible',
      )
    }
  })

  it('deduplicates multi-role technologies and resolves safe legacy aliases without duplicating IDs', () => {
    const ids = CATALOG_TECHNOLOGIES.map((entry) => entry.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(supportsCategory(CATALOG_BY_ID.laravel!, 'framework')).toBe(true)
    expect(supportsCategory(CATALOG_BY_ID.laravel!, 'backend-framework')).toBe(true)
    expect(supportsCategory(CATALOG_BY_ID.sqlite!, 'database')).toBe(true)
    expect(supportsCategory(CATALOG_BY_ID.sqlite!, 'local-storage')).toBe(true)
    expect(supportsCategory(CATALOG_BY_ID.bun!, 'backend-runtime')).toBe(true)
    expect(supportsCategory(CATALOG_BY_ID.bun!, 'package-manager')).toBe(true)
    expect(resolveCatalogTechnologyId('sqlite-local')).toBe('sqlite')
    expect(resolveCatalogTechnologyId('remix')).toBe('react-router')
    expect(resolveCatalogTechnologyId('nextauth')).toBe('authjs')
    expect(resolveCatalogTechnologyId('invented-tech-xyz')).toBeNull()
    expect(resolveTechnology('sqlite-local')?.id).toBe('sqlite')
    expect(
      searchCatalogTechnologies('database', 'redis').some((entry) => entry.id === 'redis'),
    ).toBe(false)
    expect(searchCatalogTechnologies('cache', 'redis').some((entry) => entry.id === 'redis')).toBe(
      true,
    )
  })

  it('switches architecture modes explicitly without leaking hidden invalid selections', () => {
    const discovery = makeDiscovery({
      ideaText: 'A personal finance web application with monthly budgets.',
      categoryKey: 'finance-fintrack',
    })
    const baseline = buildRecommendedBaseline({
      projectName: 'Fintrack',
      confirmedDiscovery: discovery,
      platform: 'web',
      architectureMode: 'full-stack-framework',
    })
    const initial = createDraftFromBaseline({ projectId: discovery.projectId, baseline })
    const switched = switchArchitectureMode({
      draft: initial,
      nextMode: 'separate-frontend-backend',
      categoryCatalog: CORE_CATEGORY_DEFINITIONS,
      resolveTechSupportsCategory: (techId, catId) =>
        Boolean(CATALOG_BY_ID[techId] && supportsCategory(CATALOG_BY_ID[techId]!, catId)),
      evaluateCompatibility: evaluateStackCompatibility,
    })

    expect(switched.draft.architectureMode).toBe('separate-frontend-backend')
    expect(switched.removedCategoryIds).toContain('framework')
    expect(switched.draft.categories.some((cat) => cat.id === 'framework')).toBe(false)
    expect(switched.draft.selections.some((sel) => sel.categoryId === 'framework')).toBe(false)
    expect(
      switched.draft.selections.find((sel) => sel.categoryId === 'frontend')?.technologyId,
    ).toBe('react')
    expect(
      switched.draft.selections.find((sel) => sel.categoryId === 'database')?.technologyId,
    ).toBe('postgresql')
    expect(switched.draft.stackRevision).not.toBe(initial.stackRevision)
    expect(resolveArchitectureMode(switched.draft, 'web')).toBe('separate-frontend-backend')

    // Reset restores architectureMode and baseline framework
    const reset = applyResetToRecommended(switched.draft)
    expect(reset.architectureMode).toBe('full-stack-framework')
    expect(reset.categories.some((cat) => cat.id === 'framework')).toBe(true)
    expect(reset.selections.find((sel) => sel.categoryId === 'framework')?.technologyId).toBe(
      'nextjs',
    )
  })

  it('validates backend-runtime mismatches, migrates multi-role frameworks, and allows integrated server-rendered views', () => {
    const discovery = makeDiscovery({ ideaText: 'Full-stack Laravel SaaS app.' })

    // Hard runtime conflict: nodejs + fastapi / laravel; bun + nextjs allowed; deno + elysia rejected
    expect(
      evaluateStackCompatibility(
        makeDraft(discovery, 'separate-frontend-backend', [
          ['frontend', 'react'],
          ['backend-framework', 'fastapi'],
          ['backend-runtime', 'nodejs'],
        ]),
      ).status,
    ).toBe('conflict')
    expect(
      evaluateStackCompatibility(
        makeDraft(discovery, 'full-stack-framework', [
          ['frontend', 'react'],
          ['framework', 'nextjs'],
          ['backend-runtime', 'bun'],
        ]),
      ).status,
    ).toBe('compatible')
    expect(
      evaluateStackCompatibility(
        makeDraft(discovery, 'separate-frontend-backend', [
          ['frontend', 'react'],
          ['backend-framework', 'elysia'],
          ['backend-runtime', 'deno'],
        ]),
      ).status,
    ).toBe('conflict')

    // Multi-role migration: Laravel moves from framework -> backend-framework and drops incompatible nodejs runtime
    const laravelFullStack = makeDraft(discovery, 'full-stack-framework', [
      ['frontend', 'svelte'],
      ['framework', 'laravel'],
      ['backend-runtime', 'nodejs'],
      ['database', 'mysql'],
    ])
    const migrated = switchArchitectureMode({
      draft: laravelFullStack,
      nextMode: 'separate-frontend-backend',
      categoryCatalog: CORE_CATEGORY_DEFINITIONS,
      resolveTechSupportsCategory: (techId, catId) =>
        Boolean(CATALOG_BY_ID[techId] && supportsCategory(CATALOG_BY_ID[techId]!, catId)),
      resolveTechImpliedRuntime: (techId) => CATALOG_BY_ID[techId]?.impliedRuntime,
      evaluateCompatibility: evaluateStackCompatibility,
    })
    expect(
      migrated.draft.selections.find((sel) => sel.categoryId === 'backend-framework')?.technologyId,
    ).toBe('laravel')
    expect(
      migrated.draft.selections.find((sel) => sel.categoryId === 'backend-runtime')?.technologyId,
    ).toBeNull()
    expect(migrated.migratedCategoryNames).toContain('Framework → Backend framework')
    expect(migrated.removedCategoryNames).toContain('Backend runtime')

    // Integrated server-rendered Laravel allows frontend to remain null on completion
    const bladeDraft = makeDraft(discovery, 'full-stack-framework', [
      ['frontend', null],
      ['framework', 'laravel'],
      ['database', 'mysql'],
      ['orm', 'eloquent'],
      ['styling', 'tailwindcss'],
    ])
    expect(
      validateTechStackForCompletion({
        projectId: discovery.projectId,
        draft: bladeDraft,
        confirmedDiscovery: discovery,
      }).ok,
    ).toBe(true)
  })

  it('supports optional AI selections, native mobile styling, and rich PRD tech stack section roles', () => {
    const discovery = makeDiscovery({
      ideaText: 'Personal finance web dashboard with user accounts and Supabase storage.',
      categoryKey: 'finance-fintrack',
    })
    const validated = validateTechStackRecommendationOutput({
      projectName: 'Fintrack',
      confirmedDiscovery: discovery,
      platform: 'web',
      output: {
        summary: 'Next.js with PostgreSQL, Drizzle, Supabase, and Better Auth.',
        selections: [
          { categoryId: 'frontend', technologyId: 'react', rationale: 'UI library.' },
          { categoryId: 'framework', technologyId: 'nextjs', rationale: 'Full-stack.' },
          { categoryId: 'backend-runtime', technologyId: 'nodejs', rationale: 'Runtime.' },
          { categoryId: 'database', technologyId: 'postgresql', rationale: 'Primary DB.' },
          { categoryId: 'orm', technologyId: 'drizzle', rationale: 'SQL ORM.' },
          { categoryId: 'styling', technologyId: 'tailwindcss', rationale: 'Styling.' },
        ],
        optionalSelections: [
          {
            categoryId: 'backend-service',
            technologyId: 'supabase',
            rationale: 'Managed backend.',
          },
          { categoryId: 'authentication', technologyId: 'better-auth', rationale: 'Auth.' },
        ],
      },
    })
    expect(validated.ok).toBe(true)
    if (validated.ok) {
      expect(
        validated.value.items.find((item) => item.categoryId === 'backend-service')?.technologyId,
      ).toBe('supabase')
      expect(
        validated.value.items.find((item) => item.categoryId === 'authentication')?.technologyId,
      ).toBe('better-auth')
    }

    // Reject conflicting optional recommendation
    const conflicting = validateTechStackRecommendationOutput({
      projectName: 'Fintrack',
      confirmedDiscovery: discovery,
      platform: 'web',
      output: {
        summary: 'Invalid auth choice.',
        selections: [
          { categoryId: 'frontend', technologyId: 'react', rationale: 'UI.' },
          { categoryId: 'framework', technologyId: 'nextjs', rationale: 'Full-stack.' },
          { categoryId: 'backend-runtime', technologyId: 'nodejs', rationale: 'Runtime.' },
          { categoryId: 'database', technologyId: 'postgresql', rationale: 'DB.' },
          { categoryId: 'orm', technologyId: 'drizzle', rationale: 'ORM.' },
          { categoryId: 'styling', technologyId: 'tailwindcss', rationale: 'CSS.' },
        ],
        optionalSelections: [
          { categoryId: 'authentication', technologyId: 'laravel-sanctum', rationale: 'Wrong.' },
        ],
      },
    })
    expect(conflicting.ok).toBe(false)

    // Flutter, SwiftUI, and Kotlin Compose all have real native styling options
    for (const eco of ['flutter', 'swift', 'kotlin'] as const) {
      const results = searchCatalogTechnologies(
        'styling',
        '',
        {},
        {
          platform: 'mobile',
          activeEcosystems: new Set([eco]),
        },
      )
      expect(results.length).toBeGreaterThan(0)
    }

    // PRD tech stack section documents architecture mode, ui-library, cache, and BaaS capabilities
    const richDraft = makeDraft(discovery, 'separate-frontend-backend', [
      ['frontend', 'react'],
      ['backend-framework', 'fastapi'],
      ['backend-service', 'supabase'],
      ['ui-library', 'shadcn-ui'],
      ['cache', 'redis'],
    ])
    const prdCtx = resolvePrdContext(
      {
        id: discovery.projectId,
        name: 'Rich App',
        description: discovery.ideaText,
        confirmedDiscovery: discovery,
        techStackDraft: richDraft,
      } as ProjectRecord,
      {
        projectId: discovery.projectId,
        discoveryRevision: computeDiscoveryRevision(discovery),
        stackRevision: richDraft.stackRevision,
        hierarchyRevision: 'hier_1',
        nodes: [],
        positions: {},
        hasInitialLayout: false,
        collapsedIds: [],
        scopeExclusions: [],
        viewport: { x: 0, y: 0, zoom: 1 },
        updatedAt: '2026-12-29T00:00:00.000Z',
      },
    )
    const sectionMd = buildTechStackContent(prdCtx, 4)
    expect(sectionMd).toContain('separate frontend backend')
    expect(sectionMd).toContain('reusable UI components')
    expect(sectionMd).toContain('auxiliary in-memory caching')
    expect(sectionMd).toContain('database, auth, storage, realtime, functions, api')
  })

  it('resolves BaaS capabilities, lean static websites, and excludes unselected options from downstream context', () => {
    const staticDiscovery = makeDiscovery({
      ideaText: 'A static informational company profile website with no backend.',
    })
    const staticBaseline = buildRecommendedBaseline({
      projectName: 'Studio Site',
      confirmedDiscovery: staticDiscovery,
      platform: 'web',
    })
    expect(
      staticBaseline.items.find((item) => item.categoryId === 'database')?.technologyId,
    ).toBeNull()
    expect(staticBaseline.items.find((item) => item.categoryId === 'orm')?.technologyId).toBeNull()

    const mobileDiscovery = makeDiscovery({
      ideaText: 'A mobile expense tracker with offline storage.',
    })
    const baasDraft = makeDraft(mobileDiscovery, 'mobile-baas', [
      ['mobile-framework', 'flutter'],
      ['backend-service', 'supabase'],
      ['authentication', null],
      ['database', null],
      ['package-manager', null],
    ])
    const baasInfo = resolveBaaSProvidedCapabilities(baasDraft)
    expect(baasInfo.capabilities).toContain('auth')
    expect(baasInfo.capabilities).toContain('database')
    expect(
      resolveCategoryRequirementStatus(
        {
          id: 'authentication',
          name: 'Authentication',
          description: '',
          required: false,
          isCustom: false,
        },
        baasDraft,
      ),
    ).toEqual({ status: 'satisfied-by-baas', providerName: 'Supabase' })

    const confirmedContext = resolveConfirmedTechnologyContext({
      techStackDraft: baasDraft,
      featureCanvasState: null,
      platform: 'mobile',
    })
    expect(confirmedContext?.selected.map((entry) => entry.technologyId)).toEqual([
      'flutter',
      'supabase',
    ])
    expect(confirmedContext?.providedByBaaS).toMatchObject({
      authentication: 'Supabase',
      database: 'Supabase',
    })

    const summary = buildUpstreamContextSummary({
      id: mobileDiscovery.projectId,
      name: 'Expense App',
      description: mobileDiscovery.ideaText,
      confirmedDiscovery: mobileDiscovery,
      techStackDraft: baasDraft,
    } as ProjectRecord)
    expect(summary.techStackItems.map((item) => item.technologyId)).toEqual(['flutter', 'supabase'])
  })

  it('keeps mock service recommendations consistent with explicit platform and architecture mode', async () => {
    const service = createMockTechStackService({ defaultDelayMs: 0 })
    const webIdea = makeDiscovery({
      ideaText: 'A personal finance application for monthly budgets.',
      categoryKey: 'finance-fintrack',
    })
    expect(detectRecommendationTemplate(webIdea, 'mobile')).toBe('generic-mobile')

    const mobileBaseline = await service.recommendStack({
      projectId: webIdea.projectId,
      projectName: 'Budget Mobile',
      confirmedDiscovery: webIdea,
      platform: 'mobile',
      architectureMode: 'mobile-client-only',
    })
    expect(mobileBaseline.architectureMode).toBe('mobile-client-only')
    expect(
      mobileBaseline.items.find((item) => item.categoryId === 'mobile-framework')?.technologyId,
    ).toBe('flutter')
    expect(
      mobileBaseline.items.find((item) => item.categoryId === 'backend-framework'),
    ).toBeUndefined()

    const separateBaseline = await service.recommendStack({
      projectId: webIdea.projectId,
      projectName: 'Budget Web',
      confirmedDiscovery: webIdea,
      platform: 'web',
      architectureMode: 'separate-frontend-backend',
    })
    expect(separateBaseline.architectureMode).toBe('separate-frontend-backend')
    expect(
      separateBaseline.items.find((item) => item.categoryId === 'backend-framework')?.technologyId,
    ).toBe('fastapi')
  })

  it('ships only sanitized local SVG logo assets matching mapped catalog logo keys', () => {
    const stackDir = path.resolve(process.cwd(), 'src/assets/logos/stack')
    const svgFiles = fs.readdirSync(stackDir).filter((file) => file.endsWith('.svg'))
    expect(svgFiles.length).toBeGreaterThan(80)

    for (const file of svgFiles) {
      const raw = fs.readFileSync(path.join(stackDir, file), 'utf8')
      expect(raw).not.toMatch(/<script|foreignObject|on[a-z]+\s*=|javascript:|currentColor/i)
    }

    for (const entry of CATALOG_TECHNOLOGIES) {
      if (entry.logoKey) {
        expect(TECH_LOGO_MAP[entry.logoKey]).toBeTruthy()
      }
      if (entry.darkLogoKey) {
        expect(TECH_LOGO_DARK_MAP[entry.darkLogoKey]).toBeTruthy()
      }
    }
  })
})
