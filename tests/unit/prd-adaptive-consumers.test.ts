import { describe, expect, it } from 'vitest'
import { unwrapAcResult } from './workspace-generation-test-helpers'
import { createAcWorkspaceFromGeneration } from '@/features/ac/domain/criteria'
import { validateTaskGenerationResult } from '@/features/ac/domain/task-seed'
import type {
  InitialPrdHandoff,
  PrdFeatureTraceability,
} from '@/features/feature-canvas/domain/hierarchy-schema'
import { buildAdaptivePrd } from '@/features/prd/domain/generation/build-prd'
import { extractTocHeadings } from '@/features/prd/domain/document-identity'
import { initializePrdWorkspaceFromProject } from '@/features/prd/domain/document-seed'
import type { AcceptanceCriteriaGenerationResult } from '@/schemas/prd'
import { createMockAcceptanceCriteriaGenerationService } from '@/services/mock/acceptance-criteria-generation'
import { createMockTaskGenerationService } from '@/services/mock/task-generation'
import type { ProjectRecord } from '@/schemas/project'
import {
  fintrackFixture,
  spaceGameFixture,
  staticPortfolioFixture,
  type PrdFixture,
} from './prd-generation.fixtures'

function generate(fixture: PrdFixture) {
  return buildAdaptivePrd({
    project: fixture.project,
    canvasState: fixture.canvas,
    operationId: 'prd_op_fixture',
    generatedAt: '2026-12-07T00:00:00.000Z',
  })
}

function projectWithPrd(fixture: PrdFixture, handoff: InitialPrdHandoff): ProjectRecord {
  const seeded = initializePrdWorkspaceFromProject({
    ...fixture.project,
    initialPrdHandoff: handoff,
  })
  if (!seeded.ok) {
    throw new Error(`Expected the PRD workspace to seed: ${seeded.error}`)
  }
  return {
    ...fixture.project,
    featureCanvasState: fixture.canvas,
    initialPrdHandoff: handoff,
    prdWorkspaceState: seeded.state,
  }
}

describe('adaptive PRD downstream compatibility', () => {
  const legacyHeadings = [
    '1. Overview',
    '2. Goals & Success Metrics',
    '3. Requirements',
    '4. Core Features',
    '5. User Flow',
    '6. Architecture & Tech Stack',
    '7. Database Schema',
    '8. Design & Technical Constraints',
  ]

  function legacyHandoff(featureTraceability: PrdFeatureTraceability[]): InitialPrdHandoff {
    return {
      operationId: 'prd_op_legacy',
      projectId: 'proj_fintrack_fixture',
      projectName: 'Fintrack',
      hierarchyRevision: 'legacy_hierarchy',
      discoveryRevision: 'legacy_discovery',
      stackRevision: 'legacy_stack',
      status: 'ready',
      summary: 'Stored eight-section PRD.',
      sections: legacyHeadings.map((heading, index) => ({
        id: `sec_legacy_${index + 1}`,
        heading,
        content: `Stored content for ${heading}.`,
        featureIds: index === 3 ? ['feat_record_transactions'] : [],
      })),
      featureTraceability,
      generatedAt: '2026-11-01T00:00:00.000Z',
    }
  }

  it('keeps stored eight-section PRDs readable and never regenerates them', () => {
    const fixture = fintrackFixture()
    const legacy = legacyHandoff(generate(fixture).handoff.featureTraceability)
    const project = {
      ...fixture.project,
      featureCanvasState: fixture.canvas,
      initialPrdHandoff: legacy,
    }

    const seeded = initializePrdWorkspaceFromProject(project)
    expect(seeded.ok).toBe(true)
    if (!seeded.ok) {
      return
    }
    expect(seeded.seededNow).toBe(true)
    const headings = extractTocHeadings(seeded.state.document.content)
      .filter((heading) => heading.level === 2)
      .map((heading) => heading.text)
    expect(headings).toEqual(legacyHeadings)
    expect(seeded.state.document.content.content?.length).toBeGreaterThan(0)

    const reopened = initializePrdWorkspaceFromProject({
      ...project,
      prdWorkspaceState: seeded.state,
    })
    expect(reopened.ok).toBe(true)
    if (!reopened.ok) {
      return
    }
    expect(reopened.seededNow).toBe(false)
    expect(reopened.state.document.documentRevision).toBe(seeded.state.document.documentRevision)
    expect(reopened.state.versions.map((version) => version.id)).toEqual(
      seeded.state.versions.map((version) => version.id),
    )
    // New generation is separate from the stored document and does not mutate it.
    generate(fixture)
    expect(project.initialPrdHandoff?.sections).toHaveLength(8)
  })

  it('derives acceptance criteria from the adaptive structure without section-number assumptions', async () => {
    const fixture = fintrackFixture()
    const built = generate(fixture)
    const project = projectWithPrd(fixture, built.handoff)

    const result = unwrapAcResult(
      await createMockAcceptanceCriteriaGenerationService().generateAcceptanceCriteria({
        operationId: 'ac_op_fixture',
        project,
        document: project.prdWorkspaceState!.document,
        delayMs: 0,
      }),
    )

    expect(result.criteria.length).toBeGreaterThan(0)
    // Criteria cite the document's own heading identities, so they keep working
    // when the section order or count changes.
    const headingIds = new Set(
      extractTocHeadings(project.prdWorkspaceState!.document.content).map(
        (heading) => heading.sectionId,
      ),
    )
    for (const criterion of result.criteria) {
      expect(criterion.featureId).not.toBe('feat_recurring_transactions')
      expect(criterion.sourceRequirementIds.length).toBeGreaterThan(0)
      for (const requirementId of criterion.sourceRequirementIds) {
        expect(headingIds.has(requirementId)).toBe(true)
      }
    }
  })

  it('does not invent data or access tasks for a static portfolio', async () => {
    const fixture = staticPortfolioFixture()
    const built = generate(fixture)
    const project = projectWithPrd(fixture, built.handoff)
    const document = project.prdWorkspaceState!.document

    const criteriaResult: AcceptanceCriteriaGenerationResult = {
      operationId: 'ac_op_portfolio',
      projectId: project.id,
      projectName: project.name,
      sourcePrdRevision: document.documentRevision,
      sourceMeaningfulPrdRevision: document.meaningfulRevision,
      sourceFeatureRevision: document.sourceFeatureRevision,
      criteria: [
        {
          id: 'AC-01',
          featureId: 'feat_intro',
          moduleTitle: 'Introduction',
          sourceRequirementIds: ['sec_core_features'],
          title: 'Read the introduction',
          givenText: 'A visitor opens the portfolio',
          whenText: 'The introduction renders',
          thenText: 'The professional summary and contact details are visible',
          additionalConditions: [],
          scenarioType: 'happy-path',
          order: 0,
        },
      ],
      generatedAt: '2026-12-07T00:00:00.000Z',
    }
    const workspace = createAcWorkspaceFromGeneration(
      project.id,
      criteriaResult,
      '2026-12-07T00:00:00.000Z',
      fixture.canvas.nodes,
    )

    const tasks = await createMockTaskGenerationService().generateTasks({
      project,
      workspace,
      operationId: 'task_op_portfolio',
      projectId: project.id,
      sourcePrdRevision: document.documentRevision,
      sourceAcRevision: workspace.revision,
      sourceFeatureRevision: fixture.canvas.hierarchyRevision,
      sourceStackRevision: fixture.canvas.stackRevision,
      delayMs: 0,
    })

    const taskText = tasks.tasks
      .map((task) => `${task.title} ${task.description}`)
      .join('\n')
      .toLocaleLowerCase()
    expect(tasks.tasks.map((task) => task.title)).not.toContain('Create project data models')
    expect(tasks.tasks.map((task) => task.title)).not.toContain('Configure access and isolation')
    expect(taskText).not.toMatch(/postgres|sql|migration|database schema|backend|authentication/)
    expect(tasks.tasks.map((task) => task.title)).not.toContain('Implement Showcase projects')
    const showcaseTasks = tasks.tasks.filter((task) => task.featureIds.includes('feat_showcase'))
    expect(showcaseTasks.length).toBeGreaterThan(0)
    expect(showcaseTasks.some((task) => (task.subfeatureIds ?? []).length > 0)).toBe(true)
  })

  it('keeps data and access tasks for a project that confirms them', async () => {
    const fixture = fintrackFixture()
    const built = generate(fixture)
    const project = projectWithPrd(fixture, built.handoff)
    const document = project.prdWorkspaceState!.document

    const criteriaResult: AcceptanceCriteriaGenerationResult = {
      operationId: 'ac_op_fintrack',
      projectId: project.id,
      projectName: project.name,
      sourcePrdRevision: document.documentRevision,
      sourceMeaningfulPrdRevision: document.meaningfulRevision,
      sourceFeatureRevision: document.sourceFeatureRevision,
      criteria: [
        {
          id: 'AC-01',
          featureId: 'feat_record_transactions',
          moduleTitle: 'Transactions',
          sourceRequirementIds: ['sec_core_features'],
          title: 'Record a transaction',
          givenText: 'A signed-in user opens the transaction form',
          whenText: 'A valid amount, category, and date are submitted',
          thenText: 'The transaction is stored and appears in history',
          additionalConditions: [],
          scenarioType: 'happy-path',
          order: 0,
        },
      ],
      generatedAt: '2026-12-07T00:00:00.000Z',
    }
    const workspace = createAcWorkspaceFromGeneration(
      project.id,
      criteriaResult,
      '2026-12-07T00:00:00.000Z',
      fixture.canvas.nodes,
    )

    const tasks = await createMockTaskGenerationService().generateTasks({
      project,
      workspace,
      operationId: 'task_op_fintrack',
      projectId: project.id,
      sourcePrdRevision: document.documentRevision,
      sourceAcRevision: workspace.revision,
      sourceFeatureRevision: fixture.canvas.hierarchyRevision,
      sourceStackRevision: fixture.canvas.stackRevision,
      delayMs: 0,
    })

    const titles = tasks.tasks.map((task) => task.title)
    expect(titles).toContain('Create project data models')
    expect(titles).toContain('Configure access and isolation')
    expect(titles).not.toContain('Implement Record transactions')
    const recordTasks = tasks.tasks.filter((task) =>
      task.featureIds.includes('feat_record_transactions'),
    )
    expect(recordTasks.map((task) => task.title)).toEqual(
      expect.arrayContaining([
        'Build the transaction amount input',
        'Implement transaction category selection',
        'Implement transaction date selection',
      ]),
    )
    expect(recordTasks.some((task) => (task.subfeatureIds ?? []).length > 0)).toBe(true)
  })

  it('runs the full PRD -> AC -> Tasks pipeline for every confirmed capability set', async () => {
    for (const fixture of [fintrackFixture(), staticPortfolioFixture(), spaceGameFixture()]) {
      const built = generate(fixture)
      expect(built.validation.blockingIssues).toEqual([])
      const project = projectWithPrd(fixture, built.handoff)
      const document = project.prdWorkspaceState!.document

      // AC generation runs against the real PRD document (no prebuilt fixture).
      const criteriaResult = unwrapAcResult(
        await createMockAcceptanceCriteriaGenerationService().generateAcceptanceCriteria({
          operationId: `ac_op_${fixture.project.id}`,
          project,
          document,
          delayMs: 0,
        }),
      )

      expect(criteriaResult.projectId).toBe(project.id)
      expect(criteriaResult.criteria.length).toBeGreaterThan(0)

      const headingIds = new Set(
        extractTocHeadings(document.content).map((heading) => heading.sectionId),
      )
      const featureIds = new Set(
        fixture.canvas.nodes.filter((node) => node.kind === 'feature').map((node) => node.id),
      )
      const criteriaFeatureIds = new Set(criteriaResult.criteria.map((c) => c.featureId))
      const excludedFeatureIds = new Set(
        built.context.excludedFeatures.map((feature) => feature.id),
      )

      for (const criterion of criteriaResult.criteria) {
        expect(criterion.featureId).not.toBeNull()
        expect(featureIds.has(criterion.featureId!)).toBe(true)
        expect(excludedFeatureIds.has(criterion.featureId!)).toBe(false)
        expect(criterion.title.length).toBeGreaterThan(0)
        expect(criterion.givenText.length).toBeGreaterThan(0)
        expect(criterion.whenText.length).toBeGreaterThan(0)
        expect(criterion.thenText.length).toBeGreaterThan(0)
        for (const requirementId of criterion.sourceRequirementIds) {
          expect(headingIds.has(requirementId)).toBe(true)
        }
      }

      // Every confirmed feature is covered, so no partial generation is reported.
      for (const featureId of featureIds) {
        if (excludedFeatureIds.has(featureId)) continue
        expect(criteriaFeatureIds.has(featureId)).toBe(true)
      }
      expect(new Set(criteriaResult.criteria.map((c) => c.id)).size).toBe(
        criteriaResult.criteria.length,
      )

      const workspace = createAcWorkspaceFromGeneration(
        project.id,
        criteriaResult,
        '2026-12-07T00:00:00.000Z',
        fixture.canvas.nodes,
      )

      const tasks = await createMockTaskGenerationService().generateTasks({
        project,
        workspace,
        operationId: `task_op_${fixture.project.id}`,
        projectId: project.id,
        sourcePrdRevision: document.documentRevision,
        sourceAcRevision: workspace.revision,
        sourceFeatureRevision: fixture.canvas.hierarchyRevision,
        sourceStackRevision: fixture.canvas.stackRevision,
        delayMs: 0,
      })

      expect(validateTaskGenerationResult(tasks, project.id)).toEqual([])
      for (const featureId of featureIds) {
        if (excludedFeatureIds.has(featureId)) continue
        expect(tasks.tasks.some((task) => task.featureIds.includes(featureId))).toBe(true)
      }
    }
  })
})
