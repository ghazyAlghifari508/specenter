import { z } from 'zod'
import {
  AcBlockSchema,
  AcConditionPhaseSchema,
  AcScenarioTypeSchema,
  type AcListItem,
} from '@/schemas/ac'

/**
 * Bounded, model-facing Acceptance Criteria output contract.
 *
 * The model returns logical content only. Criterion ids, display ids, order,
 * project identity, source revisions, timestamps and provenance are assigned by
 * the server from canonical state.
 */

export const AC_MODEL_LIMITS = {
  maxCriteria: 300,
  maxDetailsBlocks: 10,
  maxConditions: 10,
  maxRequirementRefs: 10,
  maxBlockTextLength: 4_000,
  maxListDepth: 4,
  maxListItemsPerBlock: 100,
  maxTableRows: 50,
  maxTableColumns: 12,
  maxCodeLength: 8_000,
  maxDocumentBlocks: 20,
} as const

export const AcModelCriterionSchema = z.object({
  title: z.string().trim().min(1).max(200),
  criterionKind: z.enum(['scenario', 'rule']).default('scenario'),
  /** Required for rule criteria; ignored for scenarios. */
  statement: z.string().trim().min(1).max(1_000).nullable().default(null),
  givenText: z.string().trim().max(1_000).default(''),
  whenText: z.string().trim().max(1_000).default(''),
  thenText: z.string().trim().max(1_000).default(''),
  additionalConditions: z
    .array(
      z.object({
        phase: AcConditionPhaseSchema,
        text: z.string().trim().min(1).max(500),
      }),
    )
    .max(AC_MODEL_LIMITS.maxConditions)
    .default([]),
  scenarioType: AcScenarioTypeSchema.nullable().default(null),
  /** Canonical feature node id, or null for project-wide criteria. */
  featureRef: z.string().trim().max(100).nullable().default(null),
  /** Canonical Spec requirement ids (heading section ids). */
  requirementRefs: z
    .array(z.string().trim().max(200))
    .max(AC_MODEL_LIMITS.maxRequirementRefs)
    .default([]),
  details: z.array(AcBlockSchema).max(AC_MODEL_LIMITS.maxDetailsBlocks).default([]),
})
export type AcModelCriterion = z.infer<typeof AcModelCriterionSchema>

/**
 * Optional document section input: a single block or a bounded array of
 * blocks. Arrays are normalized to their first block because the canonical
 * document schema stores one block per named section.
 */
const AcDocumentSectionInputSchema = z
  .union([AcBlockSchema, z.array(AcBlockSchema).max(AC_MODEL_LIMITS.maxDocumentBlocks)])
  .transform((value) => (Array.isArray(value) ? (value[0] ?? null) : value))

export const AcModelDocumentSchema = z.object({
  scope: z.array(AcBlockSchema).max(AC_MODEL_LIMITS.maxDocumentBlocks).default([]),
  glossary: AcDocumentSectionInputSchema.nullable().default(null),
  calculationReference: AcDocumentSectionInputSchema.nullable().default(null),
  confirmedDecisions: AcDocumentSectionInputSchema.nullable().default(null),
  nonFunctional: z.array(AcBlockSchema).max(AC_MODEL_LIMITS.maxDocumentBlocks).default([]),
  definitionOfDone: z.array(AcBlockSchema).max(AC_MODEL_LIMITS.maxDocumentBlocks).default([]),
})

export const AcModelOutputSchema = z.object({
  criteria: z.array(AcModelCriterionSchema).min(1).max(AC_MODEL_LIMITS.maxCriteria),
  document: AcModelDocumentSchema.optional(),
})
export type AcModelOutput = z.infer<typeof AcModelOutputSchema>

interface ListBounds {
  depth: number
  items: number
}

function measureListItem(item: AcListItem, depth: number, bounds: ListBounds): void {
  bounds.items += 1
  bounds.depth = Math.max(bounds.depth, depth)
  for (const child of item.children) {
    measureListItem(child, depth + 1, bounds)
  }
}

/**
 * Structural bounds for the recursive rich-content blocks that the base Zod
 * schema does not limit (nesting depth, item counts, text sizes).
 */
export function validateAcBlockBounds(blocks: readonly z.infer<typeof AcBlockSchema>[]): string[] {
  const errors: string[] = []
  for (const block of blocks) {
    if (block.kind === 'list') {
      const bounds: ListBounds = { depth: 1, items: 0 }
      for (const item of block.items) {
        measureListItem(item, 1, bounds)
        if (item.text.length > AC_MODEL_LIMITS.maxBlockTextLength) {
          errors.push('List item text is too long.')
        }
      }
      if (bounds.depth > AC_MODEL_LIMITS.maxListDepth) {
        errors.push('List nesting is too deep.')
      }
      if (bounds.items > AC_MODEL_LIMITS.maxListItemsPerBlock) {
        errors.push('List has too many items.')
      }
    } else if (block.kind === 'table') {
      if (block.headers.length > AC_MODEL_LIMITS.maxTableColumns) {
        errors.push('Table has too many columns.')
      }
      if (block.rows.length > AC_MODEL_LIMITS.maxTableRows) {
        errors.push('Table has too many rows.')
      }
      if (block.rows.some((row) => row.length > block.headers.length)) {
        errors.push('Table rows exceed the header column count.')
      }
    } else if (block.kind === 'code' || block.kind === 'mermaid') {
      const text = block.kind === 'code' ? block.code : block.source
      if (text.length > AC_MODEL_LIMITS.maxCodeLength) {
        errors.push('Code block is too long.')
      }
    } else if (block.kind === 'paragraph') {
      if (block.text.length > AC_MODEL_LIMITS.maxBlockTextLength) {
        errors.push('Paragraph text is too long.')
      }
    }
  }
  return errors
}
