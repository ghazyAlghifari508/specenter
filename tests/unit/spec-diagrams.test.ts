// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import mermaid from 'mermaid'
import type { SpecTableRepresentation } from '@/schemas/prd'
import { SPEC_TABLE_COLUMNS } from '@/features/prd/domain/structured-tables'
import {
  buildEditorDocumentFromModelDocument,
  type SpecModelBlock,
} from '@/features/prd/domain/generation/model-document'
import {
  deriveSpecDiagrams,
  validateDiagramRelationships,
  validateSpecDiagramChanges,
} from '@/features/prd/domain/spec-diagrams'
import { serializePrdJsonToMarkdown } from '@/features/prd/editor/editor-extensions'

function table(representation: SpecTableRepresentation, rows: string[][]): SpecModelBlock {
  return { kind: 'table', representation, headers: [...SPEC_TABLE_COLUMNS[representation]], rows }
}

function documentWith(blocks: SpecModelBlock[]) {
  return buildEditorDocumentFromModelDocument({
    title: 'Product',
    summary: 'Confirmed behavior',
    sections: [
      {
        heading: 'Overview',
        level: 2,
        featureRefs: [],
        blocks: [{ kind: 'paragraph', text: 'Overview' }],
      },
      { heading: 'Technical detail', level: 2, featureRefs: ['feature_1'], blocks },
    ],
  }).content
}

describe('specification diagram projections', () => {
  it('does not invent a graph for static, local, document or API tables', async () => {
    const content = documentWith([
      table('architecture-components', [['Browser', 'client', 'Display content']]),
      table('local-storage', [['settings', 'object', 'Restore on startup']]),
      table('document-fields', [['Records', 'name', 'string', 'yes', 'Owner only']]),
      table('api-contracts', [
        ['Read weather', 'Weather service', 'Location', 'Conditions', 'Retry'],
      ]),
    ])
    expect(deriveSpecDiagrams(content)).toEqual([])
    expect(await serializePrdJsonToMarkdown(content)).toContain('Restore on startup')
  })

  it('derives valid Mermaid for all supported diagram types and preserves canonical tables in export', async () => {
    const content = documentWith([
      table('flow-nodes', [
        ['Open', 'Entry', 'entry'],
        ['Check?', 'Validate', 'decision'],
        ['Done', 'Success', 'terminal'],
        ['Retry', 'Correct input', 'action'],
      ]),
      table('flow-edges', [
        ['Open', 'Check?', 'Continue'],
        ['Check?', 'Done', 'Yes'],
        ['Check?', 'Retry', 'No'],
        ['Retry', 'Check?', 'Try again'],
      ]),
      table('architecture-components', [
        ['Browser', 'client', 'Display'],
        ['Server', 'server', 'Process'],
      ]),
      table('architecture-edges', [['Browser', 'Server', 'Send request']]),
      table('relational-fields', [
        ['Account', 'id', 'uuid', 'primary', 'yes', 'Stable', 'none', 'none', 'none'],
        ['Order', 'id', 'uuid', 'primary', 'yes', 'Stable', 'none', 'none', 'none'],
        [
          'Order',
          'account_id',
          'uuid',
          'foreign',
          'yes',
          'References Account.id',
          'Account',
          'id',
          'account_fk',
        ],
      ]),
      table('relational-relationships', [
        ['Account', 'Order', '1..1:0..N', 'Owns orders', 'Order', 'account_fk'],
      ]),
      table('state-nodes', [
        ['Draft', 'initial', 'Prepare'],
        ['Published', 'terminal', 'Visible'],
      ]),
      table('state-transitions', [['Draft', 'Published', 'Approve']]),
      table('sequence-participants', [
        ['Browser', 'Client'],
        ['Server', 'Service'],
      ]),
      table('sequence-messages', [
        ['Browser', 'Server', 'Send request', 'always'],
        ['Server', 'Browser', 'Return outcome', 'Valid request'],
      ]),
    ])
    const diagrams = deriveSpecDiagrams(content)
    expect(diagrams.map((diagram) => diagram.kind)).toEqual([
      'user-flow',
      'architecture',
      'erd',
      'state',
      'sequence',
    ])
    mermaid.initialize({ startOnLoad: false, securityLevel: 'strict' })
    for (const diagram of diagrams) {
      expect(diagram.error).toBeNull()
      expect(diagram.source).toBeTruthy()
      await expect(mermaid.parse(diagram.source ?? '')).resolves.toBeTruthy()
    }
    const markdown = await serializePrdJsonToMarkdown(content)
    expect(markdown.match(/```mermaid/g)).toHaveLength(5)
    expect(markdown).toContain('References Account.id')
    expect(content.content?.some((block) => block.type === 'codeBlock')).toBe(false)
  })

  it('rejects unreachable steps and unknown endpoints but supports meaningful loops', () => {
    const nodes = [
      ['Start', 'Entry', 'entry'],
      ['Run', 'Work', 'decision'],
      ['End', 'Finish', 'terminal'],
    ]
    expect(
      validateDiagramRelationships('user-flow', nodes, [
        ['Start', 'Run', 'Begin'],
        ['Run', 'Run', 'Retry'],
        ['Run', 'End', 'Complete'],
      ]),
    ).toEqual([])
    expect(
      validateDiagramRelationships('user-flow', nodes, [
        ['Start', 'Run', 'Begin'],
        ['Run', 'Missing', 'Complete'],
      ]),
    ).toContain('A relationship references an unknown endpoint.')
    const content = documentWith([
      table('flow-nodes', nodes),
      table('flow-edges', [['Start', 'Run', 'Begin']]),
    ])
    const [diagram] = deriveSpecDiagrams(content)
    // Separate entries are valid when each starts a real journey; an orphan is not.
    expect(diagram?.source).toBeNull()
  })
  it('recomputes a diagram from edited data and retains the historical projection', async () => {
    const original = documentWith([
      table('flow-nodes', [
        ['Open', 'Entry', 'entry'],
        ['Save', 'Commit', 'terminal'],
      ]),
      table('flow-edges', [['Open', 'Save', 'Valid']]),
    ])
    const edited = structuredClone(original)
    const edges = edited.content?.find((block) => block.attrs?.specRepresentation === 'flow-edges')
    const target = edges?.content?.[1]?.content?.[1]?.content?.[0]?.content?.[0]
    if (!target) throw new Error('Expected canonical edge target')
    target.text = 'Missing'
    expect(deriveSpecDiagrams(edited)[0]?.error).toContain('invalid or incomplete')
    expect(deriveSpecDiagrams(edited)[0]?.source).toBeNull()
    expect(deriveSpecDiagrams(original)[0]?.source).toContain('Valid')
    expect(await serializePrdJsonToMarkdown(edited)).not.toContain('```mermaid')
  })
  it('preserves explicit nullability and maximum cardinality without inventing minimum participation', async () => {
    const fields = [
      ['Account', 'id', 'uuid', 'primary', 'yes', 'Stable', 'none', 'none', 'none'],
      ['Order', 'id', 'uuid', 'primary', 'yes', 'Stable', 'none', 'none', 'none'],
      [
        'Order',
        'account_id',
        'uuid',
        'foreign',
        'no',
        'Unassigned orders allowed',
        'Account',
        'id',
        'account_fk',
      ],
    ]
    const relationship = [
      'Account',
      'Order',
      '0..1:0..N',
      'An account may have no orders',
      'Order',
      'account_fk',
    ]
    const content = documentWith([
      table('relational-fields', fields),
      table('relational-relationships', [relationship]),
    ])
    const diagram = deriveSpecDiagrams(content)[0]
    expect(diagram?.source).toContain('|o..o{')
    expect(diagram?.source).toContain('Optional')
    expect(await mermaid.parse(diagram?.source ?? '')).toBeTruthy()
    const contradictory = documentWith([
      table('relational-fields', fields),
      table('relational-relationships', [
        [...relationship.slice(0, 2), '1..1:1..N', ...relationship.slice(3)],
      ]),
    ])
    expect(deriveSpecDiagrams(contradictory)[0]?.error).toContain('nullability')
    expect(await serializePrdJsonToMarkdown(contradictory)).not.toContain('```mermaid')

    const legacy = documentWith([
      {
        kind: 'table',
        representation: 'relational-fields',
        headers: ['Entity', 'Field', 'Type', 'Key', 'Required', 'Constraint or lifecycle'],
        rows: [
          ['Account', 'id', 'uuid', 'primary', 'yes', 'Stable'],
          ['Order', 'id', 'uuid', 'primary', 'yes', 'Stable'],
          [
            'Order',
            'account_id',
            'uuid',
            'foreign',
            'no',
            'References Account.id; unassigned orders allowed',
          ],
        ],
      },
      {
        kind: 'table',
        representation: 'relational-relationships',
        headers: ['From entity', 'To entity', 'Cardinality', 'Relationship or ownership'],
        rows: [['Account', 'Order', '1:N', 'An account may have no orders']],
      },
    ])
    const before = structuredClone(legacy)
    const projected = deriveSpecDiagrams(legacy)[0]
    expect(projected?.source).toMatch(/^flowchart LR/)
    expect(projected?.source).toContain('minimum unspecified')
    expect(projected?.source).not.toContain('||--|{')
    expect(await mermaid.parse(projected?.source ?? '')).toBeTruthy()
    expect(await serializePrdJsonToMarkdown(legacy)).toContain('unassigned orders allowed')
    expect(legacy).toEqual(before)
  })

  it('rejects unknown foreign targets, nonunique targets and mismatched relationship bindings', async () => {
    const base = [
      ['Account', 'id', 'uuid', 'primary', 'yes', 'Identifier', 'none', 'none', 'none'],
      ['Account', 'name', 'string', 'none', 'yes', 'Display name', 'none', 'none', 'none'],
      ['Order', 'id', 'uuid', 'primary', 'yes', 'Identifier', 'none', 'none', 'none'],
    ]
    const relationship = ['Account', 'Order', '1..1:0..N', 'Owns', 'Order', 'account_fk']
    for (const [target, type, message] of [
      ['Missing', 'uuid', 'unknown or ambiguous target field'],
      ['name', 'string', 'unique identifier or complete primary key'],
      ['id', 'integer', 'referenced field type'],
    ] as const) {
      const fields = [
        ...base,
        [
          'Order',
          'account_id',
          type,
          'foreign',
          'yes',
          'Reference',
          'Account',
          target,
          'account_fk',
        ],
      ]
      const content = documentWith([
        table('relational-fields', fields),
        table('relational-relationships', [relationship]),
      ])
      expect(deriveSpecDiagrams(content)[0]?.error).toContain(message)
      expect(await serializePrdJsonToMarkdown(content)).not.toContain('```mermaid')
    }
    const validFields = [
      ...base,
      ['Order', 'account_id', 'uuid', 'foreign', 'yes', 'Reference', 'Account', 'id', 'account_fk'],
    ]
    const mismatched = documentWith([
      table('relational-fields', validFields),
      table('relational-relationships', [[...relationship.slice(0, 5), 'missing_group']]),
    ])
    expect(deriveSpecDiagrams(mismatched)[0]?.error).toContain('unknown foreign key')
    const missing = documentWith([table('relational-fields', validFields)])
    expect(deriveSpecDiagrams(missing)[0]?.error).toContain('matching relationship row')
  })

  it('models composite primary/foreign keys and verifies source with grammar-reserved field names', async () => {
    const content = documentWith([
      table('relational-fields', [
        ['Parent', 'PK', 'uuid', 'primary', 'yes', 'Identifier part one', 'none', 'none', 'none'],
        [
          'Parent',
          'tenant',
          'uuid',
          'primary',
          'yes',
          'Identifier part two',
          'none',
          'none',
          'none',
        ],
        [
          'Child',
          'parent_id',
          'uuid',
          'primary,foreign',
          'yes',
          'Parent reference',
          'Parent',
          'PK',
          'parent_fk',
        ],
        [
          'Child',
          'tenant',
          'uuid',
          'primary,foreign',
          'yes',
          'Tenant reference',
          'Parent',
          'tenant',
          'parent_fk',
        ],
        ['Child', 'item', 'uuid', 'primary', 'yes', 'Item', 'none', 'none', 'none'],
        ['Child', 'price', 'decimal(10,2)', 'none', 'yes', 'Price', 'none', 'none', 'none'],
      ]),
      table('relational-relationships', [
        ['Parent', 'Child', '1..1:0..N', 'Identifying ownership', 'Child', 'parent_fk'],
      ]),
    ])
    const diagram = deriveSpecDiagrams(content)[0]
    expect(diagram?.error).toBeNull()
    expect(diagram?.source).toContain('PK, FK')
    expect(diagram?.source).toContain('||--o{')
    await expect(mermaid.parse(diagram?.source ?? '')).resolves.toBeTruthy()
    const markdown = await serializePrdJsonToMarkdown(content)
    expect(markdown).toContain('```mermaid')
    expect(markdown).toContain('decimal(10,2)')
    expect(markdown).toContain('Field: PK')
  })

  it('requires explicit entries for new journeys but supports cycles returning to the entry and historical loops', () => {
    const nodes = [
      ['Home', 'Open application', 'entry'],
      ['Browse', 'Choose action', 'decision'],
      ['Checkout', 'Complete', 'terminal'],
    ]
    const edges = [
      ['Home', 'Browse', 'Start'],
      ['Browse', 'Home', 'Back'],
      ['Browse', 'Checkout', 'Pay'],
    ]
    expect(validateDiagramRelationships('user-flow', nodes, edges)).toEqual([])
    expect(
      validateDiagramRelationships(
        'user-flow',
        nodes.map((row) => row.slice(0, 2)),
        edges,
      ),
    ).toEqual([])
    expect(
      validateDiagramRelationships(
        'user-flow',
        nodes.map((row) => (row[2] === 'entry' ? [row[0] ?? '', row[1] ?? '', 'action'] : row)),
        edges,
      ),
    ).toContain('A journey or lifecycle needs an identifiable entry state.')
    const content = documentWith([table('flow-nodes', nodes), table('flow-edges', edges)])
    expect(deriveSpecDiagrams(content)[0]?.source).toContain('(["Home"])')
    expect(deriveSpecDiagrams(content)[0]?.source).toContain('Back')
  })

  it('validates every diagram fence at export and preserves failed source or semantic text', async () => {
    const content = documentWith([
      table('flow-nodes', [
        ['Open', 'Entry', 'entry'],
        ['Save', 'Commit', 'terminal'],
      ]),
      table('flow-edges', [['Open', 'Save', 'Valid']]),
      {
        kind: 'code',
        language: 'mermaid',
        code: 'erDiagram\n Order {\n string PK PK "Required"\n }',
      },
    ])
    // The real Mermaid parser rejects this legacy grammar keyword; no invalid
    // fence is emitted, and the original source remains as a text fence.
    const invalidSource = 'string PK PK'
    const exported = await serializePrdJsonToMarkdown(content)
    expect(exported.match(/```mermaid/g)).toHaveLength(1)
    expect(exported).toContain(invalidSource)
    expect(exported).toContain('Legacy diagram source could not be validated')
    const parser = vi.spyOn(mermaid, 'parse').mockRejectedValueOnce(new Error('Parser unavailable'))
    try {
      const onlyStructured = documentWith([
        table('flow-nodes', [
          ['Open', 'Entry', 'entry'],
          ['Save', 'Commit', 'terminal'],
        ]),
        table('flow-edges', [['Open', 'Save', 'Valid']]),
      ])
      const failed = await serializePrdJsonToMarkdown(onlyStructured)
      expect(failed).not.toContain('```mermaid')
      expect(failed).toContain('Portable Mermaid source could not be validated')
      expect(failed).toContain('Commit')
    } finally {
      parser.mockRestore()
    }
  })

  it('rejects unused sequence participants and uses real conditional message blocks', async () => {
    const nodes = [
      ['Client', 'Client'],
      ['Server', 'Service'],
    ]
    const edges = [
      ['Client', 'Server', 'Request', 'always'],
      ['Server', 'Client', 'Response', 'Valid request'],
    ]
    expect(
      validateDiagramRelationships('sequence', [...nodes, ['Orphan', 'Unused']], edges),
    ).toContain('A sequence participant must take part in an interaction.')
    const source = deriveSpecDiagrams(
      documentWith([table('sequence-participants', nodes), table('sequence-messages', edges)]),
    )[0]?.source
    expect(source).toContain('opt Valid request')
    await expect(mermaid.parse(source ?? '')).resolves.toBeTruthy()
  })
  it('rejects a newly invalid canonical edit while permitting unrelated edits to historical invalid tables', () => {
    const original = documentWith([
      table('flow-nodes', [
        ['Home', 'Entry', 'entry'],
        ['Save', 'Outcome', 'terminal'],
      ]),
      table('flow-edges', [['Home', 'Save', 'Submit']]),
    ])
    const invalid = structuredClone(original)
    const edge = invalid.content?.find((block) => block.attrs?.specRepresentation === 'flow-edges')
    const target = edge?.content?.[1]?.content?.[1]?.content?.[0]?.content?.[0]
    if (!target) throw new Error('Expected canonical edge target')
    target.text = 'Unknown'
    expect(validateSpecDiagramChanges(original, invalid)).toContain(
      'A relationship references an unknown endpoint.',
    )
    const proseEdit = structuredClone(invalid)
    const paragraph = proseEdit.content?.find((block) => block.type === 'paragraph')?.content?.[0]
    if (!paragraph) throw new Error('Expected prose')
    paragraph.text = 'Independent change'
    expect(validateSpecDiagramChanges(invalid, proseEdit)).toEqual([])
    expect(validateSpecDiagramChanges(invalid, original)).toEqual([])
    const orphan = {
      ...original,
      content: [
        ...(original.content ?? []).filter((block) => block.type === 'table'),
        ...(original.content ?? []).filter((block) => block.type !== 'table'),
      ],
    }
    expect(validateSpecDiagramChanges(original, orphan)).toContain(
      'A tagged diagram table has invalid columns or rows.',
    )
  })
})
