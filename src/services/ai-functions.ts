// Server-only implementations are imported dynamically inside handlers, matching
// `project-functions.ts`. A static import would pull `src/server/**` into the
// client bundle, which `vite.config.ts` importProtection rejects.
import { createServerFn } from '@tanstack/react-start'
import type {
  AnalyzeIdeaAiResult,
  CancelAiOperationResult,
  GenerateAdaptiveQuestionsAiResult,
  GenerateFollowUpQuestionsAiResult,
  GetAiOperationStatusResult,
  RecommendAllDiscoveryAnswersAiResult,
  RecommendDiscoveryAnswerAiResult,
  RecommendTechStackAiResult,
  RetryTechStackCategoryAiResult,
  StartDurableTechStackRecommendationResult,
} from '@/schemas/ai'

/**
 * Client-callable AI operation transport. Every handler dynamically imports
 * the server-only implementation and forwards the active request so session
 * authentication and request cancellation use the real request boundary.
 * Accepted inputs are operation-specific strict schemas validated server-side.
 */

export const analyzeIdeaAiFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<AnalyzeIdeaAiResult> => {
    const [{ analyzeIdeaOperation }, { getRequest }] = await Promise.all([
      import('@/server/ai/discovery-operations'),
      import('@tanstack/react-start/server'),
    ])
    return analyzeIdeaOperation(data, getRequest())
  })

export const generateAdaptiveQuestionsAiFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<GenerateAdaptiveQuestionsAiResult> => {
    const [{ generateAdaptiveQuestionsOperation }, { getRequest }] = await Promise.all([
      import('@/server/ai/discovery-operations'),
      import('@tanstack/react-start/server'),
    ])
    return generateAdaptiveQuestionsOperation(data, getRequest())
  })

export const generateFollowUpQuestionsAiFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<GenerateFollowUpQuestionsAiResult> => {
    const [{ generateFollowUpQuestionsOperation }, { getRequest }] = await Promise.all([
      import('@/server/ai/discovery-operations'),
      import('@tanstack/react-start/server'),
    ])
    return generateFollowUpQuestionsOperation(data, getRequest())
  })

export const recommendDiscoveryAnswerAiFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<RecommendDiscoveryAnswerAiResult> => {
    const [{ recommendDiscoveryAnswerOperation }, { getRequest }] = await Promise.all([
      import('@/server/ai/discovery-operations'),
      import('@tanstack/react-start/server'),
    ])
    return recommendDiscoveryAnswerOperation(data, getRequest())
  })

export const recommendAllDiscoveryAnswersAiFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<RecommendAllDiscoveryAnswersAiResult> => {
    const [{ recommendAllDiscoveryAnswersOperation }, { getRequest }] = await Promise.all([
      import('@/server/ai/discovery-operations'),
      import('@tanstack/react-start/server'),
    ])
    return recommendAllDiscoveryAnswersOperation(data, getRequest())
  })

export const recommendTechStackAiFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<RecommendTechStackAiResult> => {
    const [{ recommendTechStackOperation }, { getRequest }] = await Promise.all([
      import('@/server/ai/tech-stack-operations'),
      import('@tanstack/react-start/server'),
    ])
    return recommendTechStackOperation(data, getRequest())
  })

export const retryTechStackCategoryAiFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<RetryTechStackCategoryAiResult> => {
    const [{ retryTechStackCategoryOperation }, { getRequest }] = await Promise.all([
      import('@/server/ai/tech-stack-operations'),
      import('@tanstack/react-start/server'),
    ])
    return retryTechStackCategoryOperation(data, getRequest())
  })

export const getAiOperationStatusFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<GetAiOperationStatusResult> => {
    const [{ getAiOperationStatusOperation }, { getRequest }] = await Promise.all([
      import('@/server/ai/operation-control'),
      import('@tanstack/react-start/server'),
    ])
    return getAiOperationStatusOperation(data, getRequest())
  })

export const cancelAiOperationFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<CancelAiOperationResult> => {
    const [{ cancelAiOperationOperation }, { getRequest }] = await Promise.all([
      import('@/server/ai/operation-control'),
      import('@tanstack/react-start/server'),
    ])
    return cancelAiOperationOperation(data, getRequest())
  })

export const startDurableTechStackRecommendationFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<StartDurableTechStackRecommendationResult> => {
    const [{ startDurableTechStackRecommendationOperation }, { getRequest }] = await Promise.all([
      import('@/server/ai/durable-operations'),
      import('@tanstack/react-start/server'),
    ])
    return startDurableTechStackRecommendationOperation(data, getRequest())
  })

export const startFeatureGenerationFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<StartDurableTechStackRecommendationResult> => {
    const [{ startFeatureGenerationOperation }, { getRequest }] = await Promise.all([
      import('@/server/ai/durable-operations'),
      import('@tanstack/react-start/server'),
    ])
    return startFeatureGenerationOperation(data, getRequest())
  })

export const recoverFeatureGenerationFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }) => {
    const [{ recoverFeatureGenerationOperation }, { getRequest }] = await Promise.all([
      import('@/server/ai/durable-operations'),
      import('@tanstack/react-start/server'),
    ])
    return recoverFeatureGenerationOperation(data, getRequest())
  })

export const startSpecGenerationFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<StartDurableTechStackRecommendationResult> => {
    const [{ startSpecGenerationOperation }, { getRequest }] = await Promise.all([
      import('@/server/ai/spec-operations'),
      import('@tanstack/react-start/server'),
    ])
    return startSpecGenerationOperation(data, getRequest())
  })

export const recoverSpecGenerationFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }) => {
    const [{ recoverSpecGenerationOperation }, { getRequest }] = await Promise.all([
      import('@/server/ai/spec-operations'),
      import('@tanstack/react-start/server'),
    ])
    return recoverSpecGenerationOperation(data, getRequest())
  })

export const startAcGenerationFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<StartDurableTechStackRecommendationResult> => {
    const [{ startAcGenerationOperation }, { getRequest }] = await Promise.all([
      import('@/server/ai/ac-operations'),
      import('@tanstack/react-start/server'),
    ])
    return startAcGenerationOperation(data, getRequest())
  })

export const recoverAcGenerationFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }) => {
    const [{ recoverAcGenerationOperation }, { getRequest }] = await Promise.all([
      import('@/server/ai/ac-operations'),
      import('@tanstack/react-start/server'),
    ])
    return recoverAcGenerationOperation(data, getRequest())
  })

export const startDesignGenerationFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<StartDurableTechStackRecommendationResult> => {
    const [{ startDesignGenerationOperation }, { getRequest }] = await Promise.all([
      import('@/server/ai/design-operations'),
      import('@tanstack/react-start/server'),
    ])
    return startDesignGenerationOperation(data, getRequest())
  })

export const recoverDesignGenerationFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }) => {
    const [{ recoverDesignGenerationOperation }, { getRequest }] = await Promise.all([
      import('@/server/ai/design-operations'),
      import('@tanstack/react-start/server'),
    ])
    return recoverDesignGenerationOperation(data, getRequest())
  })

export const startBuildGenerationFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<StartDurableTechStackRecommendationResult> => {
    const [{ startBuildGenerationOperation }, { getRequest }] = await Promise.all([
      import('@/server/ai/build-operations'),
      import('@tanstack/react-start/server'),
    ])
    return startBuildGenerationOperation(data, getRequest())
  })

export const generateWireframeStructureFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }) => {
    const [{ generateWireframeStructureOperation }, { getRequest }] = await Promise.all([
      import('@/server/ai/wireframe-generation'),
      import('@tanstack/react-start/server'),
    ])
    return generateWireframeStructureOperation(data, getRequest())
  })

export const assistWorkspaceFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }) => {
    const [{ assistWorkspaceOperation }, { getRequest }] = await Promise.all([
      import('@/server/ai/workspace-assistant'),
      import('@tanstack/react-start/server'),
    ])
    return assistWorkspaceOperation(data, getRequest())
  })

export const recoverBuildGenerationFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }) => {
    const [{ recoverBuildGenerationOperation }, { getRequest }] = await Promise.all([
      import('@/server/ai/build-operations'),
      import('@tanstack/react-start/server'),
    ])
    return recoverBuildGenerationOperation(data, getRequest())
  })
