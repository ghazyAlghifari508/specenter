import type { ConfirmedDiscoveryContext } from '@/schemas/discovery'
import type { ProjectPlatform } from '@/schemas/project'
import {
  computeStackRevision,
  type ArchitectureMode,
  type ProjectTechStackDraft,
  type StackCategoryDefinition,
  type StackSelectionItem,
} from '@/schemas/tech-stack'

export interface ArchitectureModeOption {
  mode: ArchitectureMode
  label: string
  shortLabel: string
  description: string
}

export const WEB_ARCHITECTURE_OPTIONS: readonly ArchitectureModeOption[] = [
  {
    mode: 'full-stack-framework',
    label: 'Full-stack framework',
    shortLabel: 'Full-stack',
    description: 'Integrated UI, routing, and server handlers in one framework.',
  },
  {
    mode: 'separate-frontend-backend',
    label: 'Separate frontend & backend',
    shortLabel: 'Separate FE / BE',
    description: 'Independent frontend and backend technologies across any language.',
  },
]

export const MOBILE_ARCHITECTURE_OPTIONS: readonly ArchitectureModeOption[] = [
  {
    mode: 'mobile-with-backend',
    label: 'Mobile + API backend',
    shortLabel: 'API backend',
    description: 'Mobile client paired with an independent server API.',
  },
  {
    mode: 'mobile-baas',
    label: 'Mobile + BaaS',
    shortLabel: 'BaaS',
    description: 'Mobile client backed by a managed backend service.',
  },
  {
    mode: 'mobile-client-only',
    label: 'Client-only',
    shortLabel: 'Client-only',
    description: 'On-device or offline-first app with no server backend required.',
  },
]

export function getArchitectureOptionsForPlatform(
  platform: ProjectPlatform,
  currentMode?: ArchitectureMode,
): readonly ArchitectureModeOption[] {
  if (currentMode === 'backend-only') {
    return [
      {
        mode: 'backend-only',
        label: 'Backend API service',
        shortLabel: 'Backend API',
        description: 'Standalone server API without a client UI layer.',
      },
    ]
  }
  return platform === 'mobile' ? MOBILE_ARCHITECTURE_OPTIONS : WEB_ARCHITECTURE_OPTIONS
}

export function isMobileArchitectureMode(mode: ArchitectureMode): boolean {
  return mode === 'mobile-with-backend' || mode === 'mobile-baas' || mode === 'mobile-client-only'
}

export function resolvePlatformForArchitecture(
  mode: ArchitectureMode,
  fallback: ProjectPlatform = 'web',
): ProjectPlatform {
  if (isMobileArchitectureMode(mode)) return 'mobile'
  if (mode === 'full-stack-framework' || mode === 'separate-frontend-backend') return 'web'
  return fallback
}

/**
 * Resolves the effective architecture mode for a draft without rewriting
 * legacy persisted records that predate explicit architectureMode storage.
 */
export function resolveArchitectureMode(
  draft:
    | Pick<ProjectTechStackDraft, 'architectureMode' | 'baseline' | 'categories' | 'selections'>
    | null
    | undefined,
  projectPlatform?: ProjectPlatform,
): ArchitectureMode {
  if (draft?.architectureMode) {
    return draft.architectureMode
  }
  if (draft?.baseline?.architectureMode) {
    return draft.baseline.architectureMode
  }

  const templateKey = draft?.baseline?.templateKey
  if (templateKey === 'ledger-api-backend' || templateKey === 'backend-api') {
    return 'backend-only'
  }
  if (templateKey === 'campus-hub-mobile') {
    return 'mobile-baas'
  }

  const categoryIds = new Set((draft?.categories ?? []).map((cat) => cat.id))
  const activeIds = new Set(
    (draft?.selections ?? [])
      .filter((sel) => sel.technologyId !== null)
      .map((sel) => sel.categoryId),
  )

  if (categoryIds.has('mobile-framework') || projectPlatform === 'mobile') {
    if (activeIds.has('backend-framework') || categoryIds.has('backend-framework')) {
      return 'mobile-with-backend'
    }
    if (activeIds.has('backend-service')) {
      return 'mobile-baas'
    }
    if (categoryIds.has('backend-service') && templateKey === 'generic-mobile') {
      return 'mobile-client-only'
    }
    return categoryIds.has('backend-service') ? 'mobile-baas' : 'mobile-client-only'
  }

  if (
    categoryIds.has('backend-framework') &&
    !categoryIds.has('frontend') &&
    !categoryIds.has('framework')
  ) {
    return 'backend-only'
  }
  if (
    categoryIds.has('frontend') &&
    categoryIds.has('backend-framework') &&
    !categoryIds.has('framework')
  ) {
    return 'separate-frontend-backend'
  }
  return 'full-stack-framework'
}

/**
 * Detects whether confirmed Discovery requirements describe a simple
 * static/informational site that should not be pressured into backend
 * databases, ORMs, or authentication layers.
 */
export function isSimpleInformationalProject(
  confirmed?: ConfirmedDiscoveryContext | null,
): boolean {
  if (!confirmed) return false
  const text =
    `${confirmed.ideaText} ${confirmed.items.map((item) => item.displayValue).join(' ')}`.toLowerCase()
  const staticHint =
    /\b(static site|static website|informational site|informational website|brochure site|landing page|portfolio site|personal portfolio|company profile|no backend|without backend|client[- ]only)\b/.test(
      text,
    )
  const statefulHint =
    /\b(login|sign[- ]?in|user account|authentication|database|crud|dashboard|booking|checkout|payment|orders?|inventory|expenses?|ledger|tickets?|courses?|chat|sync)\b/.test(
      text,
    )
  return staticHint && !statefulHint
}

/**
 * Detects whether confirmed Discovery requirements imply user accounts /
 * authentication so auth is only recommended when genuinely relevant.
 */
export function projectLikelyNeedsAuth(confirmed?: ConfirmedDiscoveryContext | null): boolean {
  if (!confirmed) return false
  const text =
    `${confirmed.ideaText} ${confirmed.items.map((item) => item.displayValue).join(' ')}`.toLowerCase()
  const negatedAuth =
    /\b(no auth|no authentication|without auth|no login|no accounts?|public only)\b/.test(text)
  if (negatedAuth) return false
  return /\b(sign[- ]?in|log[- ]?in|login|authentication|user accounts?|roles?|permissions?|member|customer portal|admin portal|personal finance|booking|marketplace|multi-user|dashboard|team workspace|save data per user)\b/.test(
    text,
  )
}

/** Canonical ordered category ids that belong to each architecture mode. */
export function getCoreCategoryIdsForArchitecture(mode: ArchitectureMode): string[] {
  switch (mode) {
    case 'separate-frontend-backend':
      return ['frontend', 'backend-framework', 'database', 'orm', 'styling']
    case 'full-stack-framework':
      return ['frontend', 'framework', 'backend-runtime', 'database', 'orm', 'styling']
    case 'mobile-with-backend':
      return ['mobile-framework', 'programming-language', 'backend-framework', 'database']
    case 'mobile-baas':
      return ['mobile-framework', 'programming-language', 'backend-service', 'local-storage']
    case 'mobile-client-only':
      return ['mobile-framework', 'programming-language', 'local-storage']
    case 'backend-only':
      return ['programming-language', 'backend-framework', 'database', 'deployment']
  }
}

/**
 * First-class optional capabilities surfaced visibly alongside the core stack
 * for each architecture mode (never buried solely behind "Add custom").
 */
export function getOptionalCategoryIdsForArchitecture(mode: ArchitectureMode): string[] {
  switch (mode) {
    case 'separate-frontend-backend':
      return [
        'backend-service',
        'authentication',
        'ui-library',
        'backend-runtime',
        'package-manager',
        'deployment',
      ]
    case 'full-stack-framework':
      return ['backend-service', 'authentication', 'ui-library', 'package-manager', 'deployment']
    case 'mobile-with-backend':
      return [
        'orm',
        'backend-service',
        'authentication',
        'local-storage',
        'styling',
        'ui-library',
        'package-manager',
        'deployment',
      ]
    case 'mobile-baas':
      return [
        'authentication',
        'database',
        'styling',
        'ui-library',
        'package-manager',
        'deployment',
      ]
    case 'mobile-client-only':
      return ['styling', 'ui-library', 'package-manager']
    case 'backend-only':
      return ['orm', 'backend-service', 'authentication', 'cache', 'package-manager']
  }
}

export function isRuntimeCompatibleWithFramework(
  runtimeId: string,
  frameworkId: string,
  impliedRuntime: string,
): boolean {
  if (runtimeId === impliedRuntime) return true
  const jsRuntimes = new Set(['nodejs', 'bun', 'deno'])
  // Elysia targets Bun specifically; other JS/TS frameworks run across Node/Bun/Deno.
  if (frameworkId === 'elysia') {
    return runtimeId === 'bun'
  }
  return jsRuntimes.has(runtimeId) && jsRuntimes.has(impliedRuntime)
}

export interface ArchitectureSwitchResult {
  draft: ProjectTechStackDraft
  removedCategoryIds: string[]
  removedCategoryNames: string[]
  migratedCategoryNames: string[]
  preservedCategoryIds: string[]
}

/**
 * Transitions a Tech Stack draft between architecture modes explicitly:
 * - Migrates multi-role technologies (e.g., Laravel, Django, Rails) between
 *   `framework` and `backend-framework` instead of discarding them.
 * - Preserves every compatible category selection, optional addition, custom
 *   category, and custom technology.
 * - Drops incompatible categories and incompatible runtimes explicitly
 *   (never retaining invalid hidden selections).
 * - Does not reset compatible selections or trigger AI regeneration.
 */
export function switchArchitectureMode(options: {
  draft: ProjectTechStackDraft
  nextMode: ArchitectureMode
  categoryCatalog: Readonly<Record<string, StackCategoryDefinition>>
  resolveTechSupportsCategory: (technologyId: string, categoryId: string) => boolean
  resolveTechImpliedRuntime?: (technologyId: string) => string | undefined
  evaluateCompatibility: (draft: ProjectTechStackDraft) => ProjectTechStackDraft['compatibility']
  isSimpleProject?: boolean
}): ArchitectureSwitchResult {
  const { draft, nextMode, categoryCatalog, isSimpleProject = false } = options
  const currentMode = resolveArchitectureMode(draft)
  if (currentMode === nextMode && draft.architectureMode === nextMode) {
    return {
      draft,
      removedCategoryIds: [],
      removedCategoryNames: [],
      migratedCategoryNames: [],
      preservedCategoryIds: draft.categories.map((cat) => cat.id),
    }
  }

  const coreIds = getCoreCategoryIdsForArchitecture(nextMode)
  const optionalIds = getOptionalCategoryIdsForArchitecture(nextMode)
  const allowedIds = new Set([...coreIds, ...optionalIds])
  const prevCategoryById = new Map(draft.categories.map((cat) => [cat.id, cat]))
  const prevSelectionById = new Map(draft.selections.map((sel) => [sel.categoryId, sel]))

  // Identify multi-role framework migrations before dropping exclusive slots.
  const migratedSelections = new Map<string, StackSelectionItem>()
  const migratedCategoryNames: string[] = []
  const consumedPrevCategoryIds = new Set<string>()
  if (nextMode === 'separate-frontend-backend') {
    const prevFrameworkSel = prevSelectionById.get('framework')
    if (
      prevFrameworkSel?.technologyId &&
      !draft.customTechnologies[prevFrameworkSel.technologyId] &&
      options.resolveTechSupportsCategory(prevFrameworkSel.technologyId, 'backend-framework')
    ) {
      migratedSelections.set('backend-framework', {
        ...prevFrameworkSel,
        categoryId: 'backend-framework',
      })
      consumedPrevCategoryIds.add('framework')
      migratedCategoryNames.push('Framework → Backend framework')
    }
  } else if (nextMode === 'full-stack-framework') {
    const prevBackendSel = prevSelectionById.get('backend-framework')
    if (
      prevBackendSel?.technologyId &&
      !draft.customTechnologies[prevBackendSel.technologyId] &&
      options.resolveTechSupportsCategory(prevBackendSel.technologyId, 'framework')
    ) {
      migratedSelections.set('framework', {
        ...prevBackendSel,
        categoryId: 'framework',
      })
      consumedPrevCategoryIds.add('backend-framework')
      migratedCategoryNames.push('Backend framework → Framework')
    }
  }

  const nextCategories: StackCategoryDefinition[] = []
  const seenCategoryIds = new Set<string>()
  const addCategory = (catId: string, requiredOverride?: boolean) => {
    if (seenCategoryIds.has(catId)) return
    const baseDef = categoryCatalog[catId] ?? prevCategoryById.get(catId)
    if (!baseDef) return
    seenCategoryIds.add(catId)
    nextCategories.push({
      ...baseDef,
      required: requiredOverride ?? baseDef.required,
    })
  }

  // Add core categories with architecture-appropriate required status.
  for (const catId of coreIds) {
    const isOptionalForSimple =
      isSimpleProject && (catId === 'database' || catId === 'orm' || catId === 'backend-framework')
    const isRequired =
      catId === 'backend-runtime'
        ? false
        : catId === 'local-storage' && nextMode === 'mobile-baas'
          ? false
          : catId === 'programming-language' && isMobileArchitectureMode(nextMode)
            ? false
            : !isOptionalForSimple && (categoryCatalog[catId]?.required ?? true)
    addCategory(catId, isRequired)
  }

  // Add visible first-class optional categories for the new mode.
  for (const catId of optionalIds) {
    addCategory(catId, false)
  }

  // Preserve extra non-conflicting user-added optional or custom categories.
  const removedCategoryIds: string[] = []
  const removedCategoryNames: string[] = []
  const exclusiveIncompatible = new Set<string>()
  if (nextMode === 'separate-frontend-backend') {
    exclusiveIncompatible.add('framework')
  } else if (nextMode === 'full-stack-framework') {
    exclusiveIncompatible.add('backend-framework')
  } else if (nextMode === 'mobile-client-only') {
    exclusiveIncompatible.add('backend-framework')
    exclusiveIncompatible.add('backend-service')
    exclusiveIncompatible.add('database')
    exclusiveIncompatible.add('orm')
    exclusiveIncompatible.add('authentication')
    exclusiveIncompatible.add('frontend')
    exclusiveIncompatible.add('framework')
  } else if (isMobileArchitectureMode(nextMode)) {
    const mobileTechId = prevSelectionById.get('mobile-framework')?.technologyId
    if (mobileTechId !== 'capacitor') {
      exclusiveIncompatible.add('frontend')
    }
    exclusiveIncompatible.add('framework')
    if (nextMode === 'mobile-baas') {
      exclusiveIncompatible.add('backend-framework')
    }
  }

  for (const prevCat of draft.categories) {
    if (seenCategoryIds.has(prevCat.id) || consumedPrevCategoryIds.has(prevCat.id)) continue
    if (exclusiveIncompatible.has(prevCat.id)) {
      const prevSel = prevSelectionById.get(prevCat.id)
      if (prevSel?.technologyId) {
        removedCategoryIds.push(prevCat.id)
        removedCategoryNames.push(prevCat.name)
      }
      continue
    }
    if (prevCat.isCustom || (!allowedIds.has(prevCat.id) && !prevCat.required)) {
      addCategory(prevCat.id, false)
      continue
    }
    const prevSel = prevSelectionById.get(prevCat.id)
    if (prevSel?.technologyId) {
      removedCategoryIds.push(prevCat.id)
      removedCategoryNames.push(prevCat.name)
    }
  }

  const preservedCategoryIds: string[] = []
  let nextSelections: StackSelectionItem[] = nextCategories.map((cat) => {
    const migrated = migratedSelections.get(cat.id)
    if (migrated) {
      preservedCategoryIds.push(cat.id)
      return migrated
    }
    const prevSel = prevSelectionById.get(cat.id)
    if (prevSel) {
      if (
        prevSel.technologyId !== null &&
        !draft.customTechnologies[prevSel.technologyId] &&
        !options.resolveTechSupportsCategory(prevSel.technologyId, cat.id)
      ) {
        removedCategoryIds.push(cat.id)
        removedCategoryNames.push(cat.name)
        return {
          categoryId: cat.id,
          technologyId: null,
          recommendationStatus: 'manual',
          rationale: cat.description,
        }
      }
      if (prevSel.technologyId !== null) {
        preservedCategoryIds.push(cat.id)
      }
      return { ...prevSel }
    }
    return {
      categoryId: cat.id,
      technologyId: null,
      recommendationStatus: 'manual',
      rationale: cat.description,
    }
  })

  // Drop incompatible backend-runtime explicitly when the surviving/migrated
  // backend or full-stack framework requires a different runtime.
  if (options.resolveTechImpliedRuntime) {
    const runtimeSel = nextSelections.find((sel) => sel.categoryId === 'backend-runtime')
    const ownerSel =
      nextSelections.find(
        (sel) => sel.categoryId === 'backend-framework' && sel.technologyId !== null,
      ) ?? nextSelections.find((sel) => sel.categoryId === 'framework' && sel.technologyId !== null)
    const implied = ownerSel?.technologyId
      ? options.resolveTechImpliedRuntime(ownerSel.technologyId)
      : undefined
    if (
      runtimeSel?.technologyId &&
      ownerSel?.technologyId &&
      implied &&
      !draft.customTechnologies[runtimeSel.technologyId] &&
      !isRuntimeCompatibleWithFramework(runtimeSel.technologyId, ownerSel.technologyId, implied)
    ) {
      const runtimeCat = nextCategories.find((cat) => cat.id === 'backend-runtime')
      removedCategoryIds.push('backend-runtime')
      removedCategoryNames.push(runtimeCat?.name ?? 'Backend runtime')
      nextSelections = nextSelections.map((sel) =>
        sel.categoryId === 'backend-runtime'
          ? {
              categoryId: 'backend-runtime',
              technologyId: null,
              recommendationStatus: 'manual',
              rationale: runtimeCat?.description ?? sel.rationale,
            }
          : sel,
      )
    }
  }

  // Keep custom technologies referenced by remaining selections or compatible categories.
  const keptCategoryIds = new Set(nextCategories.map((cat) => cat.id))
  const nextCustomTechnologies = Object.fromEntries(
    Object.entries(draft.customTechnologies).filter(([, tech]) =>
      keptCategoryIds.has(tech.categoryId),
    ),
  )

  const stackRevision = computeStackRevision({
    categories: nextCategories,
    selections: nextSelections,
    customTechnologies: nextCustomTechnologies,
  })

  const provisional: ProjectTechStackDraft = {
    ...draft,
    architectureMode: nextMode,
    categories: nextCategories,
    selections: nextSelections,
    customTechnologies: nextCustomTechnologies,
    stackRevision,
    compatibility: {
      stackRevision,
      status: 'not-checked',
      issues: [],
    },
    updatedAt: new Date().toISOString(),
  }

  return {
    draft: {
      ...provisional,
      compatibility: options.evaluateCompatibility(provisional),
    },
    removedCategoryIds,
    removedCategoryNames,
    migratedCategoryNames,
    preservedCategoryIds,
  }
}
