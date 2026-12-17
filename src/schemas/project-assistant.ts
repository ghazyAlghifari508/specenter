import { z } from 'zod'
import { CriterionConditionSchema } from './ac'
import { SelectedPrdContextSchema } from './prd'

export const ProjectAssistantArtifactTargetSchema = z.enum(['prd', 'ac', 'design', 'tasks'])
export type ProjectAssistantArtifactTarget = z.infer<typeof ProjectAssistantArtifactTargetSchema>

export const SelectedDesignContextSchema = z.object({
  projectId: z.string().min(1),
  artifactId: z.string().min(1),
  versionId: z.string().min(1),
  sourceRevision: z.string().min(1),
  screenId: z.string().min(1),
  screenName: z.string().min(1),
  scope: z.enum(['frame', 'element']),
  elementId: z.string().nullable().optional(),
  elementKind: z.string().nullable().optional(),
  elementLabel: z.string().nullable().optional(),
  elementPath: z.array(z.number().int().min(0)).optional(),
  elementTag: z.string().nullable().optional(),
  elementSignature: z.string().nullable().optional(),
})
export type SelectedDesignContext = z.infer<typeof SelectedDesignContextSchema>

export const SelectedProjectAssistantContextSchema = z.discriminatedUnion('target', [
  z.object({ target: z.literal('design'), context: SelectedDesignContextSchema }),
  z.object({ target: z.literal('prd'), context: SelectedPrdContextSchema }),
  z.object({
    target: z.literal('ac'),
    context: z.object({
      projectId: z.string().min(1),
      artifactId: z.string().min(1),
      criterionId: z.string().nullable(),
      moduleTitle: z.string().min(1),
      title: z.string().min(1),
      givenText: z.string(),
      whenText: z.string(),
      thenText: z.string(),
      additionalConditions: z.array(CriterionConditionSchema),
      featureId: z.string().nullable(),
      sourceRequirementIds: z.array(z.string()),
      baseRevision: z.string().min(1),
    }),
  }),
  z.object({
    target: z.literal('tasks'),
    context: z.object({
      projectId: z.string().min(1),
      selectedTaskIds: z.array(z.string().min(1)),
    }),
  }),
])
export type SelectedProjectAssistantContext = z.infer<typeof SelectedProjectAssistantContextSchema>

/**
 * Structured metadata for messages tied to one artifact generation operation.
 *
 * `kind` distinguishes the user-facing generation request, the assistant's
 * preparation response, the assistant's completion response, and the artifact
 * result card. The artifact result additionally binds the card to the project
 * and the committed artifact revision it represents.
 */
const ProjectAssistantGenerationBaseShape = {
  operationId: z.string().min(1),
  target: ProjectAssistantArtifactTargetSchema,
  sourceRevision: z.string().min(1).optional(),
}

export const ProjectAssistantGenerationMetadataSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('request'),
    ...ProjectAssistantGenerationBaseShape,
  }),
  z.object({
    kind: z.literal('preparation'),
    ...ProjectAssistantGenerationBaseShape,
  }),
  z.object({
    kind: z.literal('completion'),
    ...ProjectAssistantGenerationBaseShape,
    artifactRevision: z.string().min(1),
  }),
  z.object({
    kind: z.literal('artifact'),
    ...ProjectAssistantGenerationBaseShape,
    projectId: z.string().min(1),
    artifactRevision: z.string().min(1),
  }),
])
export type ProjectAssistantGenerationMetadata = z.infer<
  typeof ProjectAssistantGenerationMetadataSchema
>
export type ProjectAssistantGenerationMessageKind = ProjectAssistantGenerationMetadata['kind']

export const ProjectAssistantMessageSchema = z.object({
  id: z.string().min(1),
  role: z.enum(['user', 'assistant']),
  content: z.string(),
  createdAt: z.string(),
  target: ProjectAssistantArtifactTargetSchema.optional(),
  requestId: z.string().optional(),
  proposalId: z.string().nullable().optional(),
  context: SelectedProjectAssistantContextSchema.nullable().optional(),
  contextLabel: z.string().optional(),
  limited: z.boolean().optional(),
  /** Structured generation conversation metadata (request, responses, card). */
  generation: ProjectAssistantGenerationMetadataSchema.optional(),
  /**
   * Legacy generation activity metadata kept so previously persisted
   * conversations still parse. New messages use `generation` instead.
   */
  generationOperationId: z.string().optional(),
  generationPhase: z.enum(['start', 'complete']).optional(),
})
export type ProjectAssistantMessage = z.infer<typeof ProjectAssistantMessageSchema>

export const ProjectAssistantConversationSchema = z.object({
  id: z.string().min(1),
  projectId: z.string().min(1),
  title: z.string().min(1),
  originTarget: ProjectAssistantArtifactTargetSchema.optional(),
  messages: z.array(ProjectAssistantMessageSchema),
  createdAt: z.string(),
  updatedAt: z.string(),
})
export type ProjectAssistantConversation = z.infer<typeof ProjectAssistantConversationSchema>

export const ProjectAssistantStateSchema = z.object({
  projectId: z.string().min(1),
  conversations: z.array(ProjectAssistantConversationSchema),
  activeConversationId: z.string().min(1),
})
export type ProjectAssistantState = z.infer<typeof ProjectAssistantStateSchema>
