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
import type {
  DesignLayoutState,
  DesignScreen,
  ProjectDesignDirection,
  ProjectDesignSourceReferences,
} from '../../schemas/design'
import { executionOperations } from './ai'
import { projects } from './projects'

/**
 * P09 canonical Design persistence.
 *
 * Responsibilities are deliberately separate rows/columns:
 * - `design_directions`: the project's current selected or deterministic
 *   direction used by the next generation (one per project).
 * - `design_artifacts`: the current Design content (screens + direction +
 *   provenance) with independent content and layout write revisions. Layout is
 *   a separate JSONB column so a frame move can never rewrite screen HTML.
 * - `design_versions`: immutable historical content snapshots with their own
 *   direction and exact source provenance. Autosave never writes here.
 *
 * Foreign keys use `ON DELETE restrict` while project/version retention
 * decisions remain unresolved (UD04/UD05/UD06).
 */

export const designDirections = pgTable(
  'design_directions',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    projectId: text('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'restrict' }),
    direction: jsonb('direction').$type<ProjectDesignDirection>().notNull(),
    /** Semantic content revision of the direction. */
    revision: text('revision').notNull(),
    /** Monotonic write-concurrency revision for direction mutations. */
    writeRevision: integer('write_revision').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('ux_design_directions_project_id').on(table.projectId),
    check('design_directions_write_revision_valid', sql`${table.writeRevision} >= 0`),
  ],
)

export const designArtifacts = pgTable(
  'design_artifacts',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    projectId: text('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'restrict' }),
    /** Current content version identity (advances on every content change). */
    versionId: text('version_id').notNull(),
    /** Semantic digest of the current screen content. */
    contentRevision: text('content_revision').notNull(),
    /** Monotonic content write-concurrency revision. */
    writeRevision: integer('write_revision').notNull().default(0),
    /** Monotonic layout write-concurrency revision (independent of content). */
    layoutRevision: integer('layout_revision').notNull().default(0),
    /** Direction used by the current content (historical snapshot). */
    designDirection: jsonb('design_direction').$type<ProjectDesignDirection>().notNull(),
    sourceReferences: jsonb('source_references')
      .$type<ProjectDesignSourceReferences>()
      .notNull(),
    /** Canonical content screens. Layout fields are stored separately. */
    screens: jsonb('screens').$type<DesignScreen[]>().notNull(),
    /** Frame positions, preferred devices, canvas viewport and selection. */
    layout: jsonb('layout').$type<DesignLayoutState>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('ux_design_artifacts_project_id').on(table.projectId),
    check('design_artifacts_write_revision_valid', sql`${table.writeRevision} >= 0`),
    check('design_artifacts_layout_revision_valid', sql`${table.layoutRevision} >= 0`),
  ],
)

export const designVersions = pgTable(
  'design_versions',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    projectId: text('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'restrict' }),
    artifactId: uuid('artifact_id')
      .notNull()
      .references(() => designArtifacts.id, { onDelete: 'restrict' }),
    /** Monotonic per-artifact version sequence (deterministic ordering). */
    sequence: integer('sequence').notNull(),
    versionId: text('version_id').notNull(),
    contentRevision: text('content_revision').notNull(),
    screens: jsonb('screens').$type<DesignScreen[]>().notNull(),
    designDirection: jsonb('design_direction').$type<ProjectDesignDirection>().notNull(),
    sourceReferences: jsonb('source_references')
      .$type<ProjectDesignSourceReferences>()
      .notNull(),
    source: text('source').$type<'generated' | 'manual' | 'ai-assisted' | 'restored'>().notNull(),
    title: text('title').notNull(),
    restoredFromVersionId: uuid('restored_from_version_id'),
    /** Durable generation operation that produced this accepted version. */
    operationId: uuid('operation_id').references(() => executionOperations.id, {
      onDelete: 'restrict',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('ux_design_versions_artifact_sequence').on(table.artifactId, table.sequence),
    uniqueIndex('ux_design_versions_operation_id')
      .on(table.operationId)
      .where(sql`${table.operationId} is not null`),
    check('design_versions_sequence_valid', sql`${table.sequence} >= 1`),
    check(
      'design_versions_source_valid',
      sql`${table.source} in ('generated', 'manual', 'ai-assisted', 'restored')`,
    ),
    index('ix_design_versions_project_created').on(table.projectId, table.createdAt),
  ],
)
