import type { PrdJsonNode, SpecTableRepresentation } from '@/schemas/prd'
import { SpecTableRepresentationSchema } from '@/schemas/prd'
import { readStructuredSpecTables, type StructuredSpecTable } from './structured-tables'

export type SpecDiagramKind = 'user-flow' | 'architecture' | 'erd' | 'state' | 'sequence'

export interface SpecDiagram {
  id: string
  sectionId: string
  anchorId: string
  kind: SpecDiagramKind
  title: string
  source: string | null
  error: string | null
  details: Array<{ label: string; lines: string[] }>
}

const GRAPH_GROUPS = [
  { kind: 'user-flow', title: 'User flow', nodes: 'flow-nodes', edges: 'flow-edges' },
  {
    kind: 'architecture',
    title: 'System architecture',
    nodes: 'architecture-components',
    edges: 'architecture-edges',
  },
  {
    kind: 'erd',
    title: 'Entity relationships',
    nodes: 'relational-fields',
    edges: 'relational-relationships',
  },
  { kind: 'state', title: 'State transitions', nodes: 'state-nodes', edges: 'state-transitions' },
  {
    kind: 'sequence',
    title: 'Service interactions',
    nodes: 'sequence-participants',
    edges: 'sequence-messages',
  },
] as const satisfies readonly {
  kind: SpecDiagramKind
  title: string
  nodes: SpecTableRepresentation
  edges: SpecTableRepresentation
}[]

/** Decimal entity notation keeps punctuation outside Mermaid's grammar. */
function label(value: string): string {
  return value.replace(/[^\p{L}\p{N} _-]/gu, (character) => `#${character.codePointAt(0)};`)
}

function nodeId(name: string): string {
  // Reversible identifiers remain stable if rows are reordered.
  return 'n' + Array.from(name, (character) => character.codePointAt(0)?.toString(16)).join('_')
}

function namesOf(rows: readonly string[][]): string[] {
  return [...new Set(rows.map((row) => row[0] ?? ''))]
}

export function validateDiagramRelationships(
  kind: SpecDiagramKind,
  nodes: readonly string[][],
  edges: readonly string[][],
): string[] {
  const names = namesOf(nodes)
  const known = new Set(names)
  const errors: string[] = []
  if (kind !== 'erd' && names.length !== nodes.length) errors.push('Node names must be unique.')
  if (edges.some((row) => !known.has(row[0] ?? '') || !known.has(row[1] ?? '')))
    errors.push('A relationship references an unknown endpoint.')
  if (!nodes.length || (kind !== 'erd' && names.length > 1 && !edges.length))
    errors.push('The diagram needs its node and relationship tables.')
  if (kind === 'user-flow' || kind === 'state') {
    if (names.some((name) => !edges.some((row) => row[0] === name || row[1] === name)))
      errors.push('A journey or lifecycle contains an isolated step.')
    const outgoing = new Map(names.map((name) => [name, edges.filter((row) => row[0] === name)]))
    const starts =
      kind === 'state'
        ? nodes.filter((row) => row[1] === 'initial').map((row) => row[0] ?? '')
        : names.filter((name) => !edges.some((row) => row[1] === name))
    const terminals =
      kind === 'state'
        ? nodes.filter((row) => row[1] === 'terminal').map((row) => row[0] ?? '')
        : names.filter((name) => !outgoing.get(name)?.length)
    if (names.length < 2) errors.push('A journey or lifecycle needs meaningful transitions.')
    if (!starts.length) errors.push('A journey or lifecycle needs an identifiable entry state.')
    const reached = new Set<string>()
    const queue = [...starts]
    for (let index = 0; index < queue.length; index++) {
      const name = queue[index]
      if (!name || reached.has(name)) continue
      reached.add(name)
      for (const row of outgoing.get(name) ?? []) {
        if (row[1] && !reached.has(row[1])) queue.push(row[1])
      }
    }
    if (names.some((name) => !reached.has(name)))
      errors.push('A journey or lifecycle contains unreachable steps.')
    if (terminals.some((name) => outgoing.get(name)?.length))
      errors.push('Terminal states cannot have outgoing transitions.')
    for (const branches of outgoing.values()) {
      if (
        branches.length > 1 &&
        new Set(branches.map((row) => row[2]?.trim().toLowerCase())).size !== branches.length
      )
        errors.push('Alternative paths need distinct conditions.')
    }
  }
  if (kind === 'erd') {
    for (const name of names) {
      if (!nodes.some((row) => row[0] === name && row[3] === 'primary'))
        errors.push('Each entity requires a primary identifier.')
    }
  }
  if (kind === 'sequence' && (names.length < 2 || edges.length < 2))
    errors.push('A sequence needs multiple participants and ordered interactions.')
  return [...new Set(errors)]
}

function serializeDiagram(
  kind: SpecDiagramKind,
  nodes: string[][],
  edges: string[][],
): string | null {
  const id = nodeId
  const names = namesOf(nodes)
  if (kind === 'erd') {
    const lines = ['erDiagram']
    for (const name of names) {
      lines.push(`  ${id(name)}["${label(name)}"] {`)
      for (const row of nodes.filter((field) => field[0] === name)) {
        const [, field = '', type = '', key] = row
        // Mermaid's ER grammar uses single-token identifiers and types.
        // The full original spelling and constraints remain in canonical cells.
        const fieldToken = /^[A-Za-z_][\w-]*$/.test(field) ? field : `field_${nodeId(field)}`
        const typeToken = /^[A-Za-z][\w()[\],-]*$/.test(type) ? type : 'data'
        const description = [
          fieldToken !== field ? `Field: ${field}` : '',
          typeToken !== type ? `Type: ${type}` : '',
          row[4] === 'yes' ? 'Required' : 'Optional',
        ]
          .filter(Boolean)
          .join('; ')
        const marker =
          key === 'primary' ? ' PK' : key === 'foreign' ? ' FK' : key === 'unique' ? ' UK' : ''
        lines.push(`    ${typeToken} ${fieldToken}${marker} "${label(description)}"`)
      }
      lines.push('  }')
    }
    const cardinalities = new Map([
      ['1:1', '||--||'],
      ['1:N', '||--|{'],
      ['N:1', '}|--||'],
      ['N:N', '}|--|{'],
    ])
    for (const [from = '', to = '', cardinality = '', detail = ''] of edges) {
      const relation = cardinalities.get(cardinality)
      if (!relation) return null
      lines.push(`  ${id(from)} ${relation} ${id(to)} : "${label(detail)}"`)
    }
    return lines.join('\n')
  }
  if (kind === 'sequence') {
    return [
      'sequenceDiagram',
      ...nodes.map(([name = '']) => `  participant ${id(name)} as ${label(name)}`),
      ...edges.map(
        ([from = '', to = '', message = '', condition = '']) =>
          `  ${id(from)}->>${id(to)}: ${label(condition === 'always' ? message : `${message} (${condition})`)}`,
      ),
    ].join('\n')
  }
  if (kind === 'state') {
    return [
      'stateDiagram-v2',
      ...nodes.map(([name = '']) => `  state "${label(name)}" as ${id(name)}`),
      ...nodes.filter((row) => row[1] === 'initial').map(([name = '']) => `  [*] --> ${id(name)}`),
      ...edges.map(
        ([from = '', to = '', condition = '']) =>
          `  ${id(from)} --> ${id(to)}: ${label(condition)}`,
      ),
      ...nodes.filter((row) => row[1] === 'terminal').map(([name = '']) => `  ${id(name)} --> [*]`),
    ].join('\n')
  }
  return [
    'flowchart TD',
    ...nodes.map(([name = '', boundary = '']) => {
      const text = label(kind === 'architecture' ? `${name} (${boundary})` : name)
      const decision = kind === 'user-flow' && edges.filter((row) => row[0] === name).length > 1
      const terminal = kind === 'user-flow' && !edges.some((row) => row[0] === name)
      const entry = kind === 'user-flow' && !edges.some((row) => row[1] === name)
      return `  ${id(name)}${decision ? `{"${text}"}` : terminal || entry ? `(["${text}"])` : `["${text}"]`}`
    }),
    ...edges.map(
      ([from = '', to = '', condition = '']) =>
        `  ${id(from)} -->|"${label(condition)}"| ${id(to)}`,
    ),
  ].join('\n')
}

function makeDiagram(
  group: (typeof GRAPH_GROUPS)[number],
  nodeTables: StructuredSpecTable[],
  edgeTables: StructuredSpecTable[],
  sectionId: string,
  anchorId: string,
  invalidTable: boolean,
): SpecDiagram | null {
  const nodes = nodeTables.flatMap((table) => table.rows)
  const edges = edgeTables.flatMap((table) => table.rows)
  if (!invalidTable && group.kind === 'architecture' && nodes.length === 1 && !edges.length)
    return null
  const errors = validateDiagramRelationships(group.kind, nodes, edges)
  const details = namesOf(nodes).map((name) => ({
    label: name,
    lines: [
      ...nodes.filter((row) => row[0] === name).map((row) => row.slice(1).join(' | ')),
      ...edges.filter((row) => row[0] === name || row[1] === name).map((row) => row.join(' | ')),
    ],
  }))
  const tooLarge =
    nodes.length > 100 || edges.length > 100 || JSON.stringify([nodes, edges]).length > 24000
  const serialized =
    invalidTable || errors.length || tooLarge ? null : serializeDiagram(group.kind, nodes, edges)
  const source = serialized && serialized.length <= 48000 ? serialized : null
  return {
    id: `${sectionId}:${group.kind}`,
    sectionId,
    anchorId,
    kind: group.kind,
    title: group.title,
    source,
    error:
      invalidTable || errors.length
        ? 'The relationship tables contain invalid or incomplete data.'
        : tooLarge
          ? 'This diagram exceeds the visualization size limit. The complete tables remain available.'
          : !source
            ? 'Some schema types or labels cannot be represented in Mermaid. The complete tables remain available.'
            : null,
    details,
  }
}

/** A projection only: no geometry, duplicate source, or viewport is persisted. */
export function deriveSpecDiagrams(content: PrdJsonNode): SpecDiagram[] {
  const tables = readStructuredSpecTables(content)
  const sections = new Map<string, Array<{ id: string; representation: SpecTableRepresentation }>>()
  let sectionId = ''
  for (const block of content.content ?? []) {
    if (block.type === 'heading') sectionId = String(block.attrs?.blockId ?? '')
    if (block.type !== 'table' || !sectionId) continue
    const parsed = SpecTableRepresentationSchema.safeParse(block.attrs?.specRepresentation)
    const id = String(block.attrs?.blockId ?? '')
    if (!parsed.success || !id) continue
    const entries = sections.get(sectionId) ?? []
    entries.push({ id, representation: parsed.data })
    sections.set(sectionId, entries)
  }
  const result: SpecDiagram[] = []
  for (const [id, entries] of sections) {
    const section = tables.filter((table) => table.sectionId === id)
    for (const group of GRAPH_GROUPS) {
      const candidates = entries.filter(
        (entry) => entry.representation === group.nodes || entry.representation === group.edges,
      )
      const anchor = candidates.at(-1)
      if (!anchor) continue
      const valid = section.filter(
        (table) => table.representation === group.nodes || table.representation === group.edges,
      )
      const diagram = makeDiagram(
        group,
        valid.filter((table) => table.representation === group.nodes),
        valid.filter((table) => table.representation === group.edges),
        id,
        anchor.id,
        valid.length !== candidates.length,
      )
      if (diagram) result.push(diagram)
    }
  }
  return result
}

/** Markdown-only materialization; never mutate the canonical editor document. */
export function withSpecDiagramSources(content: PrdJsonNode): PrdJsonNode {
  const diagrams = deriveSpecDiagrams(content)
  return {
    ...content,
    content: content.content?.flatMap((block) => [
      block,
      ...diagrams
        .filter((diagram) => diagram.anchorId === block.attrs?.blockId && diagram.source)
        .map((diagram): PrdJsonNode => ({
          type: 'codeBlock',
          attrs: { language: 'mermaid' },
          content: [{ type: 'text', text: diagram.source ?? '' }],
        })),
    ]),
  }
}
