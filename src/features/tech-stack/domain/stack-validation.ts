import type { FeatureHierarchyNode } from '@/features/feature-canvas/domain/hierarchy-schema'
import { validateHierarchy } from '@/features/feature-canvas/domain/hierarchy-validation'
import { stableJson } from '@/lib/stable-json'
import type { ConfirmedDiscoveryContext } from '@/schemas/discovery'
import {
  computeDiscoveryRevision,
  computeStackRevision,
  findMissingRequiredCategoryIds,
  type CompatibilityResult,
  type FeatureGenerationHandoff,
  type ProjectTechStackDraft,
} from '@/schemas/tech-stack'
import { evaluateStackCompatibility } from '../compatibility-rules'
import { validateFeatureDecomposition } from '../content/feature-decomposition'
import {
  CATALOG_BY_ID,
  CATALOG_LEGACY_ALIASES,
  supportsCategory,
} from '../content/technology-catalog'
import { isFrontendImpliedByFramework } from './stack-capabilities'

export type StackValidationCode =
  | 'project-mismatch'
  | 'discovery-revision-mismatch'
  | 'empty-categories'
  | 'duplicate-category'
  | 'duplicate-selection'
  | 'unknown-category'
  | 'unknown-technology'
  | 'technology-category-mismatch'
  | 'invalid-custom-technology'
  | 'invalid-baseline'
  | 'baseline-discovery-revision-mismatch'
  | 'stack-revision-mismatch'
  | 'compatibility-revision-mismatch'
  | 'missing-required-selection'
  | 'compatibility-conflict'
  | 'compatibility-status-mismatch'

export type StackDraftValidationResult =
  | { ok: true; stackRevision: string }
  | { ok: false; reason: 'invalid' | 'stale'; code: StackValidationCode }

export type StackCompletionValidationResult =
  | { ok: true; stackRevision: string; compatibility: CompatibilityResult }
  | { ok: false; reason: 'invalid' | 'stale'; code: StackValidationCode }

export type HandoffValidationResult =
  | { ok: true }
  | { ok: false; reason: 'invalid' | 'stale'; code: string }

function fail(
  reason: 'invalid' | 'stale',
  code: StackValidationCode,
): {
  ok: false
  reason: 'invalid' | 'stale'
  code: StackValidationCode
} {
  return { ok: false, reason, code }
}

function lookupCatalogTechnology(technologyId: string) {
  const direct = CATALOG_BY_ID[technologyId]
  if (direct) return direct
  const legacyId = CATALOG_LEGACY_ALIASES[technologyId]
  return legacyId ? (CATALOG_BY_ID[legacyId] ?? undefined) : undefined
}

/**
 * Validates a Tech Stack draft against the canonical confirmed Discovery
 * context and the persisted static technology catalog. Static catalog entries
 * remain code-owned; only project-specific selections and custom technologies
 * are persisted.
 */
export function validateTechStackDraftForSave(options: {
  projectId: string
  draft: ProjectTechStackDraft
  confirmedDiscovery: ConfirmedDiscoveryContext
}): StackDraftValidationResult {
  const { draft, projectId, confirmedDiscovery } = options
  if (draft.projectId !== projectId) {
    return fail('invalid', 'project-mismatch')
  }
  const expectedDiscoveryRevision = computeDiscoveryRevision(confirmedDiscovery)
  if (draft.discoveryRevision !== expectedDiscoveryRevision) {
    return fail('stale', 'discovery-revision-mismatch')
  }

  if (draft.categories.length === 0) {
    return fail('invalid', 'empty-categories')
  }
  const categoryIds = new Set<string>()
  for (const category of draft.categories) {
    if (categoryIds.has(category.id)) {
      return fail('invalid', 'duplicate-category')
    }
    categoryIds.add(category.id)
  }

  for (const [technologyId, definition] of Object.entries(draft.customTechnologies)) {
    if (
      definition.id !== technologyId ||
      definition.isCustom !== true ||
      !categoryIds.has(definition.categoryId)
    ) {
      return fail('invalid', 'invalid-custom-technology')
    }
  }

  const selectionCategoryIds = new Set<string>()
  for (const selection of draft.selections) {
    if (selectionCategoryIds.has(selection.categoryId)) {
      return fail('invalid', 'duplicate-selection')
    }
    selectionCategoryIds.add(selection.categoryId)
    if (!categoryIds.has(selection.categoryId)) {
      return fail('invalid', 'unknown-category')
    }
    if (selection.technologyId === null) {
      continue
    }
    const custom = draft.customTechnologies[selection.technologyId]
    if (custom) {
      if (custom.categoryId !== selection.categoryId) {
        return fail('invalid', 'technology-category-mismatch')
      }
      continue
    }
    const catalog = lookupCatalogTechnology(selection.technologyId)
    if (!catalog) {
      return fail('invalid', 'unknown-technology')
    }
    if (!supportsCategory(catalog, selection.categoryId)) {
      return fail('invalid', 'technology-category-mismatch')
    }
  }

  const baseline = draft.baseline
  if (baseline) {
    if (baseline.discoveryRevision !== expectedDiscoveryRevision) {
      return fail('stale', 'baseline-discovery-revision-mismatch')
    }
    if (baseline.categories.length === 0) {
      return fail('invalid', 'invalid-baseline')
    }
    const baselineCategoryIds = new Set<string>()
    for (const category of baseline.categories) {
      if (baselineCategoryIds.has(category.id)) {
        return fail('invalid', 'invalid-baseline')
      }
      baselineCategoryIds.add(category.id)
    }
    const baselineItemCategoryIds = new Set<string>()
    for (const item of baseline.items) {
      if (
        baselineItemCategoryIds.has(item.categoryId) ||
        !baselineCategoryIds.has(item.categoryId)
      ) {
        return fail('invalid', 'invalid-baseline')
      }
      baselineItemCategoryIds.add(item.categoryId)
      if (item.technologyId === null) {
        continue
      }
      const custom = draft.customTechnologies[item.technologyId]
      const resolved = custom ?? lookupCatalogTechnology(item.technologyId)
      if (!resolved || !supportsCategory(resolved, item.categoryId)) {
        return fail('invalid', 'invalid-baseline')
      }
    }
  }

  const stackRevision = computeStackRevision({
    architectureMode: draft.architectureMode,
    categories: draft.categories,
    selections: draft.selections,
    customTechnologies: draft.customTechnologies,
  })
  if (draft.stackRevision !== stackRevision) {
    return fail('invalid', 'stack-revision-mismatch')
  }
  if (draft.compatibility.stackRevision !== stackRevision) {
    return fail('invalid', 'compatibility-revision-mismatch')
  }

  return { ok: true, stackRevision }
}

/**
 * Applies existing completion rules: required categories have selections and
 * the stored compatibility result matches the deterministic compatibility
 * result for the exact accepted stack content. Conflict and mismatched
 * statuses (including stale `not-checked`) are rejected, never converted.
 */
export function validateTechStackForCompletion(options: {
  projectId: string
  draft: ProjectTechStackDraft
  confirmedDiscovery: ConfirmedDiscoveryContext
}): StackCompletionValidationResult {
  const base = validateTechStackDraftForSave(options)
  if (!base.ok) {
    return base
  }
  const frontendImplied = Boolean(isFrontendImpliedByFramework(options.draft))
  const missing = findMissingRequiredCategoryIds(
    options.draft.categories,
    options.draft.selections,
  ).filter((catId) => !(catId === 'frontend' && frontendImplied))
  if (missing.length > 0) {
    return fail('invalid', 'missing-required-selection')
  }
  const compatibility = evaluateStackCompatibility(options.draft)
  if (compatibility.status === 'conflict') {
    return fail('invalid', 'compatibility-conflict')
  }
  if (options.draft.compatibility.status !== compatibility.status) {
    return fail('invalid', 'compatibility-status-mismatch')
  }
  return { ok: true, stackRevision: base.stackRevision, compatibility }
}

export function validateFeatureGenerationHandoff(options: {
  handoff: FeatureGenerationHandoff
  projectId: string
  projectName: string
  confirmedDiscovery: ConfirmedDiscoveryContext
  draft: ProjectTechStackDraft
  stackRevision: string
}): HandoffValidationResult {
  const { handoff, projectId, projectName, confirmedDiscovery, draft, stackRevision } = options
  const discoveryRevision = computeDiscoveryRevision(confirmedDiscovery)

  if (handoff.projectId !== projectId || handoff.projectName !== projectName) {
    return { ok: false, reason: 'invalid', code: 'handoff-project-mismatch' }
  }
  if (handoff.discoveryRevision !== discoveryRevision) {
    return { ok: false, reason: 'stale', code: 'handoff-discovery-revision-mismatch' }
  }
  if (handoff.stackRevision !== stackRevision) {
    return { ok: false, reason: 'stale', code: 'handoff-stack-revision-mismatch' }
  }
  if (stableJson(handoff.confirmedDiscovery) !== stableJson(confirmedDiscovery)) {
    return { ok: false, reason: 'invalid', code: 'handoff-confirmed-discovery-mismatch' }
  }
  if (
    stableJson(handoff.categories) !== stableJson(draft.categories) ||
    stableJson(handoff.selections) !== stableJson(draft.selections) ||
    stableJson(handoff.customTechnologies) !== stableJson(draft.customTechnologies)
  ) {
    return { ok: false, reason: 'invalid', code: 'handoff-stack-mismatch' }
  }

  const hierarchyNodes: FeatureHierarchyNode[] = handoff.seedNodes.map((seed, index) => ({
    id: seed.id,
    kind: seed.kind,
    parentId: seed.parentId,
    title: seed.title,
    description: seed.subtitle ?? '',
    priority: null,
    order: index,
  }))
  if (!validateHierarchy(hierarchyNodes).valid) {
    return { ok: false, reason: 'invalid', code: 'handoff-invalid-hierarchy' }
  }
  if (validateFeatureDecomposition(handoff.seedNodes).length > 0) {
    return { ok: false, reason: 'invalid', code: 'handoff-incomplete-decomposition' }
  }

  return { ok: true }
}

/** Rebuilds a handoff from canonical server-owned sources + validated seed nodes. */
export function buildCanonicalFeatureHandoff(options: {
  operationId: string
  projectId: string
  projectName: string
  confirmedDiscovery: ConfirmedDiscoveryContext
  draft: ProjectTechStackDraft
  stackRevision: string
  seedNodes: FeatureGenerationHandoff['seedNodes']
  generatedAt: string
}): FeatureGenerationHandoff {
  return {
    operationId: options.operationId,
    projectId: options.projectId,
    projectName: options.projectName,
    discoveryRevision: computeDiscoveryRevision(options.confirmedDiscovery),
    stackRevision: options.stackRevision,
    ...(options.draft.architectureMode ? { architectureMode: options.draft.architectureMode } : {}),
    status: 'ready',
    confirmedDiscovery: options.confirmedDiscovery,
    categories: options.draft.categories,
    selections: options.draft.selections,
    customTechnologies: options.draft.customTechnologies,
    seedNodes: options.seedNodes,
    generatedAt: options.generatedAt,
  }
}
