import { describe, expect, it } from 'vitest'
import type { ProjectFeatureCanvasState } from '@/features/feature-canvas/domain/hierarchy-schema'
import type { ProjectRecord } from '@/schemas/project'
import { createMockPrdGenerationService } from '@/services/mock/prd-generation'

function createCanvasState(): ProjectFeatureCanvasState {
  return {
    projectId: 'proj_data_architecture',
    hierarchyRevision: 'hierarchy_r1',
    discoveryRevision: 'discovery_r1',
    stackRevision: 'stack_r1',
    nodes: [
      {
        id: 'root',
        kind: 'project',
        parentId: null,
        title: 'LedgerLeaf',
        description: 'Personal finance tools for recording income and expenses.',
        priority: null,
        order: 0,
      },
      {
        id: 'transactions',
        kind: 'module',
        parentId: 'root',
        title: 'Transactions',
        description: 'Record and review money movements.',
        priority: null,
        order: 0,
      },
      {
        id: 'add_transaction',
        kind: 'feature',
        parentId: 'transactions',
        title: 'Add transaction',
        description: '',
        priority: 'must-have',
        order: 0,
      },
      {
        id: 'amount',
        kind: 'subfeature',
        parentId: 'add_transaction',
        title: 'Enter amount',
        description: '',
        priority: null,
        order: 0,
      },
      {
        id: 'category',
        kind: 'subfeature',
        parentId: 'add_transaction',
        title: 'Select category',
        description: '',
        priority: null,
        order: 1,
      },
      {
        id: 'categories',
        kind: 'feature',
        parentId: 'transactions',
        title: 'Categories',
        description: '',
        priority: 'should-have',
        order: 1,
      },
    ],
    positions: {},
    hasInitialLayout: true,
    collapsedIds: [],
    updatedAt: '2026-12-05T00:00:00.000Z',
  }
}

function createProject(
  categories: Array<{ id: string; name: string }>,
  selections: Array<{ categoryId: string; technologyId: string; rationale: string }>,
): ProjectRecord {
  return {
    id: 'proj_data_architecture',
    name: 'LedgerLeaf',
    description: 'Personal finance tools for recording income and expenses.',
    techStackDraft: {
      categories,
      selections: selections.map((selection) => ({
        ...selection,
        recommendationStatus: 'recommended',
      })),
      customTechnologies: {},
    },
  } as unknown as ProjectRecord
}

async function generate(project: ProjectRecord) {
  const result = await createMockPrdGenerationService().generateInitialPrd({
    project,
    canvasState: createCanvasState(),
    delayMs: 0,
  })
  return new Map(result.sections.map((section) => [section.id, section.content]))
}

describe('PRD architecture and data contract generation', () => {
  it('uses selected relational technology and feature-derived data candidates', async () => {
    const sections = await generate(
      createProject(
        [
          { id: 'frontend', name: 'Frontend' },
          { id: 'database', name: 'Database' },
        ],
        [
          { categoryId: 'frontend', technologyId: 'react', rationale: 'Confirmed web client.' },
          { categoryId: 'database', technologyId: 'postgresql', rationale: 'Relational records.' },
        ],
      ),
    )

    expect(sections.get('sec_architecture')).toContain(
      '| Database | PostgreSQL | Relational records. |',
    )
    expect(sections.get('sec_architecture')).toContain('Database: PostgreSQL')
    expect(sections.get('sec_database')).toContain('erDiagram')
    expect(sections.get('sec_database')).toContain('TRANSACTION')
    expect(sections.get('sec_database')).toContain('amount')
    expect(sections.get('sec_database')).toContain('may reference Categories')
    expect(sections.get('sec_database')).toContain('need confirmation')
  })

  it('uses collections and a data flow diagram for a document database', async () => {
    const sections = await generate(
      createProject(
        [{ id: 'database', name: 'Database' }],
        [
          {
            categoryId: 'database',
            technologyId: 'mongodb',
            rationale: 'Confirmed document storage.',
          },
        ],
      ),
    )

    expect(sections.get('sec_database')).toContain('Candidate collection')
    expect(sections.get('sec_database')).toContain('MongoDB')
    expect(sections.get('sec_database')).toContain('flowchart LR')
    expect(sections.get('sec_database')).not.toContain('CREATE TABLE')
  })

  it('does not add a database layer to a confirmed frontend-only stack', async () => {
    const sections = await generate(
      createProject(
        [
          { id: 'frontend', name: 'Frontend' },
          { id: 'framework', name: 'Framework' },
        ],
        [
          { categoryId: 'frontend', technologyId: 'react', rationale: 'Confirmed client.' },
          {
            categoryId: 'framework',
            technologyId: 'nextjs',
            rationale: 'Confirmed application framework.',
          },
        ],
      ),
    )

    expect(sections.get('sec_architecture')).toContain('Frontend: React')
    expect(sections.get('sec_architecture')).toContain('Framework: Next.js')
    expect(sections.get('sec_architecture')).not.toContain('Database:')
    expect(sections.get('sec_database')).toContain('No separate database category is confirmed')
    expect(sections.get('sec_database')).toContain('Browser storage')
  })
})
