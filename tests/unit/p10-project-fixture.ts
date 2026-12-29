import type { StructuredGenerator } from '@/server/ai/execution'
import {
  DESIGN_GENERATION_SYSTEM_PROMPT,
  DESIGN_SCREEN_SYSTEM_PROMPT,
} from '@/server/ai/design-generation'
import { runDurableAiOperationJob } from '@/server/ai/worker-handler'
import { startDesignGenerationForAccount } from '@/server/ai/design-operations'
import { acceptDesignGeneration } from '@/server/projects/workspace-operations'
import type { ProjectRecord } from '@/schemas/project'
import { createP09DesignProject } from './p09-project-fixture'
import type { ProjectIntegrationActor } from './project-integration-helpers'

/** Tasks of the fixture feature in the per-feature shape the provider returns. */
export function p10FeatureTasks(fixture: P10BuildFixture) {
  const task = (
    key: string,
    title: string,
    overrides: Partial<Record<'criterionIds' | 'designScreenIds' | 'dependsOn', string[]>> = {},
  ) => ({
    key,
    parentId: 'sub_validate',
    title,
    objective: `${title} for the garden workspace.`,
    implementationScope: [`Implement: ${title}.`],
    verificationRequirements: [`Verify: ${title}.`],
    requirementIds: [] as string[],
    criterionIds: [] as string[],
    designScreenIds: [] as string[],
    dependsOn: [] as string[],
    ...overrides,
  })
  return {
    tasks: [
      task('setup', 'Initialize the garden application'),
      task('plot-form', 'Implement the plot form', {
        criterionIds: [fixture.criterionId],
        designScreenIds: [fixture.screenId],
        dependsOn: ['setup'],
      }),
      task('verify', 'Verify the garden workflow', {
        criterionIds: [fixture.criterionId],
        dependsOn: ['plot-form'],
      }),
    ],
  }
}

export interface P10BuildFixture {
  projectId: string
  projectName: string
  project: ProjectRecord
  featureId: string
  criterionId: string
  requirementId: string
  screenId: string
  designVersionId: string
}

function response(output: unknown) {
  return {
    output,
    usage: { inputTokens: 50, outputTokens: 30, totalTokens: 80 },
    text: JSON.stringify(output),
    finishReason: 'stop',
  }
}

function designHtml(title: string, body: string): string {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title><style>:root{--ink:#0f172a;--accent:#0f766e}body{font-family:Inter,system-ui,sans-serif;background:#f8fafc;color:var(--ink);margin:0}.shell{max-width:960px;margin:0 auto;padding:24px}</style></head><body><div class="shell"><header><h1>${title}</h1></header><main>${body}</main></div></body></html>`
}

/**
 * Drives one test-owned project to a canonical P10-ready workspace: committed
 * Spec, AC and Design generated through deterministic provider doubles.
 */
export async function createP10BuildProject(
  actor: ProjectIntegrationActor,
  label: string,
  extraFeatures: readonly { id: string; title: string }[] = [],
): Promise<P10BuildFixture> {
  const base = await createP09DesignProject(actor, label, extraFeatures)
  const provider: StructuredGenerator = async (request) => {
    if (request.system === DESIGN_GENERATION_SYSTEM_PROMPT) {
      return response({
        screens: [
          {
            key: 'garden-dashboard',
            name: 'Garden dashboard',
            purpose: 'See plots, plantings and harvests at a glance.',
            screenType: 'application',
            featureIds: [base.featureId],
            acceptanceCriterionIds: [base.criterionId],
            device: 'desktop',
            interactions: ['Open a plot', 'Record a planting'],
          },
        ],
        sharedVisualDirection: 'Calm garden palette with a teal accent.',
      })
    }
    if (request.system === DESIGN_SCREEN_SYSTEM_PROMPT) {
      return response({
        html: designHtml(
          'Garden dashboard',
          '<section aria-label="Plots"><h2>Your plots</h2><p>Two plots are ready for planting.</p><button type="button">Record planting</button></section>',
        ),
      })
    }
    throw new Error(`Unexpected provider prompt in P10 fixture: ${request.system.slice(0, 80)}`)
  }
  const overrides = {
    structuredGenerator: provider,
    limits: { timeoutMs: 20_000, backoffBaseMs: 0 },
  }
  const fakeEnqueue = async () => globalThis.crypto.randomUUID()
  const project = base.project
  const operationId = globalThis.crypto.randomUUID()
  const started = await startDesignGenerationForAccount(
    actor.accountId,
    {
      projectId: base.projectId,
      operationId,
      expectedProjectRevision: project.revision ?? 0,
      expectedSpecDocumentRevision: project.prdWorkspaceState!.document.documentRevision,
      expectedSpecMeaningfulRevision: project.prdWorkspaceState!.document.meaningfulRevision,
      expectedSpecWriteRevision: project.prdWriteRevision!,
      expectedAcRevision: project.acWorkspaceState!.revision,
      expectedAcWriteRevision: project.acWriteRevision!,
    },
    overrides,
    fakeEnqueue,
  )
  if (!started.ok) throw new Error(started.reason)
  const outcome = await runDurableAiOperationJob({ operationId }, { overrides })
  if (outcome.status === 'failed') throw new Error(outcome.reason)
  const accepted = await acceptDesignGeneration(
    { projectId: base.projectId, operationId },
    actor.request,
  )
  if (!accepted.ok) throw new Error(accepted.reason)
  const design = accepted.project.designGenerationResult!
  return {
    ...base,
    project: accepted.project,
    screenId: design.screens[0]!.id,
    designVersionId: design.versionId,
  }
}
