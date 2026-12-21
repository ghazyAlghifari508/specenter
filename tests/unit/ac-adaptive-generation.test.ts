import { describe, expect, it } from 'vitest'
import {
  createAcWorkspaceFromGeneration,
  serializeAcBlocks,
  serializeAcToMarkdown,
} from '@/features/ac/domain/criteria'
import { validateTaskGenerationResult } from '@/features/ac/domain/task-seed'
import type { InitialPrdHandoff } from '@/features/feature-canvas/domain/hierarchy-schema'
import { buildAdaptivePrd } from '@/features/prd/domain/generation/build-prd'
import { initializePrdWorkspaceFromProject } from '@/features/prd/domain/document-seed'
import type { AcceptanceCriteriaGenerationResult } from '@/schemas/prd'
import type { ProjectRecord } from '@/schemas/project'
import { createMockAcceptanceCriteriaGenerationService } from '@/services/mock/acceptance-criteria-generation'
import { createMockTaskGenerationService } from '@/services/mock/task-generation'
import {
  fintrackFixture,
  padelBookingFixture,
  spaceGameFixture,
  staticPortfolioFixture,
  type PrdFixture,
} from './prd-generation.fixtures'
import { unwrapAcResult } from './workspace-generation-test-helpers'

const NOW = '2026-12-08T00:00:00.000Z'

function build(fixture: PrdFixture) {
  return buildAdaptivePrd({
    project: fixture.project,
    canvasState: fixture.canvas,
    operationId: 'prd_op_rich',
    generatedAt: NOW,
  })
}

function projectWithPrd(fixture: PrdFixture, handoff: InitialPrdHandoff): ProjectRecord {
  const seeded = initializePrdWorkspaceFromProject({
    ...fixture.project,
    initialPrdHandoff: handoff,
  })
  if (!seeded.ok) throw new Error(`Expected the PRD workspace to seed: ${seeded.error}`)
  return {
    ...fixture.project,
    featureCanvasState: fixture.canvas,
    initialPrdHandoff: handoff,
    prdWorkspaceState: seeded.state,
  }
}

async function generate(fixture: PrdFixture) {
  const project = projectWithPrd(fixture, build(fixture).handoff)
  const outcome = await createMockAcceptanceCriteriaGenerationService().generateAcceptanceCriteria({
    operationId: `ac_${fixture.project.id}`,
    project,
    document: project.prdWorkspaceState!.document,
    delayMs: 0,
  })
  return { project, result: unwrapAcResult(outcome) }
}

function flattenText(result: AcceptanceCriteriaGenerationResult): string {
  return result.criteria
    .map((criterion) =>
      [criterion.title, criterion.statement ?? '', criterion.thenText, criterion.whenText].join(
        ' ',
      ),
    )
    .join('\n')
    .toLocaleLowerCase()
}

describe('adaptive rich-content acceptance criteria generation', () => {
  it('produces distinct financial criteria, field tables, calculations and decisions', async () => {
    const { result } = await generate(fintrackFixture())

    expect(result.criteria.length).toBeGreaterThan(4)
    expect(new Set(result.criteria.map((criterion) => criterion.featureId)).size).toBeGreaterThan(4)

    // Rule-based and scenario-based criteria coexist.
    expect(result.criteria.some((criterion) => criterion.criterionKind === 'rule')).toBe(true)
    expect(result.criteria.some((criterion) => criterion.criterionKind === 'scenario')).toBe(true)

    const ruleCriterion = result.criteria.find(
      (criterion) => criterion.criterionKind === 'rule' && criterion.statement,
    )
    expect(ruleCriterion?.statement).toMatch(/must include an amount greater than zero/i)

    const fieldTable = result.criteria
      .flatMap((criterion) => criterion.details ?? [])
      .find((block) => block.kind === 'table' && /input fields/i.test(block.caption ?? ''))
    expect(fieldTable).toBeDefined()
    if (fieldTable?.kind === 'table') {
      expect(fieldTable.headers).toEqual(['Input', 'Requirement'])
      expect(fieldTable.rows).toContainEqual(['Amount', 'Greater than zero'])
      expect(fieldTable.rows).toContainEqual(['Category', 'Required'])
    }

    expect(result.document?.calculationReference?.kind).toBe('table')
    expect(result.document?.glossary?.kind).toBe('table')
    expect(result.document?.confirmedDecisions?.kind).toBe('table')

    // Financial example renders as structured tables, not a plain code block:
    // calculation rules, a worked example and conditional behaviour.
    const detailTables = result.criteria
      .flatMap((criterion) => criterion.details ?? [])
      .filter((block) => block.kind === 'table')
    const formulaTable = detailTables.find(
      (block) => block.kind === 'table' && block.headers.join('|') === 'Metric|Formula',
    )
    expect(formulaTable?.kind).toBe('table')
    if (formulaTable?.kind === 'table') {
      expect(formulaTable.rows.some((row) => row[0] === 'Remaining budget')).toBe(true)
    }
    const workedExample = detailTables.find(
      (block) => block.kind === 'table' && block.headers.join('|') === 'Item|Value',
    )
    expect(workedExample?.kind).toBe('table')
    if (workedExample?.kind === 'table') {
      expect(workedExample.rows).toContainEqual(['Remaining budget', '350,000'])
      expect(workedExample.rows).toContainEqual(['Monthly budget', '1,000,000'])
    }
    const conditionalTable = detailTables.find(
      (block) => block.kind === 'table' && block.headers.join('|') === 'Condition|Expected result',
    )
    expect(conditionalTable?.kind).toBe('table')
    if (conditionalTable?.kind === 'table') {
      expect(conditionalTable.rows.some((row) => /exceeds/i.test(row[0] ?? ''))).toBe(true)
    }
    expect(
      result.criteria
        .flatMap((criterion) => criterion.details ?? [])
        .some((block) => block.kind === 'code' && /remaining budget/i.test(block.code)),
    ).toBe(false)

    // Generator commentary about missing confirmed detail never becomes
    // acceptance criteria or document content.
    expect(flattenText(result)).not.toMatch(
      /not described in the confirmed|not itemi[sz]ed|does not describe its behaviou?r yet|no confirmed .* decision describes/i,
    )

    // Feature-specific wording instead of one repeated description.
    const titles = result.criteria.map((criterion) => criterion.title)
    expect(new Set(titles).size).toBeGreaterThan(3)
  })

  it('keeps a static portfolio page-specific without inventing storage, auth or databases', async () => {
    const { result } = await generate(staticPortfolioFixture())

    expect(result.criteria.length).toBeGreaterThan(0)
    expect(result.document?.calculationReference ?? null).toBeNull()
    expect(result.document?.glossary ?? null).toBeNull()
    expect(result.document?.confirmedDecisions ?? null).toBeNull()
    // No confirmed capability produces a verifiable non-functional
    // requirement, so the section content is empty and gets omitted.
    expect(result.document?.nonFunctional).toEqual([])

    const text = flattenText(result)
    expect(text).not.toMatch(/postgres|database schema|sql|migration/)
    expect(text).not.toMatch(/sign[- ]?in|authentication|credential/)
    // Scope is synthesized from confirmed groups, not the raw project prompt.
    const scope = (result.document?.scope ?? [])
      .map((block) => (block.kind === 'paragraph' ? block.text : ''))
      .join(' ')
    expect(scope).toContain('Ada Portfolio')
    expect(scope).toContain('Project showcase')
  })

  it('keeps a frontend game contextual with local persistence', async () => {
    const { result } = await generate(spaceGameFixture())

    const text = flattenText(result)
    expect(text).toContain('spacecraft')
    expect(text).toMatch(/progress|restore/)
    expect(text).not.toMatch(/multiplayer|server|cloud database|oauth/)

    expect(result.document?.calculationReference ?? null).toBeNull()
    expect(result.document?.glossary ?? null).toBeNull()
    expect(result.document?.definitionOfDone.length).toBeGreaterThan(0)
    // Browser-local persistence is a real capability, so its verifiable
    // non-functional requirement stays — without generic platform filler.
    const nonFunctionalText = (result.document?.nonFunctional ?? [])
      .map((block) => (block.kind === 'list' ? block.items.map((item) => item.text).join(' ') : ''))
      .join(' ')
    expect(nonFunctionalText).toMatch(/survive a page refresh/i)
    expect(nonFunctionalText).not.toMatch(
      /no account boundary|client application|responsive viewport/i,
    )
  })

  it('represents confirmed state transitions for a fullstack booking rule', async () => {
    const { result } = await generate(padelBookingFixture())

    const transitions = result.criteria
      .flatMap((criterion) => criterion.details ?? [])
      .find((block) => block.kind === 'table' && /state transitions/i.test(block.caption ?? ''))
    expect(transitions?.kind).toBe('table')
    if (transitions?.kind === 'table') {
      expect(transitions.headers).toEqual(['Current state', 'Action', 'Next state'])
      expect(transitions.rows).toContainEqual(['Pending', 'Confirm', 'Confirmed'])
    }

    const text = flattenText(result)
    expect(text).toMatch(/overlapping active bookings/)
    expect(text).not.toMatch(/superadmin|admin role/)
  })

  it('keeps a sparse adaptive PRD successful through contextual fallbacks', async () => {
    const fixture = staticPortfolioFixture()
    const built = build(fixture)
    const project = projectWithPrd(fixture, built.handoff)
    // Strip every feature-linked mapping so strict PRD extraction cannot run.
    const document = {
      ...project.prdWorkspaceState!.document,
      sectionMappings: [],
    }

    const result = unwrapAcResult(
      await createMockAcceptanceCriteriaGenerationService().generateAcceptanceCriteria({
        operationId: 'ac_sparse',
        project,
        document,
        delayMs: 0,
      }),
    )

    expect(result.criteria.length).toBeGreaterThan(0)
    const featureIds = new Set(
      fixture.canvas.nodes.filter((node) => node.kind === 'feature').map((node) => node.id),
    )
    for (const criterion of result.criteria) {
      expect(featureIds.has(criterion.featureId!)).toBe(true)
    }
  })

  it('keeps legacy AC artifacts readable without rich document fields', async () => {
    const legacy: AcceptanceCriteriaGenerationResult = {
      operationId: 'ac_legacy',
      projectId: 'proj_legacy',
      projectName: 'Legacy',
      sourcePrdRevision: 'rev_1',
      sourceMeaningfulPrdRevision: 'rev_1',
      sourceFeatureRevision: 'feat_1',
      criteria: [
        {
          id: 'AC-01',
          featureId: null,
          moduleTitle: 'General',
          sourceRequirementIds: [],
          title: 'Record a valid expense',
          givenText: 'The user is signed in.',
          whenText: 'A valid expense is submitted.',
          thenText: 'The transaction is saved.',
          additionalConditions: [],
          scenarioType: 'happy-path',
          order: 0,
        },
      ],
      generatedAt: NOW,
    }

    const workspace = createAcWorkspaceFromGeneration('proj_legacy', legacy, NOW)
    expect(workspace.document ?? null).toBeNull()
    expect(workspace.criteria[0]?.criterionKind ?? 'scenario').toBe('scenario')

    const markdown = serializeAcToMarkdown('Legacy', workspace.criteria)
    expect(markdown).toContain('Given: The user is signed in.')
    expect(markdown).toContain('Then: The transaction is saved.')
  })

  it('exports rich tables and code blocks instead of discarding them', async () => {
    const { project, result } = await generate(fintrackFixture())
    const workspace = createAcWorkspaceFromGeneration(
      project.id,
      result,
      NOW,
      project.featureCanvasState?.nodes ?? [],
    )

    const markdown = serializeAcToMarkdown(
      project.name,
      workspace.criteria,
      project.prdWorkspaceState?.document ?? null,
      project.featureCanvasState?.nodes ?? [],
      workspace.document ?? null,
    )

    expect(markdown).toContain('## Scope')
    expect(markdown).toContain('## Calculation Reference')
    expect(markdown).toContain('## Confirmed Decisions')
    expect(markdown).toContain('| Input | Requirement |')
    expect(markdown).toContain('| Amount | Greater than zero |')
    expect(markdown).toContain('| Remaining budget | Budget limit')

    // Code fences and Mermaid source survive export instead of being flattened.
    expect(
      serializeAcBlocks([
        { kind: 'code', language: 'json', code: '{"amount": 10}' },
        { kind: 'mermaid', source: 'stateDiagram-v2\n  [*] --> Pending' },
      ]).join('\n'),
    ).toContain('```mermaid')
  })

  it('runs PRD -> rich AC -> Tasks without breaking downstream generation', async () => {
    const fixture = fintrackFixture()
    const { project, result } = await generate(fixture)
    expect(result.document).not.toBeNull()
    expect(result.criteria.some((criterion) => (criterion.details ?? []).length > 0)).toBe(true)

    const workspace = createAcWorkspaceFromGeneration(project.id, result, NOW, fixture.canvas.nodes)
    expect(workspace.document).not.toBeNull()

    const tasks = await createMockTaskGenerationService().generateTasks({
      project,
      workspace,
      operationId: 'task_op_rich',
      projectId: project.id,
      sourcePrdRevision: workspace.source!.sourcePrdRevision,
      sourceAcRevision: workspace.revision,
      sourceFeatureRevision: fixture.canvas.hierarchyRevision,
      sourceStackRevision: fixture.canvas.stackRevision,
      delayMs: 0,
    })

    expect(validateTaskGenerationResult(tasks, project.id)).toEqual([])
    const featureTask = tasks.tasks.find((task) =>
      task.featureIds.includes('feat_record_transactions'),
    )
    expect(featureTask).toBeDefined()
    expect(featureTask?.sourceCriterionIds.length).toBeGreaterThan(0)
  })
})
