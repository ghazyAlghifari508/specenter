import { CATALOG_TECHNOLOGIES } from '@/features/tech-stack/content/technology-catalog'
import type { PrdSectionKind, PrdSectionPlanEntryWithHeading } from './document-plan'
import type { ResolvedPersistenceKind, ResolvedPrdContext } from './project-context'
import { buildFeatureSpecifications } from './feature-spec'

/**
 * Focused structural and contextual validation of a generated PRD.
 *
 * It reports actual defects (missing semantic sections, broken numbering,
 * repeated feature descriptions, storage sections without the matching
 * capability, unknown feature references, reintroduced exclusions, unselected
 * technologies named in the document, malformed Mermaid blocks) instead of
 * enforcing a minimum word count or a fixed section count.
 */

export interface PrdValidationInput {
  context: ResolvedPrdContext
  plan: readonly PrdSectionPlanEntryWithHeading[]
  sections: readonly { id: string; heading: string; content: string; featureIds: string[] }[]
}

export interface PrdValidationResult {
  issues: string[]
  blockingIssues: string[]
}

const REQUIRED_SECTION_KINDS = [
  'overview',
  'requirements',
  'core-features',
  'user-flow',
  'architecture',
  'tech-stack',
] as const

const DATA_SECTION_CAPABILITY: readonly (readonly [PrdSectionKind, ResolvedPersistenceKind])[] = [
  ['relational-schema', 'relational'],
  ['document-model', 'document'],
  ['local-storage-schema', 'browser-local-storage'],
  ['indexeddb-schema', 'browser-indexeddb'],
  ['local-database-schema', 'native-local-database'],
]

const MERMAID_DIAGRAM_TYPES =
  /^(?:flowchart|graph|sequenceDiagram|erDiagram|stateDiagram|stateDiagram-v2|classDiagram|journey|gantt|pie|mindmap|timeline|quadrantChart)\b/m

export function validatePrdDraft(input: PrdValidationInput): PrdValidationResult {
  const issues: string[] = []
  const blockingIssues: string[] = []
  const { context, plan, sections } = input
  const sectionByKind = new Map(plan.map((entry) => [entry.kind, entry]))
  const contentById = new Map(sections.map((section) => [section.id, section.content]))
  const documentText = sections.map((section) => section.content).join('\n')

  for (const kind of REQUIRED_SECTION_KINDS) {
    if (!sectionByKind.has(kind)) {
      blockingIssues.push(`Missing required semantic section: ${kind}.`)
    }
  }

  plan.forEach((entry, index) => {
    if (entry.heading !== `${index + 1}. ${entry.label}`) {
      blockingIssues.push(
        `Heading numbering is not sequential at position ${index + 1}: "${entry.heading}".`,
      )
    }
  })

  const persistenceKinds = new Set(context.capabilities.persistence.map((item) => item.kind))
  for (const [kind, capability] of DATA_SECTION_CAPABILITY) {
    if (sectionByKind.has(kind) && !persistenceKinds.has(capability)) {
      blockingIssues.push(
        `Section "${kind}" is present but the ${capability} capability is not confirmed.`,
      )
    }
    if (!sectionByKind.has(kind) && persistenceKinds.has(capability)) {
      blockingIssues.push(
        `Section "${kind}" is missing although the ${capability} capability is confirmed.`,
      )
    }
  }
  if (sectionByKind.has('api-contracts') && context.capabilities.integrations.length === 0) {
    blockingIssues.push('API & Data Contracts is present without a confirmed integration.')
  }
  if (!sectionByKind.has('api-contracts') && context.capabilities.integrations.length > 0) {
    blockingIssues.push('API & Data Contracts is missing although an integration is confirmed.')
  }

  const validFeatureIds = new Set(context.features.map((feature) => feature.id))
  for (const section of sections) {
    for (const featureId of section.featureIds) {
      if (!validFeatureIds.has(featureId)) {
        blockingIssues.push(`Section "${section.id}" references unknown feature ${featureId}.`)
      }
    }
  }

  const coreFeatures = sectionByKind.has('core-features')
    ? (contentById.get(sectionByKind.get('core-features')!.id) ?? '')
    : ''
  for (const excluded of context.excludedFeatures) {
    if (coreFeatures.includes(excluded.title)) {
      // Content-quality diagnostic: a normal prototype PRD must still generate.
      issues.push(`Excluded feature "${excluded.title}" is presented as part of the first release.`)
    }
  }

  const specs = buildFeatureSpecifications(context)
  const seenDescriptions = new Map<string, string>()
  for (const spec of specs) {
    const fingerprint = `${spec.purpose} ${spec.capabilities.join(' ')}`.trim().toLocaleLowerCase()
    if (fingerprint.length === 0) {
      continue
    }
    const previous = seenDescriptions.get(fingerprint)
    if (previous) {
      // Content-quality diagnostic: shared generated wording is normalized away,
      // not treated as a blocking generation failure.
      issues.push(
        `Features "${previous}" and "${spec.node.title}" share the same generated description.`,
      )
    } else {
      seenDescriptions.set(fingerprint, spec.node.title)
    }
  }

  const selectedTechnologyIds = new Set(
    context.selections.map((selection) => selection.technologyId),
  )
  const selectedDescriptiveText = context.selections
    .map(
      (selection) => `${selection.technologyName} ${selection.description} ${selection.rationale}`,
    )
    .join(' ')
    .toLocaleLowerCase()
  for (const technology of CATALOG_TECHNOLOGIES) {
    if (
      technology.isCustom ||
      selectedTechnologyIds.has(technology.id) ||
      selectedDescriptiveText.includes(technology.name.toLocaleLowerCase())
    ) {
      continue
    }
    if (new RegExp(`\\b${technology.name.replace(/\./g, '\\.')}\\b`).test(documentText)) {
      issues.push(`The document names ${technology.name} although it is not a confirmed selection.`)
    }
  }

  const mermaidMatches = documentText.matchAll(/```mermaid\n([\s\S]*?)```/g)
  for (const match of mermaidMatches) {
    const source = match[1] ?? ''
    if (!MERMAID_DIAGRAM_TYPES.test(source.trim())) {
      issues.push('A Mermaid block does not start with a supported diagram type.')
    }
    const quotes = (source.match(/"/g) ?? []).length
    if (quotes % 2 !== 0) {
      issues.push('A Mermaid block has an unbalanced quoted label.')
    }
    const withoutRelationshipEdges = source.replace(/^.*\|\|--.*$/gm, '')
    const openBraces = (withoutRelationshipEdges.match(/\{/g) ?? []).length
    const closeBraces = (withoutRelationshipEdges.match(/\}/g) ?? []).length
    if (openBraces !== closeBraces) {
      issues.push('A Mermaid block has unbalanced braces.')
    }
  }

  return { issues, blockingIssues }
}
