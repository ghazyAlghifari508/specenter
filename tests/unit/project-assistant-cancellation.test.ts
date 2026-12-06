import { describe, expect, it } from 'vitest'
import { initializePrdWorkspaceFromProject } from '@/features/prd/domain/document-seed'
import { createSourceProjectFixtures } from '@/services/mock/project-fixtures'
import { mockPrdAssistantService } from '@/services/mock/prd-assistant'

describe('project assistant cancellation', () => {
  it('preserves cancellation through the existing PRD assistant service', async () => {
    const project = createSourceProjectFixtures('owner-1')[0]!
    const initialized = initializePrdWorkspaceFromProject(project)
    expect(initialized.ok).toBe(true)
    if (!initialized.ok) return

    const controller = new AbortController()
    const operation = mockPrdAssistantService.sendInstruction({
      project,
      document: initialized.state.document,
      instruction: 'Add recurring transaction rules.',
      signal: controller.signal,
      delayMs: 100,
    })
    controller.abort()

    await expect(operation).rejects.toMatchObject({ code: 'cancelled' })
  })
})
