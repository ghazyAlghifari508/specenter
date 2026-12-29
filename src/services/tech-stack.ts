import type { ConfirmedDiscoveryContext } from '@/schemas/discovery'
import type { ProjectPlatform } from '@/schemas/project'
import type {
  ArchitectureMode,
  CompatibilityResult,
  FeatureGenerationHandoff,
  ProjectTechStackDraft,
  StackSelectionItem,
  TechStackBaseline,
} from '@/schemas/tech-stack'

export type TechStackRecommendOutcome =
  | 'complete'
  | 'partial'
  | 'failed'
  | 'network-interrupted'
  | 'insufficient-usage'

export type FeatureGenerationOutcome =
  | 'ready'
  | 'failed'
  | 'network-interrupted'
  | 'insufficient-usage'

export class TechStackOperationError extends Error {
  readonly code: 'failed' | 'network-interrupted' | 'insufficient-usage' | 'cancelled'

  constructor(
    code: 'failed' | 'network-interrupted' | 'insufficient-usage' | 'cancelled',
    message: string,
  ) {
    super(message)
    this.name = 'TechStackOperationError'
    this.code = code
  }
}

export interface RecommendStackRequest {
  projectId: string
  projectName: string
  confirmedDiscovery: ConfirmedDiscoveryContext
  platform?: ProjectPlatform
  architectureMode?: ArchitectureMode
  existingSelections?: readonly StackSelectionItem[]
  signal?: AbortSignal
  delayMs?: number
  outcome?: TechStackRecommendOutcome
}

export interface RetryCategoryRecommendationRequest {
  projectId: string
  projectName: string
  confirmedDiscovery: ConfirmedDiscoveryContext
  categoryId: string
  platform?: ProjectPlatform
  architectureMode?: ArchitectureMode
  signal?: AbortSignal
  delayMs?: number
}

export interface CheckCompatibilityRequest {
  draft: ProjectTechStackDraft
  signal?: AbortSignal
  delayMs?: number
}

export interface GenerateFeaturesRequest {
  projectId: string
  projectName: string
  confirmedDiscovery: ConfirmedDiscoveryContext
  draft: ProjectTechStackDraft
  operationId: string
  platform?: ProjectPlatform
  expectedStackWriteRevision?: number
  onStatus?: (status: 'queued' | 'running' | 'cancellation_requested', operationId: string) => void
  signal?: AbortSignal
  delayMs?: number
  outcome?: FeatureGenerationOutcome
}

export interface TechStackService {
  recommendStack: (request: RecommendStackRequest) => Promise<TechStackBaseline>
  retryCategoryRecommendation: (
    request: RetryCategoryRecommendationRequest,
  ) => Promise<StackSelectionItem>
  checkCompatibility: (request: CheckCompatibilityRequest) => Promise<CompatibilityResult>
  generateFeatures: (request: GenerateFeaturesRequest) => Promise<FeatureGenerationHandoff>
}
