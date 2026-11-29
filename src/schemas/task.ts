import { z } from 'zod'

export const TaskImplementationStatusSchema = z.enum(['To do', 'In progress', 'In review', 'Done'])
export type TaskImplementationStatus = z.infer<typeof TaskImplementationStatusSchema>

export const TaskSeedSchema = z.object({
  id: z.string().min(1),
  displayId: z.string().min(1),
  title: z.string().min(1),
  description: z.string(),
  groupId: z.string().min(1),
  featureIds: z.array(z.string()),
  sourceRequirementIds: z.array(z.string()),
  sourceCriterionIds: z.array(z.string()),
  prerequisiteTaskIds: z.array(z.string()),
  status: TaskImplementationStatusSchema.default('To do'),
})
export type TaskSeed = z.infer<typeof TaskSeedSchema>

export const TaskGenerationResultSchema = z.object({
  operationId: z.string().min(1),
  projectId: z.string().min(1),
  sourcePrdRevision: z.string().min(1),
  sourceAcRevision: z.string().min(1),
  sourceFeatureRevision: z.string(),
  sourceStackRevision: z.string(),
  tasks: z.array(TaskSeedSchema),
  generatedAt: z.string(),
})
export type TaskGenerationResult = z.infer<typeof TaskGenerationResultSchema>
