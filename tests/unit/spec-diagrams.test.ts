// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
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
  it('does not invent a graph for static, local, document or API tables', () => {
    const content = documentWith([
      table('architecture-components', [['Browser', 'client', 'Display content']]),
      table('local-storage', [['settings', 'object', 'Restore on startup']]),
      table('document-fields', [['Records', 'name', 'string', 'yes', 'Owner only']]),
      table('api-contracts', [
        ['Read weather', 'Weather service', 'Location', 'Conditions', 'Retry'],
      ]),
    ])
    expect(deriveSpecDiagrams(content)).toEqual([])
    expect(serializePrdJsonToMarkdown(content)).toContain('Restore on startup')
  })

  it('derives valid Mermaid for all supported diagram types and preserves canonical tables in export', async () => {
    const content = documentWith([
      table('flow-nodes', [
        ['Open', 'Entry'],
        ['Check?', 'Validate'],
        ['Done', 'Success'],
        ['Retry', 'Correct input'],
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
        ['Account', 'id', 'uuid', 'primary', 'yes', 'Stable'],
        ['Order', 'id', 'uuid', 'primary', 'yes', 'Stable'],
        ['Order', 'account_id', 'uuid', 'foreign', 'yes', 'References Account.id'],
      ]),
      table('relational-relationships', [['Account', 'Order', '1:N', 'Owns orders']]),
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
    const markdown = serializePrdJsonToMarkdown(content)
    expect(markdown.match(/```mermaid/g)).toHaveLength(5)
    expect(markdown).toContain('References Account.id')
    expect(content.content?.some((block) => block.type === 'codeBlock')).toBe(false)
  })

  it('rejects unreachable steps and unknown endpoints but supports meaningful loops', () => {
    const nodes = [
      ['Start', 'Entry'],
      ['Run', 'Work'],
      ['End', 'Finish'],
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
  it('recomputes a diagram from edited data and retains the historical projection', () => {
    const original = documentWith([
      table('flow-nodes', [
        ['Open', 'Entry'],
        ['Save', 'Commit'],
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
    expect(serializePrdJsonToMarkdown(edited)).not.toContain('```mermaid')
  })
})
