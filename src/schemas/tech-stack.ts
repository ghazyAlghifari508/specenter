import { z } from 'zod'
import { ConfirmedDiscoveryContextSchema } from './discovery'

export const StackEcosystemSchema = z.enum([
  'react',
  'vue',
  'svelte',
  'angular',
  'solid',
  'astro',
  'vanilla',
  'javascript',
  'typescript',
  'flutter',
  'swift',
  'kotlin',
  'python',
  'php',
  'java',
  'dotnet',
  'go',
  'rust',
  'ruby',
  'database',
  'orm',
  'runtime',
  'styling',
  'ui',
  'baas',
  'auth',
  'package-manager',
  'deployment',
  'utility',
  'custom',
])
export type StackEcosystem = z.infer<typeof StackEcosystemSchema>

export const ArchitectureModeSchema = z.enum([
  'separate-frontend-backend',
  'full-stack-framework',
  'mobile-with-backend',
  'mobile-baas',
  'mobile-client-only',
  'backend-only',
])
export type ArchitectureMode = z.infer<typeof ArchitectureModeSchema>

export const TechnologyPlatformSchema = z.enum(['web', 'mobile', 'backend'])
export type TechnologyPlatform = z.infer<typeof TechnologyPlatformSchema>

export const TechnologyResponsibilitySchema = z.enum([
  'ui',
  'routing',
  'ssr',
  'full-stack',
  'api',
  'mobile-ui',
  'mobile-tooling',
  'mobile-bridge',
  'runtime',
  'language',
  'primary-database',
  'cache',
  'queue',
  'orm',
  'styling',
  'ui-library',
  'ui-primitives',
  'baas',
  'auth',
  'database',
  'storage',
  'realtime',
  'functions',
  'package-manager',
  'hosting',
  'deployment-target',
  'containerization',
  'orchestration',
  'self-hosted',
])
export type TechnologyResponsibility = z.infer<typeof TechnologyResponsibilitySchema>

export const BaaSCapabilitySchema = z.enum([
  'auth',
  'database',
  'storage',
  'realtime',
  'functions',
  'api',
])
export type BaaSCapability = z.infer<typeof BaaSCapabilitySchema>

export const DatabaseKindSchema = z.enum(['relational', 'document', 'key-value'])
export type DatabaseKind = z.infer<typeof DatabaseKindSchema>

export const DeploymentKindSchema = z.enum([
  'hosting',
  'containerization',
  'orchestration',
  'self-hosted',
])
export type DeploymentKind = z.infer<typeof DeploymentKindSchema>

export const TechnologyDetailsSchema = z.object({
  whyItFits: z.string(),
  advantages: z.array(z.string()),
  considerations: z.array(z.string()),
  relevantTo: z.array(z.string()),
})
export type TechnologyDetails = z.infer<typeof TechnologyDetailsSchema>

export const TechnologyDefinitionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  categoryId: z.string().min(1),
  /** Additional categories this single canonical technology can legitimately fulfill. */
  supportedCategoryIds: z.array(z.string().min(1)).optional(),
  shortDescription: z.string().min(1),
  ecosystem: StackEcosystemSchema,
  responsibilities: z.array(TechnologyResponsibilitySchema).optional(),
  platforms: z.array(TechnologyPlatformSchema).optional(),
  architectureModes: z.array(ArchitectureModeSchema).optional(),
  compatibleEcosystems: z.array(StackEcosystemSchema).optional(),
  requiresEcosystems: z.array(StackEcosystemSchema).optional(),
  compatibleDatabases: z.array(DatabaseKindSchema).optional(),
  databaseKind: DatabaseKindSchema.optional(),
  deploymentKind: DeploymentKindSchema.optional(),
  baasCapabilities: z.array(BaaSCapabilitySchema).optional(),
  /** Runtime/toolchain unambiguously implied by selecting this technology. */
  impliedRuntime: z.string().optional(),
  /** Primary language unambiguously implied by selecting this technology. */
  impliedLanguage: z.string().optional(),
  /** Framework IDs required when selecting a framework-coupled library/auth option. */
  requiresFrameworkIds: z.array(z.string().min(1)).optional(),
  /** Primary logo asset key (original brand colors). */
  logoKey: z.string().optional(),
  /** Optional dark-theme logo variant key for naturally monochrome marks. */
  darkLogoKey: z.string().optional(),
  isCustom: z.boolean().default(false),
  aliases: z.array(z.string()).default([]),
  customContext: z.string().optional(),
  details: TechnologyDetailsSchema.optional(),
})
export type TechnologyDefinition = z.infer<typeof TechnologyDefinitionSchema>

export const StackCategoryDefinitionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  required: z.boolean().default(true),
  isCustom: z.boolean().default(false),
})
export type StackCategoryDefinition = z.infer<typeof StackCategoryDefinitionSchema>

export const CategoryRecommendationStatusSchema = z.enum(['recommended', 'unavailable', 'manual'])
export type CategoryRecommendationStatus = z.infer<typeof CategoryRecommendationStatusSchema>

export const StackSelectionItemSchema = z.object({
  categoryId: z.string().min(1),
  technologyId: z.string().nullable(),
  recommendationStatus: CategoryRecommendationStatusSchema.default('manual'),
  rationale: z.string().default(''),
  customContext: z.string().optional(),
})
export type StackSelectionItem = z.infer<typeof StackSelectionItemSchema>

export const RecommendationReasoningGroupSchema = z.object({
  label: z.string().min(1),
  text: z.string().min(1),
})
export type RecommendationReasoningGroup = z.infer<typeof RecommendationReasoningGroupSchema>

export const RecommendationTemplateKeySchema = z.enum([
  'fintrack-web',
  'campus-hub-mobile',
  'ledger-api-backend',
  'generic-web',
  'generic-mobile',
  'backend-api',
  'manual-web',
])
export type RecommendationTemplateKey = z.infer<typeof RecommendationTemplateKeySchema>

export const TechStackBaselineSchema = z.object({
  discoveryRevision: z.string().min(1),
  mode: z.enum(['complete', 'partial', 'manual-only']),
  templateKey: RecommendationTemplateKeySchema,
  architectureMode: ArchitectureModeSchema.optional(),
  subtitle: z.string().min(1),
  summary: z.string(),
  reasoningGroups: z.array(RecommendationReasoningGroupSchema),
  items: z.array(StackSelectionItemSchema),
  categories: z.array(StackCategoryDefinitionSchema),
})
export type TechStackBaseline = z.infer<typeof TechStackBaselineSchema>

export const CompatibilityStatusSchema = z.enum([
  'not-checked',
  'checking',
  'compatible',
  'conflict',
  'unverified',
])
export type CompatibilityStatus = z.infer<typeof CompatibilityStatusSchema>

export const CompatibilitySeveritySchema = z.enum(['hard', 'soft', 'context'])
export type CompatibilitySeverity = z.infer<typeof CompatibilitySeveritySchema>

export const CompatibilityIssueSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  message: z.string().min(1),
  affectedCategoryIds: z.array(z.string()),
  severity: CompatibilitySeveritySchema.optional(),
  resolutionKind: z
    .enum([
      'frontend-framework-mismatch',
      'ecosystem-mismatch',
      'database-orm-mismatch',
      'baas-overlap',
      'platform-mismatch',
      'custom-unverified',
    ])
    .optional(),
})
export type CompatibilityIssue = z.infer<typeof CompatibilityIssueSchema>

export const CompatibilityResultSchema = z.object({
  stackRevision: z.string(),
  status: CompatibilityStatusSchema,
  issues: z.array(CompatibilityIssueSchema),
})
export type CompatibilityResult = z.infer<typeof CompatibilityResultSchema>

export const ProjectTechStackDraftSchema = z.object({
  projectId: z.string().min(1),
  discoveryRevision: z.string().min(1),
  stackRevision: z.string().min(1),
  architectureMode: ArchitectureModeSchema.optional(),
  categories: z.array(StackCategoryDefinitionSchema),
  baseline: TechStackBaselineSchema.nullable(),
  selections: z.array(StackSelectionItemSchema),
  customTechnologies: z.record(z.string(), TechnologyDefinitionSchema),
  compatibility: CompatibilityResultSchema,
  updatedAt: z.string(),
})
export type ProjectTechStackDraft = z.infer<typeof ProjectTechStackDraftSchema>

export const FeatureSeedNodeKindSchema = z.enum(['project', 'module', 'feature', 'subfeature'])
export type FeatureSeedNodeKind = z.infer<typeof FeatureSeedNodeKindSchema>

export const FeatureSeedNodeSchema = z.object({
  id: z.string().min(1),
  parentId: z.string().nullable(),
  kind: FeatureSeedNodeKindSchema,
  title: z.string().min(1),
  subtitle: z.string().optional(),
})
export type FeatureSeedNode = z.infer<typeof FeatureSeedNodeSchema>

export const FeatureGenerationHandoffSchema = z.object({
  operationId: z.string().min(1),
  projectId: z.string().min(1),
  projectName: z.string().min(1),
  discoveryRevision: z.string().min(1),
  stackRevision: z.string().min(1),
  architectureMode: ArchitectureModeSchema.optional(),
  status: z.literal('ready'),
  confirmedDiscovery: ConfirmedDiscoveryContextSchema,
  categories: z.array(StackCategoryDefinitionSchema),
  selections: z.array(StackSelectionItemSchema),
  customTechnologies: z.record(z.string(), TechnologyDefinitionSchema),
  seedNodes: z.array(FeatureSeedNodeSchema),
  generatedAt: z.string(),
})
export type FeatureGenerationHandoff = z.infer<typeof FeatureGenerationHandoffSchema>

/**
 * Deterministic digest derived purely from confirmed discovery requirements (idea + answers),
 * intentionally independent of timestamps or project renames.
 */
export function computeDiscoveryRevision(
  confirmed: z.infer<typeof ConfirmedDiscoveryContextSchema>,
): string {
  const payload = JSON.stringify({
    ideaText: confirmed.ideaText.trim(),
    categoryKey: confirmed.categoryKey,
    items: confirmed.items.map((item) => ({
      questionId: item.questionId,
      displayValue: item.displayValue,
    })),
  })

  let hash = 2166136261
  for (let i = 0; i < payload.length; i += 1) {
    hash ^= payload.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return `disc_${(hash >>> 0).toString(36)}`
}

export function computeStackRevision(options: {
  categories: readonly StackCategoryDefinition[]
  selections: readonly StackSelectionItem[]
  customTechnologies: Record<string, TechnologyDefinition>
  architectureMode?: ArchitectureMode
}): string {
  const selectionByCategory = new Map(options.selections.map((item) => [item.categoryId, item]))
  const canonical = options.categories.map((cat) => {
    const sel = selectionByCategory.get(cat.id)
    const techId = sel?.technologyId ?? null
    const custom = techId ? options.customTechnologies[techId] : undefined
    return {
      categoryId: cat.id,
      categoryName: cat.name,
      technologyId: techId,
      customName: custom?.name ?? null,
      customContext: custom?.customContext ?? sel?.customContext ?? null,
    }
  })
  // Every architecture mode produces a distinct category set, so hashing the
  // canonical entries keeps existing callers and persisted revisions coherent.
  const payload = JSON.stringify(canonical)
  let hash = 2166136261
  for (let i = 0; i < payload.length; i += 1) {
    hash ^= payload.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return `stk_${(hash >>> 0).toString(36)}`
}

export function deriveModifiedCount(draft: ProjectTechStackDraft): {
  modifiedCount: number
  modifiedCategoryIds: Set<string>
} {
  const baseline = draft.baseline
  if (!baseline || baseline.mode === 'manual-only') {
    return { modifiedCount: 0, modifiedCategoryIds: new Set() }
  }

  const baselineMap = new Map(baseline.items.map((item) => [item.categoryId, item]))
  const modifiedIds = new Set<string>()

  for (const selection of draft.selections) {
    const baseItem = baselineMap.get(selection.categoryId)
    if (!baseItem) {
      if (selection.technologyId !== null) {
        modifiedIds.add(selection.categoryId)
      }
      continue
    }
    if (
      baseItem.recommendationStatus === 'recommended' &&
      selection.technologyId !== baseItem.technologyId
    ) {
      modifiedIds.add(selection.categoryId)
    } else if (baseItem.recommendationStatus !== 'recommended' && selection.technologyId !== null) {
      modifiedIds.add(selection.categoryId)
    }
  }

  return { modifiedCount: modifiedIds.size, modifiedCategoryIds: modifiedIds }
}

export function findMissingRequiredCategoryIds(
  categories: readonly StackCategoryDefinition[],
  selections: readonly StackSelectionItem[],
): string[] {
  const selectionMap = new Map(selections.map((item) => [item.categoryId, item.technologyId]))
  return categories.filter((cat) => cat.required && !selectionMap.get(cat.id)).map((cat) => cat.id)
}
