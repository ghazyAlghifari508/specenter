import type { FeatureHierarchyNode } from '@/features/feature-canvas/domain/hierarchy-schema'
import {
  INTEGRATED_VIEW_FULLSTACK_IDS,
  MOBILE_COMPANION_NOTES,
  resolveTechnology,
} from '@/features/tech-stack/content/technology-catalog'
import type { ProjectRecord } from '@/schemas/project'
import type {
  ArchitectureMode,
  BaaSCapability,
  ProjectTechStackDraft,
  StackCategoryDefinition,
  TechnologyResponsibility,
} from '@/schemas/tech-stack'
import { resolveArchitectureMode } from './architecture'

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
  responsibilities?: TechnologyResponsibility[]
  baasCapabilities?: BaaSCapability[]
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
  architectureMode: ArchitectureMode
  clientRendering: boolean
  serverApplication: boolean
  managedBackend: ConfirmedTechnology | null
  managedCapabilities: BaaSCapability[]
  authentication: boolean
  fileStorage: ConfirmedTechnology | null
  deployment: ConfirmedTechnology | null
  packageManager: ConfirmedTechnology | null
  uiLibrary: ConfirmedTechnology | null
  persistence: ConfirmedPersistence[]
  integrations: ConfirmedTechnology[]
  unconfirmedCategoryNames: string[]
}

export type CategoryRequirementStatus =
  | 'required'
  | 'optional'
  | 'satisfied-by-baas'
  | 'implied'
  | 'not-applicable'

export interface BaaSCapabilityResolution {
  provider: ConfirmedTechnology | null
  capabilities: BaaSCapability[]
  coveredCategoryIds: Record<string, string>
}

export interface ImpliedRuntimeInfo {
  runtimeId: string
  sourceName: string
}

/**
 * Structured, authoritative confirmed technology context passed downstream
 * into Scope, Spec, AC, Design, Build, and Workspace Assistant prompts.
 * Excludes unselected, inactive, or incompatible categories.
 */
export interface ConfirmedTechnologyContext {
  architectureMode: ArchitectureMode
  platform: ConfirmedPlatform
  selected: Array<{
    categoryId: string
    categoryName: string
    technologyId: string
    name: string
    description: string
    responsibilities: TechnologyResponsibility[]
    baasCapabilities?: BaaSCapability[]
    companionNote?: string
    isCustom: boolean
  }>
  providedByBaaS: Record<string, string>
  impliedRuntime: ImpliedRuntimeInfo | null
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
        ...(technology?.responsibilities ? { responsibilities: technology.responsibilities } : {}),
        ...(technology?.baasCapabilities ? { baasCapabilities: technology.baasCapabilities } : {}),
      },
    ]
  })
}

export function resolveBaaSProvidedCapabilities(
  draft:
    | Pick<ProjectTechStackDraft, 'categories' | 'selections' | 'customTechnologies'>
    | null
    | undefined,
): BaaSCapabilityResolution {
  if (!draft) {
    return { provider: null, capabilities: [], coveredCategoryIds: {} }
  }
  const baasSel = draft.selections.find(
    (sel) => sel.categoryId === 'backend-service' && sel.technologyId,
  )
  if (!baasSel?.technologyId) {
    return { provider: null, capabilities: [], coveredCategoryIds: {} }
  }
  const tech = resolveTechnology(baasSel.technologyId, draft.customTechnologies)
  const capabilities = tech?.baasCapabilities ?? []
  const provider: ConfirmedTechnology = {
    categoryId: 'backend-service',
    categoryName:
      draft.categories.find((cat) => cat.id === 'backend-service')?.name ?? 'Backend-as-a-Service',
    technologyId: baasSel.technologyId,
    technologyName: tech?.name ?? baasSel.technologyId,
    description: normalizeText(tech?.shortDescription ?? ''),
    rationale: normalizeText(baasSel.rationale),
    ...(tech?.responsibilities ? { responsibilities: tech.responsibilities } : {}),
    ...(capabilities.length > 0 ? { baasCapabilities: capabilities } : {}),
  }

  const coveredCategoryIds: Record<string, string> = {}
  if (capabilities.includes('auth')) coveredCategoryIds.authentication = provider.technologyName
  if (capabilities.includes('database')) coveredCategoryIds.database = provider.technologyName
  if (capabilities.includes('storage')) coveredCategoryIds['file-storage'] = provider.technologyName
  if (capabilities.includes('api') || capabilities.includes('functions')) {
    coveredCategoryIds['backend-framework'] = provider.technologyName
  }

  return { provider, capabilities, coveredCategoryIds }
}

export function resolveImpliedRuntime(
  draft: Pick<ProjectTechStackDraft, 'selections' | 'customTechnologies'> | null | undefined,
): ImpliedRuntimeInfo | null {
  if (!draft) return null
  for (const catId of ['backend-framework', 'framework', 'mobile-framework']) {
    const sel = draft.selections.find((item) => item.categoryId === catId && item.technologyId)
    if (!sel?.technologyId) continue
    const tech = resolveTechnology(sel.technologyId, draft.customTechnologies)
    if (tech?.impliedRuntime) {
      return { runtimeId: tech.impliedRuntime, sourceName: tech.name }
    }
  }
  return null
}

export function isFrontendImpliedByFramework(
  draft: Pick<ProjectTechStackDraft, 'selections' | 'customTechnologies'>,
): string | null {
  const fwId = draft.selections.find(
    (sel) => sel.categoryId === 'framework' && sel.technologyId,
  )?.technologyId
  if (!fwId || !INTEGRATED_VIEW_FULLSTACK_IDS.has(fwId)) return null
  return resolveTechnology(fwId, draft.customTechnologies)?.name ?? fwId
}

export function resolveCategoryRequirementStatus(
  category: StackCategoryDefinition,
  draft: Pick<ProjectTechStackDraft, 'categories' | 'selections' | 'customTechnologies'>,
): { status: CategoryRequirementStatus; providerName?: string } {
  const selection = draft.selections.find((sel) => sel.categoryId === category.id)
  const baas = resolveBaaSProvidedCapabilities(draft)
  const implied = resolveImpliedRuntime(draft)

  if (!selection?.technologyId) {
    const baasProvider = baas.coveredCategoryIds[category.id]
    if (baasProvider && !category.required) {
      return { status: 'satisfied-by-baas', providerName: baasProvider }
    }
    if (category.id === 'backend-runtime' && implied && !category.required) {
      return { status: 'implied', providerName: implied.sourceName }
    }
    if (category.id === 'frontend') {
      const fwProvider = isFrontendImpliedByFramework(draft)
      if (fwProvider) {
        return { status: 'implied', providerName: fwProvider }
      }
    }
  }

  return { status: category.required ? 'required' : 'optional' }
}

export function resolveConfirmedTechnologyContext(
  project: Pick<ProjectRecord, 'techStackDraft' | 'featureCanvasState'> & {
    platform?: 'web' | 'mobile'
  },
): ConfirmedTechnologyContext | null {
  const draft = project.techStackDraft
  if (!draft) return null
  const activeCategoryIds = new Set(draft.categories.map((cat) => cat.id))
  const categoriesById = new Map(draft.categories.map((cat) => [cat.id, cat]))
  const baas = resolveBaaSProvidedCapabilities(draft)
  const impliedRuntime = resolveImpliedRuntime(draft)
  const architectureMode = resolveArchitectureMode(draft, project.platform)
  const capabilities = resolveConfirmedCapabilities(project)

  const selected = draft.selections.flatMap((sel) => {
    if (!sel.technologyId || !activeCategoryIds.has(sel.categoryId)) return []
    const tech = resolveTechnology(sel.technologyId, draft.customTechnologies)
    const name = tech?.name ?? sel.customContext?.trim() ?? sel.technologyId
    const companionNote = MOBILE_COMPANION_NOTES[sel.technologyId]
    return [
      {
        categoryId: sel.categoryId,
        categoryName: categoriesById.get(sel.categoryId)?.name ?? sel.categoryId,
        technologyId: sel.technologyId,
        name,
        description: normalizeText(
          tech?.shortDescription ?? tech?.customContext ?? sel.customContext ?? '',
        ),
        responsibilities: tech?.responsibilities ?? [],
        ...(tech?.baasCapabilities ? { baasCapabilities: tech.baasCapabilities } : {}),
        ...(companionNote ? { companionNote } : {}),
        isCustom: Boolean(tech?.isCustom),
      },
    ]
  })

  return {
    architectureMode,
    platform: capabilities.platform,
    selected,
    providedByBaaS: baas.coveredCategoryIds,
    impliedRuntime,
  }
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

  if (selection.categoryId === 'backend-service') {
    if (
      selection.baasCapabilities?.includes('database') ||
      DOCUMENT_HINTS.test(haystack) ||
      RELATIONAL_HINTS.test(haystack)
    ) {
      return {
        kind: DOCUMENT_HINTS.test(haystack) ? 'document' : 'relational',
        technology: selection,
        scope: 'server',
        basis,
      }
    }
    return null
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
  const baas = resolveBaaSProvidedCapabilities(project.techStackDraft)
  const architectureMode = resolveArchitectureMode(project.techStackDraft)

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

  const managedBackend = baas.provider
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
    .filter((selection) => {
      const cat = project.techStackDraft?.categories.find(
        (candidate) => candidate.id === selection.categoryId,
      )
      return Boolean(cat?.required)
    })
    .map((selection) => {
      const category = project.techStackDraft?.categories.find(
        (candidate) => candidate.id === selection.categoryId,
      )
      return category?.name ?? selection.categoryId
    })

  return {
    platform,
    architectureMode,
    clientRendering: hasWebClient || hasMobileFramework,
    serverApplication,
    managedBackend,
    managedCapabilities: baas.capabilities,
    authentication:
      Boolean(selectionByCategory.get('authentication')) ||
      features.some((feature) => AUTH_FEATURE_HINTS.test(feature.title)),
    fileStorage: selectionByCategory.get('file-storage') ?? null,
    deployment: selectionByCategory.get('deployment') ?? null,
    packageManager: selectionByCategory.get('package-manager') ?? null,
    uiLibrary: selectionByCategory.get('ui-library') ?? null,
    persistence,
    integrations,
    unconfirmedCategoryNames,
  }
}
