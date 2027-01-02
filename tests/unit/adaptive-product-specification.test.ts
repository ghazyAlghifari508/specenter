import { getSchema } from '@tiptap/core'
import { describe, expect, it, vi } from 'vitest'
import { computeHierarchyRevision } from '@/features/feature-canvas/domain/hierarchy-schema'
import {
  buildEditorDocumentFromModelDocument,
  type SpecModelBlock,
  type SpecModelDocument,
} from '@/features/prd/domain/generation/model-document'
import {
  resolveSpecCapabilityPlan,
  validateAdaptiveSpec,
} from '@/features/prd/domain/generation/adaptive-spec'
import {
  SPEC_TABLE_COLUMNS,
  readStructuredSpecTables,
} from '@/features/prd/domain/structured-tables'
import {
  extractTocHeadings,
  normalizeBlockIdentities,
  reconcileSectionMappings,
} from '@/features/prd/domain/document-identity'
import {
  validatePrdDocument,
  validateSectionMappings,
} from '@/features/prd/domain/document-validation'
import {
  buildPrdEditorExtensions,
  serializePrdJsonToMarkdown,
} from '@/features/prd/editor/editor-extensions'
import {
  provisionalSpecFromPartial,
  buildProvisionalSpecDocument,
} from '@/features/prd/domain/generation/provisional-document'
import {
  PrdJsonNodeSchema,
  PrdSectionMappingSchema,
  type SpecTableRepresentation,
} from '@/schemas/prd'
import {
  computeDiscoveryRevision,
  computeStackRevision,
  FeatureGenerationHandoffSchema,
} from '@/schemas/tech-stack'
import type { AuthorizedAiProjectContext } from '@/server/ai/context'
import { executeSpecDocumentGeneration } from '@/server/ai/spec-generation'
import { resolveAiRuntime } from '@/server/ai/runtime'
import { AcModelOutputSchema } from '@/features/ac/domain/generation/model-criteria'
import {
  buildAcPromptContext,
  buildCanonicalAcResult,
  resolveAcGenerationSource,
} from '@/server/ai/ac-generation'
import { specSections, specSectionById } from '@/server/ai/prompt-material'
import {
  buildCanvas,
  buildProject,
  buildStackDraft,
  externalApiFixture,
  padelBookingFixture,
  spaceGameFixture,
  staticPortfolioFixture,
  type PrdFixture,
} from './prd-generation.fixtures'

function mobileManagedFixture(): PrdFixture {
  const id = 'proj_field_notes'
  const name = 'Field Notes'
  const description =
    'A mobile application for saving and reviewing inspection records in a managed backend.'
  return {
    project: buildProject({
      id,
      name,
      description,
      platform: 'mobile',
      confirmedDiscovery: {
        projectId: id,
        projectName: name,
        ideaText: description,
        categoryKey: 'generic',
        analysisSummary: 'Capture inspection entries and sync saved records.',
        items: [],
        confirmedAt: '2026-12-05T00:00:00.000Z',
      },
      techStackDraft: buildStackDraft(id, [
        { categoryId: 'mobile-framework', technologyId: 'flutter' },
        { categoryId: 'backend-service', technologyId: 'firebase' },
      ]),
    }),
    canvas: buildCanvas(id, name, description, [
      {
        title: 'Inspection records',
        features: [
          {
            title: 'Capture inspection',
            description: 'The inspector enters an observation and saves the inspection record.',
          },
          {
            title: 'Review inspections',
            description: 'The inspector opens saved inspection records and reviews observations.',
          },
        ],
      },
    ]),
  }
}

function contextFor(
  fixture: PrdFixture,
  platform: 'web' | 'mobile' = 'web',
): AuthorizedAiProjectContext {
  const discovery = fixture.project.confirmedDiscovery
  const draft = fixture.project.techStackDraft
  if (!discovery || !draft) throw new Error('Expected confirmed planning fixture')
  const discoveryRevision = computeDiscoveryRevision(discovery)
  const stackRevision = computeStackRevision(draft)
  const techStackDraft = { ...draft, discoveryRevision, stackRevision }
  const canvas = {
    ...fixture.canvas,
    discoveryRevision,
    stackRevision,
    hierarchyRevision: computeHierarchyRevision(
      fixture.canvas.nodes,
      fixture.canvas.scopeExclusions,
    ),
  }
  const handoff = FeatureGenerationHandoffSchema.parse({
    operationId: 'op_spec_scope',
    projectId: fixture.project.id,
    projectName: fixture.project.name,
    discoveryRevision,
    stackRevision,
    status: 'ready',
    confirmedDiscovery: discovery,
    categories: draft.categories,
    selections: draft.selections,
    customTechnologies: draft.customTechnologies,
    seedNodes: canvas.nodes,
    generatedAt: canvas.updatedAt,
  })
  return {
    confirmedDiscovery: discovery,
    techStackDraft,
    discoveryDraft: null,
    row: {
      id: fixture.project.id,
      ownerId: fixture.project.ownerId,
      name: fixture.project.name,
      description: fixture.project.description,
      platform,
      lifecycle: 'active',
      planningStage: 'features',
      isDraft: true,
      discoveryDraft: null,
      confirmedDiscovery: discovery,
      techStackDraft,
      featureGenerationHandoff: handoff,
      featureCanvasState: canvas,
      initialPrdHandoff: null,
      assistantState: null,
      revision: 3,
      discoveryWriteRevision: 1,
      techStackWriteRevision: 1,
      assistantWriteRevision: 0,
      createdAt: new Date(fixture.project.createdAt),
      updatedAt: new Date(fixture.project.updatedAt),
      archivedAt: null,
      deletedAt: null,
    },
  }
}

function planFor(context: AuthorizedAiProjectContext) {
  if (!context.confirmedDiscovery || !context.techStackDraft || !context.row.featureCanvasState)
    throw new Error('Expected planning')
  return resolveSpecCapabilityPlan({
    platform: context.row.platform === 'mobile' ? 'mobile' : 'web',
    discovery: context.confirmedDiscovery,
    draft: context.techStackDraft,
    nodes: context.row.featureCanvasState.nodes,
  })
}

function table(representation: SpecTableRepresentation, rows: string[][]): SpecModelBlock {
  return { kind: 'table', representation, headers: [...SPEC_TABLE_COLUMNS[representation]], rows }
}

function staticModel(context: AuthorizedAiProjectContext): SpecModelDocument {
  const features =
    context.row.featureCanvasState?.nodes.filter((node) => node.kind === 'feature') ?? []
  return {
    title: 'Portfolio',
    summary: 'Present selected work to potential clients.',
    sections: [
      {
        heading: 'Purpose and scope',
        level: 2,
        categories: ['overview', 'scope'],
        featureRefs: [],
        blocks: [
          {
            kind: 'paragraph',
            text: 'Present confirmed work and contact details for recruiters and potential clients.',
          },
        ],
      },
      ...features.map((feature): SpecModelDocument['sections'][number] => ({
        heading: feature.title,
        level: 2,
        categories: ['functional'],
        featureRefs: [feature.id],
        blocks: [{ kind: 'paragraph', text: feature.description || feature.title }],
      })),
      {
        heading: 'Presentation quality',
        level: 2,
        categories: ['non-functional'],
        featureRefs: [],
        blocks: [
          {
            kind: 'paragraph',
            text: 'Project detail links are keyboard accessible and images resize within the viewport without obscuring the project description.',
          },
        ],
      },
      {
        heading: 'Rendering and stack',
        level: 2,
        categories: ['architecture', 'technology-stack'],
        featureRefs: [],
        blocks: [
          table('architecture-components', [
            ['Static site', 'client', 'Render project descriptions and contact links'],
          ]),
          table(
            'technology-stack',
            planFor(context).confirmedTechnologies.map((name) => [
              name,
              'Confirmed presentation stack',
            ]),
          ),
        ],
      },
    ],
  }
}

describe('production adaptive specification contract', () => {
  it('resolves static, device-local, relational, API-only and managed mobile capabilities from confirmed decisions', () => {
    const staticPlan = planFor(contextFor(staticPortfolioFixture()))
    expect(staticPlan.requiredData).toEqual([])
    expect(staticPlan.architectureBoundaries).not.toContain('server')
    expect(staticPlan.authentication).toBe('not-established')
    const local = planFor(contextFor(spaceGameFixture()))
    expect(local.requiredData).toEqual(['local-storage'])
    expect(local.architectureBoundaries).not.toContain('server')
    const relational = planFor(contextFor(padelBookingFixture()))
    expect(relational.requiredData).toContain('relational-fields')
    expect(relational.architectureBoundaries).toContain('server')
    expect(relational.authentication).toBe('selected')
    const external = planFor(contextFor(externalApiFixture()))
    expect(external.requiredData).toEqual(['api-contracts'])
    expect(external.architectureBoundaries).toContain('external')
    expect(external.architectureBoundaries).not.toContain('server')
    const mobile = mobileManagedFixture()
    const managed = planFor(contextFor(mobile, 'mobile'))
    expect(managed.managedServices).toEqual(['Firebase'])
    expect(managed.allowedData).toContain('document-fields')
    expect(managed.requiredData).toContain('document-fields')
    expect(managed.allowedData).not.toContain('relational-fields')
    expect(managed.architectureBoundaries).toContain('managed')
    expect(managed.architectureBoundaries).not.toContain('server')
    expect(managed.authentication).toBe('not-established')
  })

  it('rejects unsupported persistence, unknown technology, duplicate behavior and invalid relationship endpoints', () => {
    const context = contextFor(staticPortfolioFixture())
    const model = staticModel(context)
    const features =
      context.row.featureCanvasState?.nodes.filter((node) => node.kind === 'feature') ?? []
    expect(validateAdaptiveSpec(model, planFor(context), features)).toEqual([])
    model.sections.push({
      heading: 'Database Schema',
      level: 2,
      categories: ['data'],
      featureRefs: [],
      blocks: [
        table('relational-fields', [
          ['Account', 'id', 'uuid', 'primary', 'yes', 'Unique', 'none', 'none', 'none'],
        ]),
      ],
    })
    const architecture = model.sections.find((section) =>
      section.categories?.includes('architecture'),
    )
    architecture?.blocks.push(
      table('architecture-edges', [['Static site', 'Invented server', 'Fetch']]),
      table('technology-stack', [['Unselected DB', 'Persist records']]),
    )
    const functional = model.sections.find((section) => section.categories?.includes('functional'))
    if (functional) functional.blocks.push(...functional.blocks)
    const errors = validateAdaptiveSpec(model, planFor(context), features)
    expect(errors).toContain(
      'Unsupported data representation: relational-fields. Respect the confirmed persistence model.',
    )
    expect(errors).toContain('Unknown endpoint in architecture relationship.')
    expect(errors).toContain('Technology table contains an unselected technology.')
    expect(errors).toContain('Repeated functional requirement. State each behavior once.')
  })

  it('accepts architecture-specific data and journey representations without requiring a universal heading list', async () => {
    const scenarios = [
      {
        fixture: spaceGameFixture(),
        heading: 'Local Storage Schema',
        quality:
          'Restore the last valid player state after a refresh and handle unreadable stored progress.',
        blocks: [
          table('local-storage', [
            [
              'player-progress',
              'Visited planets and position',
              'Restore after refresh; reset invalid state',
            ],
          ]),
        ],
        components: [
          ['Game client', 'client', 'Run exploration'],
          ['Device storage', 'device', 'Persist progress'],
        ],
        edges: [['Game client', 'Device storage', 'Save and restore progress']],
      },
      {
        fixture: padelBookingFixture(),
        heading: 'Database Schema',
        quality: 'Concurrent requests must not reserve overlapping active intervals on one court.',
        blocks: [
          table('relational-fields', [
            [
              'Court',
              'id',
              'identifier',
              'primary',
              'yes',
              'Stable court id',
              'none',
              'none',
              'none',
            ],
            [
              'Reservation',
              'id',
              'identifier',
              'primary',
              'yes',
              'Stable reservation id',
              'none',
              'none',
              'none',
            ],
            [
              'Reservation',
              'courtId',
              'identifier',
              'foreign',
              'yes',
              'References Court.id',
              'Court',
              'id',
              'court_fk',
            ],
          ]),
          table('relational-relationships', [
            [
              'Court',
              'Reservation',
              '1..1:0..N',
              'Reservations belong to a court',
              'Reservation',
              'court_fk',
            ],
          ]),
        ],
        components: [
          ['Booking client', 'client', 'Select a free interval'],
          ['Booking service', 'server', 'Validate availability and venue permissions'],
        ],
        edges: [['Booking client', 'Booking service', 'Submit reservation']],
      },
      {
        fixture: externalApiFixture(),
        heading: 'API Data Contracts',
        quality:
          'Keep the selected location visible while loading conditions and show a retry action when the weather service fails.',
        blocks: [
          table('api-contracts', [
            [
              'Retrieve forecast',
              'Weather API',
              'Selected location',
              'Current conditions and forecast',
              'Show retry action',
            ],
          ]),
        ],
        components: [
          ['Weather dashboard', 'client', 'Display conditions'],
          ['Weather API', 'external', 'Provide weather data'],
        ],
        edges: [['Weather dashboard', 'Weather API', 'Request selected location forecast']],
      },
      {
        fixture: mobileManagedFixture(),
        heading: 'Document Model',
        quality:
          'Preserve an unsaved inspection when a network request fails and show whether the record has synced.',
        blocks: [
          table('document-fields', [
            ['Inspections', 'observation', 'string', 'yes', 'Saved inspection observation'],
          ]),
        ],
        components: [
          ['Mobile client', 'client', 'Capture observations'],
          ['Managed inspections', 'managed', 'Persist and retrieve records'],
        ],
        edges: [['Mobile client', 'Managed inspections', 'Save and retrieve inspection records']],
      },
    ]
    for (const scenario of scenarios) {
      const context = contextFor(
        scenario.fixture,
        scenario.fixture.project.platform === 'mobile' ? 'mobile' : 'web',
      )
      const features = scenario.fixture.canvas.nodes.filter((node) => node.kind === 'feature')
      const plan = planFor(context)
      const model: SpecModelDocument = {
        title: scenario.fixture.project.name,
        summary: scenario.fixture.project.description,
        sections: [
          {
            heading: 'Purpose and boundary',
            level: 2,
            categories: ['overview', 'scope'],
            featureRefs: [],
            blocks: [{ kind: 'paragraph', text: scenario.fixture.project.description }],
          },
          ...features.map((feature): SpecModelDocument['sections'][number] => ({
            heading: feature.title,
            level: 2,
            categories: ['functional'],
            featureRefs: [feature.id],
            blocks: [{ kind: 'paragraph', text: feature.description || feature.title }],
          })),
          {
            heading: 'Quality requirements',
            level: 2,
            categories: ['non-functional'],
            featureRefs: [],
            blocks: [{ kind: 'paragraph', text: scenario.quality }],
          },
          {
            heading: 'Architecture',
            level: 2,
            categories: ['architecture'],
            featureRefs: [],
            blocks: [
              table('architecture-components', scenario.components),
              table('architecture-edges', scenario.edges),
            ],
          },
          {
            heading: scenario.heading,
            level: 2,
            categories: ['data'],
            featureRefs: [],
            blocks: scenario.blocks,
          },
          {
            heading: 'Selected technologies',
            level: 2,
            categories: ['technology-stack'],
            featureRefs: [],
            blocks: [
              table(
                'technology-stack',
                plan.confirmedTechnologies.map((name) => [
                  name,
                  'Selected implementation responsibility',
                ]),
              ),
            ],
          },
        ],
      }
      expect(validateAdaptiveSpec(model, plan, features), scenario.fixture.project.name).toEqual([])
      const built = buildEditorDocumentFromModelDocument(model)
      expect(readStructuredSpecTables(built.content).map((item) => item.representation)).toEqual(
        expect.arrayContaining(plan.requiredData),
      )
      expect(await serializePrdJsonToMarkdown(built.content)).toContain(scenario.quality)
      expect(built.sectionMappings.flatMap((mapping) => mapping.sourceFeatureIds)).toEqual(
        features.map((feature) => feature.id),
      )
    }
  })

  it('runs actual server generation with bounded validation recovery, preserves semantic tables in the editor and supplies traceable AC material', async () => {
    const context = contextFor(staticPortfolioFixture())
    const model = staticModel(context)
    const wrong = {
      ...model,
      sections: model.sections.filter((section) => !section.categories?.includes('functional')),
    }
    const provider = vi
      .fn()
      .mockResolvedValueOnce({
        output: wrong,
        usage: {},
        text: JSON.stringify(wrong),
        finishReason: 'stop',
      })
      .mockResolvedValueOnce({
        output: model,
        usage: {},
        text: JSON.stringify(model),
        finishReason: 'stop',
      })
    const overrides = {
      structuredGenerator: provider,
      limits: { maxAttempts: 2, backoffBaseMs: 0 },
    }
    const result = await executeSpecDocumentGeneration({
      operationId: 'op_adaptive',
      context,
      runtime: resolveAiRuntime(overrides),
      overrides,
      signal: new AbortController().signal,
      hooks: {
        beginAttempt: async () => ({
          attemptId: null,
          attemptNumber: 1,
          startedAtMs: Date.now(),
          startedAtIso: new Date().toISOString(),
        }),
        finishAttempt: async () => undefined,
      },
    })
    expect(provider).toHaveBeenCalledTimes(2)
    expect(result.title).toContain('Product Specification')
    const document = normalizeBlockIdentities(
      PrdJsonNodeSchema.parse(
        getSchema(buildPrdEditorExtensions()).nodeFromJSON(result.content).toJSON(),
      ),
    )
    const mappings = reconcileSectionMappings(document, result.sectionMappings).map((mapping) =>
      PrdSectionMappingSchema.parse(mapping),
    )
    const canvas = context.row.featureCanvasState
    if (!canvas) throw new Error('Expected scope')
    const featureIds = new Set(
      canvas.nodes.filter((node) => node.kind === 'feature').map((node) => node.id),
    )
    expect(validatePrdDocument(document).ok).toBe(true)
    expect(validateSectionMappings(document, mappings, featureIds).ok).toBe(true)
    expect(readStructuredSpecTables(document).map((item) => item.representation)).toEqual([
      'architecture-components',
      'technology-stack',
    ])
    expect(await serializePrdJsonToMarkdown(document)).toContain('Static site')
    const provisional = provisionalSpecFromPartial(model)
    expect(provisional).not.toBeNull()
    if (!provisional) throw new Error('Expected preview')
    expect(buildProvisionalSpecDocument(provisional)?.headings.map((h) => h.sectionId)).toEqual(
      extractTocHeadings(result.content)
        .slice(1)
        .map((h) => h.sectionId),
    )
    expect(
      specSections({ content: document, sectionMappings: mappings }).some((section) =>
        section.categories?.includes('non-functional'),
      ),
    ).toBe(true)
    const spec = {
      id: 'spec',
      documentRevision: result.documentRevision,
      meaningfulRevision: result.meaningfulRevision,
      writeRevision: 1,
      content: document,
      sectionMappings: mappings,
    }
    const acContext = { ...context, row: { ...context.row, planningStage: 'workspace' as const } }
    const source = resolveAcGenerationSource(acContext, spec, canvas)
    const prompt = buildAcPromptContext(acContext, source)
    expect(
      prompt.requirements.some((requirement) => requirement.categories?.includes('scope')),
    ).toBe(false)
    const requirement = prompt.requirements.find((item) => item.categories?.includes('functional'))
    if (!requirement) throw new Error('Expected functional requirement')
    const criterion = {
      title: 'Open the confirmed introduction',
      criterionKind: 'rule',
      statement: 'The introduction contains the confirmed professional summary.',
      featureRef: requirement.sourceFeatureIds[0],
      requirementRefs: [requirement.id],
    }
    const buildContext = {
      projectId: context.row.id,
      projectName: context.row.name,
      operationId: 'ac_op',
      spec,
      canvas,
      validRequirementIds: new Set(source.requirementIds),
      validFeatureIds: featureIds,
    }
    const valid = buildCanonicalAcResult(
      AcModelOutputSchema.parse({ criteria: [criterion] }),
      buildContext,
      result.generatedAt,
    )
    expect(valid.ok && valid.value.criteria[0]?.sourceRequirementIds).toEqual([requirement.id])
    expect(
      buildCanonicalAcResult(
        AcModelOutputSchema.parse({ criteria: [{ ...criterion, requirementRefs: [] }] }),
        buildContext,
        result.generatedAt,
      ).ok,
    ).toBe(false)
  })

  it('keeps structured relationships and edited table content in a single canonical representation', () => {
    const model: SpecModelDocument = {
      title: 'Local application',
      summary: 'Save progress.',
      sections: [
        {
          heading: 'Journey',
          level: 2,
          categories: ['user-flow'],
          featureRefs: ['feature_progress'],
          blocks: [
            table('flow-nodes', [
              ['Open', 'Load progress', 'entry'],
              ['Play', 'Explore', 'terminal'],
            ]),
            table('flow-edges', [['Open', 'Play', 'Progress loaded or new session']]),
          ],
        },
        {
          heading: 'Local Storage Schema',
          level: 2,
          categories: ['data'],
          featureRefs: ['feature_progress'],
          blocks: [
            table('local-storage', [
              ['progress', 'Explored locations', 'Recover default state after invalid JSON'],
            ]),
          ],
        },
      ],
    }
    const built = buildEditorDocumentFromModelDocument(model)
    const tables = readStructuredSpecTables(built.content)
    expect(tables.find((item) => item.representation === 'flow-edges')?.rows).toEqual([
      ['Open', 'Play', 'Progress loaded or new session'],
    ])
    expect(tables.find((item) => item.representation === 'local-storage')?.rows[0]?.[0]).toBe(
      'progress',
    )
    const edited = {
      ...built.content,
      content: built.content.content?.filter(
        (node) => node.attrs?.specRepresentation !== 'local-storage',
      ),
    }
    expect(
      readStructuredSpecTables(edited).some((item) => item.representation === 'local-storage'),
    ).toBe(false)
  })
  it('marks invalid historical foreign references unresolved in downstream prompt material', () => {
    const built = buildEditorDocumentFromModelDocument({
      title: 'Legacy specification',
      summary: 'Historical data model',
      sections: [
        {
          heading: 'Purpose',
          level: 2,
          featureRefs: [],
          blocks: [{ kind: 'paragraph', text: 'Keep records' }],
        },
        {
          heading: 'Schema',
          level: 2,
          categories: ['data'],
          featureRefs: ['record'],
          blocks: [
            {
              kind: 'table',
              representation: 'relational-fields',
              headers: ['Entity', 'Field', 'Type', 'Key', 'Required', 'Constraint or lifecycle'],
              rows: [
                ['Record', 'id', 'uuid', 'primary', 'yes', 'Identifier'],
                ['Record', 'owner_id', 'uuid', 'foreign', 'yes', 'References Missing.id'],
              ],
            },
          ],
        },
      ],
    })
    const before = structuredClone(built.content)
    const sections = specSections(built)
    const tableSection = sections.find((section) => section.categories?.includes('data'))
    expect(tableSection?.text).toContain('Structured diagram data is unresolved')
    expect(tableSection?.text).toContain('unknown or ambiguous target field')
    const mapping = built.sectionMappings.find((section) => section.headingText === 'Schema')
    if (!mapping) throw new Error('Missing schema section')
    expect(specSectionById(built, mapping.sectionId)?.text).toContain('Resolve these relationships')
    expect(built.content).toEqual(before)
  })
})
