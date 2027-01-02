import type { ProjectIntegrationActor } from './project-integration-helpers'
import {
  makeCompletableIntegrationDiscoveryDraft,
  makeIntegrationProjectId,
  storeSuccessfulFeatureOperation,
} from './project-integration-helpers'
import {
  completeDiscovery,
  completeTechStackAndGenerateFeatures,
  createDraftProject,
  saveTechStackDraft,
} from '@/server/project-lifecycle'
import {
  buildRecommendedBaseline,
  createDraftFromBaseline,
} from '@/features/tech-stack/content/recommendation-fixtures'
import { evaluateStackCompatibility } from '@/features/tech-stack/compatibility-rules'
import { buildCanonicalFeatureHandoff } from '@/features/tech-stack/domain/stack-validation'
import { computeStackRevision } from '@/schemas/tech-stack'
import type { ProjectRecord } from '@/schemas/project'
import {
  SpecModelDocumentSchema,
  type SpecModelDocument,
} from '@/features/prd/domain/generation/model-document'
import { resolveConfirmedTechnologyContext } from '@/features/tech-stack/domain/stack-capabilities'

/** Complete provider response for this garden-planning integration fixture.
 * The caller still owns the requirement statements being exercised. */
export function gardenAdaptiveSpec(project: ProjectRecord, output: unknown): SpecModelDocument {
  const model = SpecModelDocumentSchema.parse(output)
  const stack = resolveConfirmedTechnologyContext(project)
  return {
    ...model,
    sections: [
      ...model.sections.map((section) => ({
        ...section,
        categories: section.featureRefs.length
          ? ['functional' as const]
          : section.heading === 'Product overview'
            ? ['overview' as const]
            : ['business-rules' as const],
      })),
      {
        heading: 'Product scope',
        level: 2,
        categories: ['scope'],
        featureRefs: [],
        blocks: [
          {
            kind: 'paragraph',
            text: 'The confirmed garden-planning features cover plot and planting records.',
          },
        ],
      },
      {
        heading: 'Quality and retention',
        level: 2,
        categories: ['non-functional', 'business-rules'],
        featureRefs: [],
        blocks: [
          {
            kind: 'paragraph',
            text: 'Report invalid planting quantities next to the input and preserve unsaved values. Archived records are excluded from active results.',
          },
        ],
      },
      {
        heading: 'System architecture',
        level: 2,
        categories: ['architecture'],
        featureRefs: [],
        blocks: [
          {
            kind: 'table',
            representation: 'architecture-components',
            headers: ['Component', 'Boundary', 'Responsibility'],
            rows: [
              ['Garden workspace', 'client', 'Enter and review plot plantings'],
              ['Application service', 'server', 'Validate plantings and enforce role-based access'],
            ],
          },
          {
            kind: 'table',
            representation: 'architecture-edges',
            headers: ['From', 'To', 'Interaction'],
            rows: [
              [
                'Garden workspace',
                'Application service',
                'Submit planting data and receive saved records',
              ],
            ],
          },
        ],
      },
      {
        heading: 'Database Schema',
        level: 2,
        categories: ['data'],
        featureRefs: [],
        blocks: [
          {
            kind: 'table',
            representation: 'relational-fields',
            headers: [
              'Entity',
              'Field',
              'Type',
              'Key',
              'Required',
              'Constraint or lifecycle',
              'Referenced entity',
              'Referenced field',
              'Foreign key group',
            ],
            rows: [
              [
                'Planting',
                'id',
                'identifier',
                'primary',
                'yes',
                'Stable planting identifier',
                'none',
                'none',
                'none',
              ],
              [
                'Planting',
                'quantity',
                'integer',
                'none',
                'yes',
                'Greater than zero',
                'none',
                'none',
                'none',
              ],
            ],
          },
        ],
      },
      {
        heading: 'Technology stack',
        level: 2,
        categories: ['technology-stack'],
        featureRefs: [],
        blocks: [
          {
            kind: 'table',
            representation: 'technology-stack',
            headers: ['Technology', 'Responsibility and constraints'],
            rows: [
              ...new Map(
                (stack?.selected ?? []).map((selection) => [
                  selection.name,
                  [selection.name, selection.description || selection.categoryName],
                ]),
              ).values(),
            ],
          },
        ],
      },
    ],
  }
}

export interface P08PlanningFixture {
  projectId: string
  projectName: string
  project: ProjectRecord
  featureId: string
}

/**
 * Drives one test-owned project through the real canonical planning chain to
 * the `features` stage with a persisted Feature Canvas. The Feature Generation
 * operation is represented by the existing test-owned fixture helper (it is
 * already-completed generation, not a fabricated invalid row).
 */
export async function createP08PlanningProject(
  actor: ProjectIntegrationActor,
  label: string,
  extraFeatures: readonly { id: string; title: string }[] = [],
): Promise<P08PlanningFixture> {
  const ideaText =
    'A garden planning application for tracking plots, plantings and harvests with role-based access.'
  const name = `P08 disposable garden planner ${label}`
  const draft = makeCompletableIntegrationDiscoveryDraft({
    ideaText,
    inferredName: name,
    analysisSummary: ideaText,
  })
  const projectId = makeIntegrationProjectId(`p08-${label}`)
  const created = await createDraftProject(
    { projectId, name, description: ideaText, discoveryDraft: draft },
    actor.request,
  )
  if (!created.ok) throw new Error(created.reason)
  const discovery = await completeDiscovery(
    {
      projectId,
      draft,
      expectedRevision: created.project.revision ?? 0,
      expectedWriteRevision: created.project.discoveryWriteRevision ?? 0,
    },
    actor.request,
  )
  if (!discovery.ok || !discovery.project.confirmedDiscovery) {
    throw new Error('Discovery completion failed')
  }
  const stack = createDraftFromBaseline({
    projectId,
    baseline: buildRecommendedBaseline({
      projectName: name,
      confirmedDiscovery: discovery.project.confirmedDiscovery,
      mode: 'complete',
    }),
  })
  stack.compatibility = evaluateStackCompatibility(stack)
  const savedStack = await saveTechStackDraft(
    {
      projectId,
      techStackDraft: stack,
      expectedRevision: discovery.project.revision ?? 0,
      expectedWriteRevision: discovery.project.techStackWriteRevision ?? 0,
    },
    actor.request,
  )
  if (!savedStack.ok) throw new Error(savedStack.reason)
  const handoff = buildCanonicalFeatureHandoff({
    operationId: globalThis.crypto.randomUUID(),
    projectId,
    projectName: name,
    confirmedDiscovery: discovery.project.confirmedDiscovery,
    draft: stack,
    stackRevision: computeStackRevision(stack),
    seedNodes: [
      { id: 'root_garden', kind: 'project', parentId: null, title: name },
      { id: 'mod_plots', kind: 'module', parentId: 'root_garden', title: 'Plot management' },
      { id: 'feat_plant', kind: 'feature', parentId: 'mod_plots', title: 'Record plantings' },
      {
        id: 'sub_validate',
        kind: 'subfeature',
        parentId: 'feat_plant',
        title: 'Validate planting quantity',
      },
      ...extraFeatures.flatMap(({ id, title }) => [
        { id, kind: 'feature' as const, parentId: 'mod_plots', title },
        { id: `${id}_view`, kind: 'subfeature' as const, parentId: id, title: `View ${title}` },
      ]),
    ],
    generatedAt: new Date().toISOString(),
  })
  await storeSuccessfulFeatureOperation(handoff)
  const planning = await completeTechStackAndGenerateFeatures(
    {
      projectId,
      techStackDraft: stack,
      featureGenerationHandoff: handoff,
      expectedRevision: savedStack.project.revision ?? 0,
      expectedWriteRevision: savedStack.project.techStackWriteRevision ?? 0,
    },
    actor.request,
  )
  if (!planning.ok || !planning.project.featureCanvasState) {
    throw new Error(`Planning setup failed: ${planning.ok ? 'missing canvas' : planning.reason}`)
  }
  const canvas = planning.project.featureCanvasState
  return {
    projectId,
    projectName: name,
    project: planning.project,
    featureId: canvas.nodes.find((node) => node.kind === 'feature')!.id,
  }
}
