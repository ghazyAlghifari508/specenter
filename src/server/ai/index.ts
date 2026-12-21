import '@tanstack/react-start/server-only'

/**
 * Server-only AI execution boundary (P06). The web process uses the real
 * 9Router provider through the shared structured/streaming execution layer;
 * durable operations are dispatched to the standalone pg-boss worker.
 */
export const AI_BOUNDARY_STATUS = 'active' as const

export {
  DEFAULT_AI_MODEL_ID,
  AiConfigurationError,
  normalizeNineRouterBaseUrl,
  loadNineRouterConfig,
  resolveAiModelId,
  type NineRouterConfig,
} from './config'
export {
  AI_PROVIDER_NAME,
  createNineRouterProvider,
  resolveNineRouterModel,
  type ResolvedNineRouterModel,
} from './provider'
export {
  executeStructured,
  executeStructuredStream,
  executeTextStream,
  defaultStructuredGenerator,
  defaultStructuredStreamGenerator,
  defaultTextStreamGenerator,
  type AttemptDescriptor,
  type DomainValidationResult,
  type ExecuteStructuredOptions,
  type ExecuteStructuredStreamOptions,
  type ExecuteTextStreamOptions,
  type ExecutionHooks,
  type StreamingExecutionResult,
  type StructuredExecutionResult,
  type StructuredGenerator,
  type StructuredStreamGenerator,
  type TextStreamGenerator,
} from './execution'
export {
  AI_CANCELLATION_POLL_INTERVAL_MS,
  AI_MAX_ACTIVE_OPERATIONS_PER_ACCOUNT,
  AI_MAX_TRANSIENT_INPUT_BYTES,
  AI_OPERATION_LIMITS,
  AI_WORKER_CONCURRENCY,
  resolveExecutionLimits,
  type AiExecutionLimits,
} from './operation-definitions'
export {
  beginOperationAttempt,
  claimQueuedOperation,
  countActiveOperationsForAccount,
  createPersistentExecutionHooks,
  finalizeOperationCancelled,
  finalizeOperationFailure,
  finalizeOperationSuccess,
  finishOperationAttempt,
  getOperationById,
  getOperationForAccount,
  isOperationCancellationRequested,
  isTerminalOperationStatus,
  listAttemptsForOperation,
  listOperationsForAccount,
  listUsageRecordsForOperation,
  parseStoredOperationResult,
  registerOperation,
  registerOperationWithDb,
  requestOperationCancellation,
  setOperationWorkerJobId,
  startInteractiveOperation,
  summarizeAccountUsage,
  type AccountUsageSummary,
  type AiAttemptRow,
  type AiOperationRow,
  type AiUsageRow,
  type RegisterOperationInput,
  type RegisterOperationResult,
} from './operations-store'
export {
  runInteractiveOperation,
  toPublicOperationRecord,
  type InteractiveOperationOutcome,
  type RunInteractiveOperationOptions,
} from './operation-runner'
export { resolveAiRuntime, type AiExecutionOverrides, type ResolvedAiRuntime } from './runtime'
export {
  computePersistedStackRevision,
  discoverySourceRevisions,
  parseStoredFeatureCanvas,
  parseStoredInitialPrdHandoff,
  parseStoredWireframe,
  requireCanonicalConfirmedDiscovery,
  requireDiscoveryPlanningStage,
  resolveAuthorizedAiProject,
  resolveAuthorizedSpecProject,
  resolveAuthorizedWorkspaceProject,
  sha256Fingerprint,
  techStackSourceRevisions,
  verifyDiscoverySourceFresh,
  verifyTechStackSourceFresh,
  type AuthorizedAiProjectContext,
} from './context'
export {
  assertAiOperationAccess,
  evaluateAiOperationAccess,
  loadAuthoritativeEntitlement,
  type AiAccessDecision,
  type AuthoritativeEntitlement,
  type EvaluateAiAccessInput,
  type EvaluateAiAccessOptions,
} from './access-policy'
export {
  AiOperationError,
  classifyProviderError,
  isRetryableAiError,
  safeFailureMessage,
  summarizeAiError,
  toAiFailure,
  type SafeAiErrorSummary,
} from './errors'
export { normalizeProviderUsage, hasReportedTokenUsage, type NormalizedUsage } from './usage'
export {
  startDurableTechStackRecommendationForAccount,
  startDurableTechStackRecommendationOperation,
  findRecoverableDurableOperation,
  registerAndEnqueueDurableOperation,
  type DurableEnqueue,
} from './durable-operations'
export {
  startSpecGenerationForAccount,
  startSpecGenerationOperation,
  recoverSpecGenerationOperation,
} from './spec-operations'
export {
  startAcGenerationForAccount,
  startAcGenerationOperation,
  recoverAcGenerationOperation,
} from './ac-operations'
export {
  startDesignGenerationForAccount,
  startDesignGenerationOperation,
  recoverDesignGenerationOperation,
} from './design-operations'
export {
  DESIGN_GENERATION_SYSTEM_PROMPT,
  DESIGN_SCREEN_SYSTEM_PROMPT,
  executeDesignScreensGeneration,
  resolveCanonicalDesignDirection,
  resolveDesignGenerationSource,
  type DesignGenerationSource,
} from './design-generation'
export { cancelAiOperationOperation, getAiOperationStatusOperation } from './operation-control'
export {
  AI_OPERATION_QUEUE,
  AiOperationQueuePayloadSchema,
  type AiOperationQueuePayload,
} from './worker-protocol'
export {
  createAiOperationQueuePort,
  getWebAiOperationQueuePort,
  type AiOperationQueuePort,
} from './queue'
export {
  createExecutionOwnerId,
  executionAuthorityFor,
  type ExecutionAuthority,
} from './execution-authority'
export {
  DEFAULT_AI_RELIABILITY_CONFIG,
  loadAiReliabilityConfig,
  type AiReliabilityConfig,
} from './reliability-config'
export {
  runRecoveryCycle,
  startRecoveryCoordinator,
  type RecoveryCoordinatorHandle,
  type RecoveryCycleReport,
} from './recovery'
export { getAiOperationalSummary, type AiOperationalSummary } from './recovery-store'
export {
  createAiStreamResponse,
  encodeSseEvent,
  type AiStreamRunContext,
  type CreateAiStreamResponseOptions,
} from './streaming-transport'
