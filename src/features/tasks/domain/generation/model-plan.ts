import { z } from 'zod'
import { TaskPrioritySchema } from '@/schemas/task'

/**
 * Bounded model-facing Build plan contract.
 *
 * The model only supplies logical planning content with temporary keys. It
 * never supplies canonical task/phase identities, display numbers, project
 * identity, operation identity, revisions, timestamps, implementation status,
 * progress metadata or layout; those are constructed by the server.
 */

/** An assistant revision returns the whole plan, so it may be as large as one. */
export const BUILD_MAX_MODEL_PHASES = 24
export const BUILD_MAX_MODEL_TASKS = 200
export const BUILD_MAX_TASK_DEPENDENCIES = 8
export const BUILD_MAX_TASK_REFERENCES = 40
export const BUILD_MAX_SCOPE_ITEMS = 12
export const BUILD_MAX_TEXT_CHARS = 2_000
export const BUILD_MAX_SHORT_TEXT_CHARS = 500
export const BUILD_MAX_ARTIFACT_BYTES = 2_000_000

export const BuildModelPhaseSchema = z.object({
  key: z.string().trim().min(1).max(80),
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(1_000).optional(),
})
export type BuildModelPhase = z.infer<typeof BuildModelPhaseSchema>

export const BuildModelTaskSchema = z.object({
  key: z.string().trim().min(1).max(100),
  phaseKey: z.string().trim().min(1).max(80),
  title: z.string().trim().min(3).max(200),
  objective: z.string().trim().min(10).max(BUILD_MAX_TEXT_CHARS),
  implementationScope: z
    .array(z.string().trim().min(1).max(BUILD_MAX_SHORT_TEXT_CHARS))
    .min(1)
    .max(BUILD_MAX_SCOPE_ITEMS),
  verificationRequirements: z
    .array(z.string().trim().min(1).max(BUILD_MAX_SHORT_TEXT_CHARS))
    .min(1)
    .max(BUILD_MAX_SCOPE_ITEMS),
  priority: TaskPrioritySchema.optional(),
  featureIds: z.array(z.string().min(1).max(200)).max(BUILD_MAX_TASK_REFERENCES).default([]),
  subfeatureIds: z.array(z.string().min(1).max(200)).max(BUILD_MAX_TASK_REFERENCES).default([]),
  requirementIds: z.array(z.string().min(1).max(200)).max(BUILD_MAX_TASK_REFERENCES).default([]),
  criterionIds: z.array(z.string().min(1).max(200)).max(BUILD_MAX_TASK_REFERENCES).default([]),
  designScreenIds: z.array(z.string().min(1).max(200)).max(BUILD_MAX_TASK_REFERENCES).default([]),
  dependsOn: z.array(z.string().min(1).max(100)).max(BUILD_MAX_TASK_DEPENDENCIES).default([]),
})
export type BuildModelTask = z.infer<typeof BuildModelTaskSchema>

export const BuildModelPlanSchema = z.object({
  summary: z.string().trim().min(1).max(BUILD_MAX_TEXT_CHARS),
  phases: z.array(BuildModelPhaseSchema).min(1).max(BUILD_MAX_MODEL_PHASES),
  tasks: z.array(BuildModelTaskSchema).min(1).max(BUILD_MAX_MODEL_TASKS),
})
export type BuildModelPlan = z.infer<typeof BuildModelPlanSchema>

/** A revision of a saved plan: only what changes, so it does not grow with the plan. */
export const BuildModelRevisionSchema = z.object({
  tasks: z.array(BuildModelTaskSchema).max(BUILD_MAX_MODEL_TASKS).default([]),
  removeTaskIds: z.array(z.string().min(1).max(100)).max(BUILD_MAX_MODEL_TASKS).default([]),
})
export type BuildModelRevision = z.infer<typeof BuildModelRevisionSchema>
