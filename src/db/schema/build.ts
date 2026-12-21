import { sql } from 'drizzle-orm'
import {
  boolean,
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
  ImplementationTask,
  ProjectBuildSourceReferences,
  TaskImplementationStatus,
  TaskNodePosition,
  TaskPhase,
  TaskViewId,
  TaskViewport,
} from '../../schemas/task'
import { executionOperations } from './ai'
import { projects } from './projects'

/**
 * P10 canonical Build persistence.
 *
 * Responsibilities are deliberately separate columns:
 * - `task_artifacts`: the current Build plan (tasks + phases + display
 *   identities), implementation progress (status lives on each task), layout
 *   (map positions, viewport, active view, selection) and captured source
 *   provenance, each with its own write-concurrency revision.
 * - `task_versions`: immutable plan snapshots. Autosave never writes here; a
 *   checkpoint/restore never rewrites an existing version.
 *
 * Conversations, unaccepted assistant proposals and prototype CLI state stay
 * in the deferred browser overlay; they are not canonical Build content.
 * Foreign keys use `ON DELETE restrict` while project/version retention
 * decisions remain unresolved (UD04/UD05/UD06).
 */
export const taskArtifacts = pgTable(
  'task_artifacts',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    projectId: text('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'restrict' }),
    /** Plan revision identity used by proposals and history. */
    planRevision: text('plan_revision').notNull(),
    /** Monotonic write-concurrency revision for plan content mutations. */
    planWriteRevision: integer('plan_write_revision').notNull().default(0),
    /** Implementation progress revision identity. */
    progressRevision: text('progress_revision').notNull(),
    /** Monotonic write-concurrency revision for progress mutations. */
    progressWriteRevision: integer('progress_write_revision').notNull().default(0),
    /** Monotonic write-concurrency revision for layout mutations. */
    layoutRevision: integer('layout_revision').notNull().default(0),
    nextDisplayNumber: integer('next_display_number').notNull().default(1),
    /** Canonical plan content. Each task carries its implementation status. */
    tasks: jsonb('tasks').$type<ImplementationTask[]>().notNull(),
    phases: jsonb('phases').$type<TaskPhase[]>().notNull(),
    /** Board ordering per status (never a second source of task membership). */
    kanbanOrder: jsonb('kanban_order')
      .$type<Record<TaskImplementationStatus, string[]>>()
      .notNull(),
    /** Map node positions by stable task identity. */
    positions: jsonb('positions').$type<Record<string, TaskNodePosition>>().notNull(),
    viewport: jsonb('viewport').$type<TaskViewport>().notNull(),
    viewportInitialized: boolean('viewport_initialized').notNull().default(false),
    activeView: text('active_view').$type<TaskViewId>().notNull().default('phases'),
    selectedTaskId: text('selected_task_id'),
    /** Exact canonical upstream source provenance captured at generation. */
    sourceReferences: jsonb('source_references').$type<ProjectBuildSourceReferences>().notNull(),
    /** Source fingerprint the user acknowledged for review. Never a sync. */
    reviewAcknowledgedRevision: text('review_acknowledged_revision'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('ux_task_artifacts_project_id').on(table.projectId),
    check('task_artifacts_plan_write_revision_valid', sql`${table.planWriteRevision} >= 0`),
    check('task_artifacts_progress_write_revision_valid', sql`${table.progressWriteRevision} >= 0`),
    check('task_artifacts_layout_revision_valid', sql`${table.layoutRevision} >= 0`),
    check('task_artifacts_next_display_number_valid', sql`${table.nextDisplayNumber} >= 1`),
    check(
      'task_artifacts_active_view_valid',
      sql`${table.activeView} in ('phases', 'canvas', 'kanban')`,
    ),
  ],
)

export const taskVersions = pgTable(
  'task_versions',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    projectId: text('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'restrict' }),
    artifactId: uuid('artifact_id')
      .notNull()
      .references(() => taskArtifacts.id, { onDelete: 'restrict' }),
    /** Monotonic per-artifact version sequence (deterministic ordering). */
    sequence: integer('sequence').notNull(),
    planRevision: text('plan_revision').notNull(),
    tasks: jsonb('tasks').$type<ImplementationTask[]>().notNull(),
    phases: jsonb('phases').$type<TaskPhase[]>().notNull(),
    positions: jsonb('positions').$type<Record<string, TaskNodePosition>>().notNull(),
    /** Historical upstream provenance, never rewritten to current revisions. */
    sourceReferences: jsonb('source_references').$type<ProjectBuildSourceReferences>().notNull(),
    source: text('source').$type<'generated' | 'manual' | 'ai-assisted' | 'restored'>().notNull(),
    title: text('title').notNull(),
    /** Durable generation operation that produced this accepted version. */
    operationId: uuid('operation_id').references(() => executionOperations.id, {
      onDelete: 'restrict',
    }),
    /** Deferred Assistant proposal this checkpoint was applied from. */
    proposalId: text('proposal_id'),
    restoredFromVersionId: uuid('restored_from_version_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('ux_task_versions_artifact_sequence').on(table.artifactId, table.sequence),
    uniqueIndex('ux_task_versions_operation_id')
      .on(table.operationId)
      .where(sql`${table.operationId} is not null`),
    uniqueIndex('ux_task_versions_artifact_proposal')
      .on(table.artifactId, table.proposalId)
      .where(sql`${table.proposalId} is not null`),
    check('task_versions_sequence_valid', sql`${table.sequence} >= 1`),
    check(
      'task_versions_source_valid',
      sql`${table.source} in ('generated', 'manual', 'ai-assisted', 'restored')`,
    ),
    index('ix_task_versions_project_created').on(table.projectId, table.createdAt),
  ],
)
