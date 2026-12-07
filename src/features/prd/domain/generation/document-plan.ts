import type { ResolvedPrdContext } from './project-context'

/**
 * Adaptive PRD section plan.
 *
 * The plan starts from the semantic structure shared by every project and adds
 * data-related sections only for the capabilities the confirmed architecture
 * actually has. Headings are numbered from the resulting list, so the document
 * never keeps placeholder sections to preserve a fixed count.
 */

export type PrdSectionKind =
  | 'overview'
  | 'requirements'
  | 'core-features'
  | 'user-flow'
  | 'architecture'
  | 'relational-schema'
  | 'document-model'
  | 'local-storage-schema'
  | 'indexeddb-schema'
  | 'local-database-schema'
  | 'api-contracts'
  | 'mock-state'
  | 'tech-stack'

export interface PrdSectionPlanEntry {
  kind: PrdSectionKind
  id: string
  label: string
  featureIds: string[]
}

export interface PrdSectionPlanEntryWithHeading extends PrdSectionPlanEntry {
  heading: string
}

const BASE_SECTIONS: readonly Omit<PrdSectionPlanEntry, 'featureIds'>[] = [
  { kind: 'overview', id: 'sec_overview', label: 'Overview' },
  { kind: 'requirements', id: 'sec_requirements', label: 'Requirements' },
  { kind: 'core-features', id: 'sec_core_features', label: 'Core Features' },
  { kind: 'user-flow', id: 'sec_user_flow', label: 'User Flow' },
  { kind: 'architecture', id: 'sec_architecture', label: 'Architecture' },
]

const DATA_SECTIONS_BY_KIND = {
  relational: { kind: 'relational-schema', id: 'sec_database', label: 'Database Schema' },
  document: { kind: 'document-model', id: 'sec_data_model', label: 'Data Model & Collections' },
  'browser-local-storage': {
    kind: 'local-storage-schema',
    id: 'sec_local_storage',
    label: 'Local Storage Schema',
  },
  'browser-indexeddb': {
    kind: 'indexeddb-schema',
    id: 'sec_indexeddb',
    label: 'IndexedDB Schema',
  },
  'native-local-database': {
    kind: 'local-database-schema',
    id: 'sec_local_database',
    label: 'Local Database Schema',
  },
} as const satisfies Record<string, { kind: PrdSectionKind; id: string; label: string }>

const PERSISTENCE_ORDER = [
  'relational',
  'document',
  'browser-local-storage',
  'browser-indexeddb',
  'native-local-database',
] as const

const MOCK_INTENT_HINTS =
  /\b(mock data|mock state|mocked data|prototype|sample data|client state|local state|in-memory)\b/i

function hasMockDataIntent(context: ResolvedPrdContext): boolean {
  return context.facts.some((fact) => MOCK_INTENT_HINTS.test(`${fact.prompt} ${fact.value}`))
}

/**
 * Resolves the section list for a project: the shared semantic sections, the
 * data sections its confirmed capabilities justify, then Tech Stack last.
 */
export function planPrdSections(context: ResolvedPrdContext): PrdSectionPlanEntry[] {
  const featureIds = context.features.map((feature) => feature.id)
  const plan: PrdSectionPlanEntry[] = BASE_SECTIONS.map((section) => ({
    ...section,
    featureIds: section.kind === 'overview' ? [] : featureIds,
  }))

  const persistenceKinds = new Set(context.capabilities.persistence.map((item) => item.kind))
  for (const kind of PERSISTENCE_ORDER) {
    if (!persistenceKinds.has(kind)) {
      continue
    }
    const section = DATA_SECTIONS_BY_KIND[kind]
    plan.push({ ...section, featureIds: [] })
  }

  if (context.capabilities.integrations.length > 0) {
    plan.push({
      kind: 'api-contracts',
      id: 'sec_api_contracts',
      label: 'API & Data Contracts',
      featureIds: [],
    })
  }

  if (persistenceKinds.size === 0 && hasMockDataIntent(context)) {
    plan.push({
      kind: 'mock-state',
      id: 'sec_mock_state',
      label: 'Mock Data & State Model',
      featureIds: [],
    })
  }

  plan.push({ kind: 'tech-stack', id: 'sec_tech_stack', label: 'Tech Stack', featureIds: [] })

  return plan
}

/**
 * Sequential heading numbering derived from the actual section list.
 */
export function numberSectionPlan(
  plan: readonly PrdSectionPlanEntry[],
): PrdSectionPlanEntryWithHeading[] {
  return plan.map((section, index) => ({ ...section, heading: `${index + 1}. ${section.label}` }))
}
