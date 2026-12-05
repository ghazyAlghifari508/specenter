import { describe, expect, it } from 'vitest'
import { createAcWorkspaceFromGeneration } from '@/features/ac/domain/criteria'
import type { AcceptanceCriterionSeed, AcceptanceCriteriaGenerationResult } from '@/schemas/prd'
import { AcAssistantError } from '@/services/ac-assistant'
import { createMockAcAssistantService } from '@/services/mock/ac-assistant'
import {
  clearMockProjectLibrary,
  createMockProjectService,
  seedMockProjectLibrary,
} from '@/services/mock/projects'
import { createSourceProjectFixtures } from '@/services/mock/project-fixtures'

const OWNER = 'owner_ac_services'
const NOW = '2026-11-29T10:00:00.000Z'

function criteria(): AcceptanceCriterionSeed[] {
  return [
    {
      id: 'AC-001',
      featureId: 'feat_add_transaction',
      moduleTitle: 'Transactions',
      sourceRequirementIds: ['sec_4_2'],
      title: 'Record a valid expense',
      givenText: 'The user is signed in.',
      whenText: 'A valid expense is submitted.',
      thenText: 'The transaction is saved.',
      additionalConditions: [],
      scenarioType: null,
    },
  ]
}

function generation(): AcceptanceCriteriaGenerationResult {
  return {
    operationId: 'op_ac_1',
    projectId: 'proj_fintrack',
    projectName: 'Fintrack',
    sourcePrdRevision: 'rev_prd_1',
    sourceMeaningfulPrdRevision: 'rev_meaningful_1',
    sourceFeatureRevision: 'rev_features_1',
    criteria: criteria(),
    generatedAt: NOW,
  }
}

describe('F15 AC services', () => {
  it('persists an AC workspace and refreshes the project preview and downstream status', async () => {
    clearMockProjectLibrary()
    const [fixture] = createSourceProjectFixtures(OWNER)
    const project = {
      ...fixture!,
      acceptanceCriteriaGenerationResult: generation(),
      downstreamArtifactStatus: {
        acNeedsReview: true,
        tasksNeedsReview: false,
        affectedRequirementIds: ['sec_4_2'],
        lastTasksSyncedAcRevision: undefined,
      },
    }
    seedMockProjectLibrary({ ownerId: OWNER, projects: [project] })
    const service = createMockProjectService()
    const workspace = createAcWorkspaceFromGeneration(project.id, generation(), NOW)

    const updated = await service.saveAcWorkspace({
      ownerId: OWNER,
      projectId: project.id,
      acWorkspaceState: workspace,
    })

    expect(updated.acWorkspaceState?.revision).toBe(workspace.revision)
    expect(updated.acceptancePreview?.code).toBe('AC-001')
    expect(updated.acceptancePreview?.title).toBe('Record a valid expense')
    expect(updated.downstreamArtifactStatus?.acNeedsReview).toBe(false)
    expect(updated.downstreamArtifactStatus?.tasksNeedsReview).toBe(true)
  })

  it('does not create generic criteria for uncovered features', async () => {
    const service = createMockAcAssistantService()
    const [fixture] = createSourceProjectFixtures(OWNER)
    const workspace = createAcWorkspaceFromGeneration('proj_fintrack', generation(), NOW)

    const request = {
      project: fixture!,
      workspace,
      projectId: 'proj_fintrack',
      artifactId: 'ac_proj_fintrack',
      baseAcRevision: workspace.revision,
      sourcePrdRevision: 'rev_prd_1',
      sourceFeatureRevision: 'rev_features_1',
      instruction: 'Generate criteria for missing features.',
      delayMs: 0,
    }
    const response = await service.sendInstruction(request)

    expect(response.kind).toBe('informational')
    expect(response).not.toHaveProperty('proposal')
    expect(response.assistantMessage).not.toContain('Verify ')
  })

  it('proposes structured validation scenarios tied to the current revision', async () => {
    const service = createMockAcAssistantService()
    const [fixture] = createSourceProjectFixtures(OWNER)
    const workspace = createAcWorkspaceFromGeneration('proj_fintrack', generation(), NOW)

    const request = {
      project: fixture!,
      workspace,
      projectId: 'proj_fintrack',
      artifactId: 'ac_proj_fintrack',
      baseAcRevision: workspace.revision,
      sourcePrdRevision: 'rev_prd_1',
      sourceFeatureRevision: 'rev_features_1',
      instruction: 'Add validation scenarios for recording expenses.',
      delayMs: 0,
    }
    const response = await service.sendInstruction(request)

    expect(response.kind).toBe('proposal')
    if (response.kind !== 'proposal') {
      return
    }
    expect(response.proposal.status).toBe('ready')
    expect(response.proposal.baseRevision).toBe(workspace.revision)
    expect(response.proposal.changes.length).toBeGreaterThan(0)
    expect(response.proposal.changes[0]?.kind).toBe('add')
  })

  it('rejects a cancelled assistant operation with a cancellation error', async () => {
    const service = createMockAcAssistantService()
    const [fixture] = createSourceProjectFixtures(OWNER)
    const workspace = createAcWorkspaceFromGeneration('proj_fintrack', generation(), NOW)
    const controller = new AbortController()
    controller.abort()

    await expect(
      service.sendInstruction({
        project: fixture!,
        workspace,
        projectId: 'proj_fintrack',
        artifactId: 'ac_proj_fintrack',
        baseAcRevision: workspace.revision,
        sourcePrdRevision: 'rev_prd_1',
        sourceFeatureRevision: 'rev_features_1',
        instruction: 'Add validation scenarios.',
        signal: controller.signal,
        delayMs: 10,
      }),
    ).rejects.toMatchObject({ code: 'cancelled' })
    expect(AcAssistantError).toBeDefined()
  })
})
