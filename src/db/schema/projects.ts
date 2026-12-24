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
  uuid,
} from 'drizzle-orm/pg-core'
import type { ConfirmedDiscoveryContext, DiscoveryDraft } from '../../schemas/discovery'
import type {
  AssistantWorkspaceState,
  PlanningStage,
  ProjectLifecycle,
} from '../../schemas/project'
import type { FeatureGenerationHandoff, ProjectTechStackDraft } from '../../schemas/tech-stack'
import type {
  InitialPrdHandoff,
  ProjectFeatureCanvasState,
} from '../../features/feature-canvas/domain/hierarchy-schema'
import type { ProjectWireframeState } from '../../features/wireframe/domain/wireframe-schema'
import type { WireframeDecision } from '../../features/wireframe/domain/wireframe-decision'
import { accounts } from './account'

/**
 * Canonical project entity (Specenter-owned).
 *
 * PostgreSQL is the source of truth for project identity, ownership (via the
 * application account `accounts.id`, never a Better Auth user id), metadata,
 * lifecycle, and the initial Discovery draft. Deferred workspace artifacts
 * remain in the explicitly transitional browser-local overlay until their
 * owning phases migrate them.
 *
 * `lifecycle` and `deleted_at` are distinct:
 * - `archived` is the user-visible archived state (reversible via restore).
 * - `deleted_at` is the provisional reversible deletion marker (UD04 remains
 *   unresolved; no purge job or trash UI exists).
 */
export const projects = pgTable(
  'projects',
  {
    id: text('id').primaryKey(),
    ownerId: uuid('owner_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'restrict' }),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    lifecycle: text('lifecycle').$type<ProjectLifecycle>().notNull().default('active'),
    planningStage: text('planning_stage').$type<PlanningStage>().notNull().default('idea'),
    isDraft: boolean('is_draft').notNull().default(false),
    /** Canonical Discovery draft state (initial, editable draft, and last draft). */
    discoveryDraft: jsonb('discovery_draft').$type<DiscoveryDraft | null>(),
    /** Persisted confirmed Discovery context. */
    confirmedDiscovery: jsonb('confirmed_discovery').$type<ConfirmedDiscoveryContext | null>(),
    /** Persisted Tech Stack draft including selections, baseline, and compatibility. */
    techStackDraft: jsonb('tech_stack_draft').$type<ProjectTechStackDraft | null>(),
    /** Persisted Feature Generation handoff for the current confirmed stack. */
    featureGenerationHandoff: jsonb(
      'feature_generation_handoff',
    ).$type<FeatureGenerationHandoff | null>(),
    featureCanvasState: jsonb('feature_canvas_state').$type<ProjectFeatureCanvasState>(),
    wireframeState: jsonb('wireframe_state').$type<ProjectWireframeState>(),
    /** Explicit canonical Wireframe inclusion/skip decision for Spec generation. */
    wireframeDecision: jsonb('wireframe_decision').$type<WireframeDecision>(),
    initialPrdHandoff: jsonb('initial_prd_handoff').$type<InitialPrdHandoff>(),
    /** Canonical account-owned Workspace Assistant conversations and proposals. */
    assistantState: jsonb('assistant_state').$type<AssistantWorkspaceState>(),
    /** Optimistic-concurrency revision for canonical project metadata writes. */
    revision: integer('revision').notNull().default(0),
    /** Monotonic write concurrency revision for the Discovery artifact. */
    discoveryWriteRevision: integer('discovery_write_revision').notNull().default(0),
    /** Monotonic write concurrency revision for the Tech Stack artifact + handoff. */
    techStackWriteRevision: integer('tech_stack_write_revision').notNull().default(0),
    /** Monotonic write concurrency revision for Workspace Assistant metadata. */
    assistantWriteRevision: integer('assistant_write_revision').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    check('projects_lifecycle_valid', sql`${table.lifecycle} in ('active', 'archived')`),
    check(
      'projects_planning_stage_valid',
      sql`${table.planningStage} in ('idea', 'discovery', 'tech-stack', 'features', 'workspace')`,
    ),
    check('projects_revision_valid', sql`${table.revision} >= 0`),
    check('projects_discovery_write_revision_valid', sql`${table.discoveryWriteRevision} >= 0`),
    check('projects_tech_stack_write_revision_valid', sql`${table.techStackWriteRevision} >= 0`),
    check('projects_assistant_write_revision_valid', sql`${table.assistantWriteRevision} >= 0`),
    check('projects_name_not_blank', sql`char_length(btrim(${table.name})) > 0`),
    check(
      'projects_archive_metadata_valid',
      sql`(${table.lifecycle} = 'active' AND ${table.archivedAt} is null) or (${table.lifecycle} = 'archived' AND ${table.archivedAt} is not null)`,
    ),
    index('ix_projects_owner_deleted_at').on(table.ownerId, table.deletedAt),
  ],
)
