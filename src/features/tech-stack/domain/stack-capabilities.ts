import type { FeatureHierarchyNode } from '@/features/feature-canvas/domain/hierarchy-schema'
import { resolveTechnology } from '@/features/tech-stack/content/technology-catalog'
import type { ProjectRecord } from '@/schemas/project'

/**
 * Confirmed implementation capabilities resolved from the structured planning
 * data: Tech Stack selections plus the confirmed Feature Canvas. Framework
 * capability never implies a server, database, or authentication requirement on
 * its own; only an explicit selection (or an explicit confirmed feature) does.
 */

export interface ConfirmedTechnology {
  categoryId: string
  categoryName: string
  technologyId: string
  technologyName: string
  /** Catalog description or user-provided custom context for the technology. */
  description: string
  rationale: string
}

export type PersistenceKind =
  | 'relational'
  | 'document'
  | 'browser-local-storage'
  | 'browser-indexeddb'
  | 'native-local-database'

export interface ConfirmedPersistence {
  kind: PersistenceKind
  /** Confirmed technology that provides the capability, when one was selected. */
  technology: ConfirmedTechnology | null
  scope: 'server' | 'device'
  /** Why this capability was resolved, quoted from the confirmed selection. */
  basis: string
}

export type ConfirmedPlatform = 'web' | 'mobile' | 'cross-platform' | 'unconfirmed'

export interface ConfirmedCapabilities {
  platform: ConfirmedPlatform
  clientRendering: boolean
  serverApplication: boolean
  managedBackend: ConfirmedTechnology | null
  authentication: boolean
  fileStorage: ConfirmedTechnology | null
  deployment: ConfirmedTechnology | null
  persistence: ConfirmedPersistence[]
  integrations: ConfirmedTechnology[]
  unconfirmedCategoryNames: string[]
}

const RELATIONAL_HINTS =
  /\b(postgres|postgresql|mysql|mariadb|sqlite|sql server|relational|oracle)\b/i
const DOCUMENT_HINTS = /\b(mongo|mongodb|document|nosql|firestore|dynamodb|couch|cosmos)\b/i
const BROWSER_STORAGE_HINTS = /\b(local storage|localstorage|session storage|sessionstorage)\b/i
const INDEXED_DB_HINTS = /\b(indexeddb|indexed db|dexie|idb)\b/i
const DEVICE_DATABASE_HINTS =
  /\b(sqlite|realm|watermelon|room database|asyncstorage|async storage)\b/i
const AUTH_FEATURE_HINTS =
  /\b(sign[- ]?in|log[- ]?in|login|authentication|account settings|user account|profile)\b/i

function normalizeText(value: string): string {
  return value.trim().replace(/\s+/g, ' ')
}

/** Every confirmed technology selection, with catalog metadata resolved. */
export function resolveConfirmedTechnologySelections(
  project: Pick<ProjectRecord, 'techStackDraft'>,
): ConfirmedTechnology[] {
  const draft = project.techStackDraft
  if (!draft) {
    return []
  }
  const categoryNames = new Map(draft.categories.map((category) => [category.id, category.name]))
  return draft.selections.flatMap((selection) => {
    if (!selection.technologyId) {
      return []
    }
    const technology = resolveTechnology(selection.technologyId, draft.customTechnologies)
    return [
      {
        categoryId: selection.categoryId,
        categoryName: categoryNames.get(selection.categoryId) ?? selection.categoryId,
        technologyId: selection.technologyId,
        technologyName:
          technology?.name ?? selection.customContext?.trim() ?? selection.technologyId,
        description: normalizeText(
          technology?.shortDescription ??
            technology?.customContext ??
            selection.customContext ??
            '',
        ),
        rationale: normalizeText(selection.rationale),
      },
    ]
  })
}

function classifyPersistence(selection: ConfirmedTechnology): ConfirmedPersistence | null {
  const haystack = `${selection.technologyId} ${selection.technologyName} ${selection.description}`
  const basis = selection.description || selection.rationale || selection.technologyName

  if (selection.categoryId === 'local-storage') {
    if (INDEXED_DB_HINTS.test(haystack)) {
      return { kind: 'browser-indexeddb', technology: selection, scope: 'device', basis }
    }
    if (BROWSER_STORAGE_HINTS.test(haystack)) {
      return { kind: 'browser-local-storage', technology: selection, scope: 'device', basis }
    }
    if (DEVICE_DATABASE_HINTS.test(haystack) || DOCUMENT_HINTS.test(haystack)) {
      return { kind: 'native-local-database', technology: selection, scope: 'device', basis }
    }
    return { kind: 'browser-local-storage', technology: selection, scope: 'device', basis }
  }

  if (selection.categoryId === 'database') {
    if (DOCUMENT_HINTS.test(haystack)) {
      return { kind: 'document', technology: selection, scope: 'server', basis }
    }
    if (RELATIONAL_HINTS.test(haystack)) {
      return { kind: 'relational', technology: selection, scope: 'server', basis }
    }
    return null
  }

  if (selection.categoryId === 'backend-service' && DOCUMENT_HINTS.test(haystack)) {
    return { kind: 'document', technology: selection, scope: 'server', basis }
  }

  return null
}

export function resolveConfirmedCapabilities(
  project: Pick<ProjectRecord, 'techStackDraft' | 'featureCanvasState'>,
  nodes: readonly FeatureHierarchyNode[] = project.featureCanvasState?.nodes ?? [],
): ConfirmedCapabilities {
  const selections = resolveConfirmedTechnologySelections(project)
  const selectionByCategory = new Map(selections.map((item) => [item.categoryId, item]))
  const features = nodes.filter((node) => node.kind === 'feature')

  const hasMobileFramework = Boolean(selectionByCategory.get('mobile-framework'))
  const hasWebClient = Boolean(
    selectionByCategory.get('frontend') || selectionByCategory.get('framework'),
  )
  const platform: ConfirmedPlatform =
    hasMobileFramework && hasWebClient
      ? 'cross-platform'
      : hasMobileFramework
        ? 'mobile'
        : hasWebClient
          ? 'web'
          : 'unconfirmed'

  const managedBackend = selectionByCategory.get('backend-service') ?? null
  const serverApplication = Boolean(
    selectionByCategory.get('backend-framework') || selectionByCategory.get('backend-runtime'),
  )

  const persistence = selections
    .map(classifyPersistence)
    .filter((item): item is ConfirmedPersistence => item !== null)
    .filter(
      (item, index, all) =>
        all.findIndex(
          (candidate) =>
            candidate.kind === item.kind &&
            candidate.technology?.technologyId === item.technology?.technologyId,
        ) === index,
    )

  const integrations = selections.filter(
    (selection) =>
      selection.categoryId === 'backend-service' && classifyPersistence(selection) === null,
  )

  const unconfirmedCategoryNames = (project.techStackDraft?.selections ?? [])
    .filter((selection) => !selection.technologyId)
    .map((selection) => {
      const category = project.techStackDraft?.categories.find(
        (candidate) => candidate.id === selection.categoryId,
      )
      return category?.name ?? selection.categoryId
    })

  return {
    platform,
    clientRendering: hasWebClient || hasMobileFramework,
    serverApplication,
    managedBackend,
    authentication:
      Boolean(selectionByCategory.get('authentication')) ||
      features.some((feature) => AUTH_FEATURE_HINTS.test(feature.title)),
    fileStorage: selectionByCategory.get('file-storage') ?? null,
    deployment: selectionByCategory.get('deployment') ?? null,
    persistence,
    integrations,
    unconfirmedCategoryNames,
  }
}
