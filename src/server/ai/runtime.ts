import '@tanstack/react-start/server-only'
import type { LanguageModel } from 'ai'
import { AiConfigurationError } from './config'
import { AiOperationError } from './errors'
import type { StructuredGenerator, StructuredStreamGenerator } from './execution'
import type { AiExecutionLimits } from './operation-definitions'
import { AI_PROVIDER_NAME, resolveNineRouterModel } from './provider'

/**
 * Optional test/dependency overrides for deterministic execution tests.
 * Production server transport passes no overrides and always resolves the
 * trusted server-configured 9Router model.
 */
export interface AiExecutionOverrides {
  model?: LanguageModel | null
  modelId?: string
  provider?: string
  structuredGenerator?: StructuredGenerator
  structuredStreamGenerator?: StructuredStreamGenerator
  limits?: Partial<AiExecutionLimits>
}

export interface ResolvedAiRuntime {
  model: LanguageModel | null
  modelId: string
  provider: string
}

export function resolveAiRuntime(overrides: AiExecutionOverrides = {}): ResolvedAiRuntime {
  const hasInjectedExecution =
    overrides.model !== undefined ||
    overrides.structuredGenerator !== undefined ||
    overrides.structuredStreamGenerator !== undefined

  if (hasInjectedExecution) {
    return {
      model: overrides.model ?? null,
      modelId: overrides.modelId ?? 'test-model',
      provider: overrides.provider ?? AI_PROVIDER_NAME,
    }
  }

  try {
    const resolved = resolveNineRouterModel()
    return {
      model: resolved.model,
      modelId: overrides.modelId ?? resolved.config.modelId,
      provider: overrides.provider ?? AI_PROVIDER_NAME,
    }
  } catch (error) {
    if (error instanceof AiConfigurationError) {
      throw new AiOperationError('configuration', error.message, { retryable: false })
    }
    throw error
  }
}
