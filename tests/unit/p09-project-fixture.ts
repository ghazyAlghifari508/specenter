import type { StructuredGenerator } from '@/server/ai/execution'
import { runDurableAiOperationJob } from '@/server/ai/worker-handler'
import { startSpecGenerationForAccount } from '@/server/ai/spec-operations'
import { startAcGenerationForAccount } from '@/server/ai/ac-operations'
import { acceptAcGeneration, acceptSpecGeneration } from '@/server/projects/workspace-operations'
import type { ProjectRecord } from '@/schemas/project'
import { createP08PlanningProject, gardenAdaptiveSpec } from './p08-project-fixture'
import type { ProjectIntegrationActor } from './project-integration-helpers'

export interface P09DesignFixture {
  projectId: string
  projectName: string
  project: ProjectRecord
  featureId: string
  criterionId: string
  requirementId: string
}

function response(output: unknown) {
  return {
    output,
    usage: { inputTokens: 50, outputTokens: 30, totalTokens: 80 },
    text: JSON.stringify(output),
    finishReason: 'stop',
  }
}

/**
 * Drives one test-owned project to a canonical P08-complete workspace
 * (committed Spec + AC) using deterministic provider doubles, never the live
 * provider. Used by the opt-in live Design verification so only the Design
 * operation under test consumes real provider requests.
 */
export async function createP09DesignProject(
  actor: ProjectIntegrationActor,
  label: string,
  extraFeatures: readonly { id: string; title: string }[] = [],
): Promise<P09DesignFixture> {
  const planning = await createP08PlanningProject(actor, label, extraFeatures)
  const featureId = planning.featureId
  const provider: StructuredGenerator = async (request) => {
    if (request.system.includes('acceptance criteria')) {
      return response({
        criteria: [
          {
            title: 'Record a planting with a valid quantity',
            criterionKind: 'scenario',
            givenText: 'The plot workspace is open.',
            whenText: 'The user records a planting with a positive quantity.',
            thenText: 'The planting is saved and listed under the plot.',
            scenarioType: 'happy-path',
            featureRef: featureId,
            requirementRefs: ['Planting management'],
          },
          ...extraFeatures.map(({ id, title }) => ({
            title: `${title} works`,
            criterionKind: 'scenario',
            givenText: 'The garden workspace is open.',
            whenText: `The user opens ${title}.`,
            thenText: `${title} shows the saved records.`,
            scenarioType: 'happy-path',
            featureRef: id,
            requirementRefs: [`${title} requirements`],
          })),
        ],
        document: { scope: [{ kind: 'paragraph', text: 'Covers planting behavior.' }] },
      })
    }
    return response(
      gardenAdaptiveSpec(planning.project, {
        title: `${planning.projectName} specification`,
        summary: 'Garden planning with plot and planting workflows.',
        sections: [
          {
            heading: 'Product overview',
            level: 2,
            featureRefs: [],
            blocks: [
              {
                kind: 'paragraph',
                text: 'Garden Plot Manager helps gardeners plan plots and record plantings.',
              },
            ],
          },
          {
            heading: 'Planting management',
            level: 2,
            featureRefs: [featureId],
            blocks: [
              {
                kind: 'list',
                ordered: false,
                items: ['Record a planting with a plot and quantity.', 'List plantings per plot.'],
              },
            ],
          },
          ...extraFeatures.map(({ id, title }) => ({
            heading: `${title} requirements`,
            level: 2,
            featureRefs: [id],
            blocks: [{ kind: 'paragraph', text: `${title} shows the saved records.` }],
          })),
        ],
      }),
    )
  }
  const overrides = {
    structuredGenerator: provider,
    limits: { timeoutMs: 20_000, backoffBaseMs: 0 },
  }
  const fakeEnqueue = async () => globalThis.crypto.randomUUID()

  const startedSpec = await startSpecGenerationForAccount(
    actor.accountId,
    { projectId: planning.projectId },
    overrides,
    fakeEnqueue,
  )
  if (!startedSpec.ok) throw new Error(startedSpec.reason)
  const specOperationId = startedSpec.operationId
  const specOutcome = await runDurableAiOperationJob(
    { operationId: specOperationId },
    { overrides },
  )
  if (specOutcome.status === 'failed') throw new Error(specOutcome.reason)
  const acceptedSpec = await acceptSpecGeneration(
    { projectId: planning.projectId, operationId: specOperationId },
    actor.request,
  )
  if (!acceptedSpec.ok) throw new Error(acceptedSpec.reason)
  const specDocument = acceptedSpec.project.prdWorkspaceState!.document
  const requirementId =
    specDocument.sectionMappings.find((mapping) => mapping.categories?.includes('functional'))
      ?.sectionId ?? ''

  const acOperationId = globalThis.crypto.randomUUID()
  const startedAc = await startAcGenerationForAccount(
    actor.accountId,
    {
      projectId: planning.projectId,
      operationId: acOperationId,
      expectedPrdRevision: specDocument.documentRevision,
      expectedMeaningfulPrdRevision: specDocument.meaningfulRevision,
      expectedPrdWriteRevision: acceptedSpec.project.prdWriteRevision!,
    },
    overrides,
    fakeEnqueue,
  )
  if (!startedAc.ok) throw new Error(startedAc.reason)
  const acOutcome = await runDurableAiOperationJob({ operationId: acOperationId }, { overrides })
  if (acOutcome.status === 'failed') throw new Error(acOutcome.reason)
  const acceptedAc = await acceptAcGeneration(
    { projectId: planning.projectId, operationId: acOperationId },
    actor.request,
  )
  if (!acceptedAc.ok) throw new Error(acceptedAc.reason)
  const criterionId = acceptedAc.project.acWorkspaceState!.criteria[0]!.id
  return {
    projectId: planning.projectId,
    projectName: planning.projectName,
    project: acceptedAc.project,
    featureId,
    criterionId,
    requirementId,
  }
}
