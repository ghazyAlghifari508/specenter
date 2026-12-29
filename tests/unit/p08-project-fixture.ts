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
