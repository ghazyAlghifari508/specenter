import { sql } from 'drizzle-orm'
import {
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'
import type { AcGeneratedDocument, AcWorkspaceSource, AcceptanceCriterion } from '../../schemas/ac'
import type { PrdJsonNode, PrdSectionMapping, PrdVersionSource } from '../../schemas/prd'
import type { ProjectAcceptanceCriterionPreview, ProjectMainPreview } from '../../schemas/project'
import { executionOperations } from './ai'
import { projects } from './projects'

/**
 * P08 canonical Spec and Acceptance Criteria persistence.
 *
 * Two responsibilities are kept apart:
 * - the current editable document (one row per project) with an integer write
 *   revision for optimistic concurrency and a semantic revision digest;
 * - immutable historical versions (independently addressable rows) that are
 *   never rewritten by autosave, checkpoint or restoration.
 *
 * Conversation/proposal state remains a deferred assistant responsibility in
 * the transitional browser overlay until the workspace assistant migrates.
 * Foreign keys use `ON DELETE restrict` while account/project retention
 * policies remain unresolved (UD04/UD06).
 */

export const prdDocuments = pgTable(
  'prd_documents',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    projectId: text('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'restrict' }),
    /** Content identity of the current document (semantic revision digest). */
    documentRevision: text('document_revision').notNull(),
    /** Revision of the last meaningful requirement change. */
    meaningfulRevision: text('meaningful_revision').notNull(),
    /** Monotonic write-concurrency revision for document mutations. */
    writeRevision: integer('write_revision').notNull().default(0),
    content: jsonb('content').$type<PrdJsonNode>().notNull(),
    sectionMappings: jsonb('section_mappings').$type<PrdSectionMapping[]>().notNull(),
    /** Upstream context revision the user explicitly acknowledged. */
    acknowledgedContextRevision: text('acknowledged_context_revision'),
    sourceDiscoveryRevision: text('source_discovery_revision').notNull(),
    sourceStackRevision: text('source_stack_revision').notNull(),
    sourceFeatureRevision: text('source_feature_revision').notNull(),
    /** Derived library preview, computed from content on every canonical write. */
    mainPreview: jsonb('main_preview').$type<ProjectMainPreview>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('ux_prd_documents_project_id').on(table.projectId),
    check('prd_documents_write_revision_valid', sql`${table.writeRevision} >= 0`),
  ],
)

export const prdVersions = pgTable(
  'prd_versions',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    projectId: text('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'restrict' }),
    documentId: uuid('document_id')
      .notNull()
      .references(() => prdDocuments.id, { onDelete: 'restrict' }),
    /** Monotonic per-document version sequence (deterministic ordering). */
    sequence: integer('sequence').notNull(),
    revision: text('revision').notNull(),
    meaningfulRevision: text('meaningful_revision').notNull(),
    content: jsonb('content').$type<PrdJsonNode>().notNull(),
    sectionMappings: jsonb('section_mappings').$type<PrdSectionMapping[]>().notNull(),
    source: text('source').$type<PrdVersionSource>().notNull(),
    title: text('title').notNull(),
    restoredFromVersionId: uuid('restored_from_version_id'),
    /** Durable generation operation that produced this accepted version. */
    operationId: uuid('operation_id').references(() => executionOperations.id, {
      onDelete: 'restrict',
    }),
    sourceDiscoveryRevision: text('source_discovery_revision'),
    sourceStackRevision: text('source_stack_revision'),
    sourceFeatureRevision: text('source_feature_revision'),
    acknowledgedContextRevision: text('acknowledged_context_revision'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('ux_prd_versions_document_sequence').on(table.documentId, table.sequence),
    uniqueIndex('ux_prd_versions_operation_id')
      .on(table.operationId)
      .where(sql`${table.operationId} is not null`),
    check('prd_versions_sequence_valid', sql`${table.sequence} >= 1`),
    check(
      'prd_versions_source_valid',
      sql`${table.source} in ('generated', 'manual', 'ai-assisted', 'restored')`,
    ),
    index('ix_prd_versions_project_created').on(table.projectId, table.createdAt),
  ],
)

export const acDocuments = pgTable(
  'ac_documents',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    projectId: text('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'restrict' }),
    /** Semantic criteria digest of the current artifact. */
    revision: text('revision').notNull(),
    /** Monotonic write-concurrency revision for AC mutations. */
    writeRevision: integer('write_revision').notNull().default(0),
    criteria: jsonb('criteria').$type<AcceptanceCriterion[]>().notNull(),
    document: jsonb('document').$type<AcGeneratedDocument | null>(),
    source: jsonb('source').$type<AcWorkspaceSource | null>(),
    nextDisplayNumber: integer('next_display_number').notNull().default(1),
    partialGeneration: jsonb('partial_generation').$type<{
      generatedModuleTitles: string[]
      missingModuleTitles: string[]
    } | null>(),
    /** Canonical Spec revisions this AC artifact was generated from. */
    sourcePrdRevision: text('source_prd_revision'),
    sourceMeaningfulPrdRevision: text('source_meaningful_prd_revision'),
    sourceFeatureRevision: text('source_feature_revision'),
    /** Spec meaningful revision the user explicitly acknowledged. */
    acknowledgedPrdRevision: text('acknowledged_prd_revision'),
    affectedRequirementIds: jsonb('affected_requirement_ids')
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    /** Per-requirement Spec digests captured at generation, for drift detection. */
    sourceRequirementDigests: jsonb('source_requirement_digests')
      .$type<Record<string, string>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    /** Derived library preview, computed from criteria on every canonical write. */
    acceptancePreview: jsonb(
      'acceptance_preview',
    ).$type<ProjectAcceptanceCriterionPreview | null>(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('ux_ac_documents_project_id').on(table.projectId),
    check('ac_documents_write_revision_valid', sql`${table.writeRevision} >= 0`),
    check('ac_documents_next_display_number_valid', sql`${table.nextDisplayNumber} >= 1`),
  ],
)

export const acVersions = pgTable(
  'ac_versions',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    projectId: text('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'restrict' }),
    acDocumentId: uuid('ac_document_id')
      .notNull()
      .references(() => acDocuments.id, { onDelete: 'restrict' }),
    sequence: integer('sequence').notNull(),
    revision: text('revision').notNull(),
    criteria: jsonb('criteria').$type<AcceptanceCriterion[]>().notNull(),
    document: jsonb('document').$type<AcGeneratedDocument | null>(),
    source: text('source').$type<PrdVersionSource>().notNull(),
    title: text('title').notNull(),
    sourcePrdRevision: text('source_prd_revision'),
    sourceMeaningfulPrdRevision: text('source_meaningful_prd_revision'),
    sourceFeatureRevision: text('source_feature_revision'),
    nextDisplayNumber: integer('next_display_number'),
    restoredFromVersionId: uuid('restored_from_version_id'),
    /** Durable generation operation that produced this accepted version. */
    operationId: uuid('operation_id').references(() => executionOperations.id, {
      onDelete: 'restrict',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('ux_ac_versions_document_sequence').on(table.acDocumentId, table.sequence),
    uniqueIndex('ux_ac_versions_operation_id')
      .on(table.operationId)
      .where(sql`${table.operationId} is not null`),
    check('ac_versions_sequence_valid', sql`${table.sequence} >= 1`),
    check(
      'ac_versions_source_valid',
      sql`${table.source} in ('generated', 'manual', 'ai-assisted', 'restored')`,
    ),
    index('ix_ac_versions_project_created').on(table.projectId, table.createdAt),
  ],
)
