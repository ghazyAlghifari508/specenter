import type { DiscoveryDraft } from '@/schemas/discovery'
import type {
  InitialPrdHandoff,
  ProjectFeatureCanvasState,
} from '@/features/feature-canvas/domain/hierarchy-schema'
import type { AcWorkspaceState } from '@/schemas/ac'
import type { AcceptanceCriteriaGenerationResult, ProjectPrdWorkspaceState } from '@/schemas/prd'
import type { CanonicalProjectRecord, PlanningStage, ProjectRecord } from '@/schemas/project'
import type { FeatureGenerationHandoff, ProjectTechStackDraft } from '@/schemas/tech-stack'
import type { TaskGenerationResult, TaskWorkspaceState } from '@/schemas/task'
import type { ProjectAssistantState } from '@/schemas/project-assistant'
import type { ProjectDesignArtifact } from '@/schemas/design'
import type {
  ApplyBuildProposalInput,
  BuildPlanMutationInput,
  BuildProgressMutationInput,
  CreateBuildVersionInput,
  RestoreBuildVersionInput,
  SaveBuildLayoutInput,
} from '@/schemas/build'

import type {
  ProjectWireframeState,
  WireframeCanvasState,
} from '@/features/wireframe/domain/wireframe-schema'

export type ProjectFailureReason =
  | 'session'
  | 'restricted'
  | 'invalid'
  | 'not-found'
  | 'archived'
  | 'planning-locked'
  | 'invalid-transition'
  | 'stale'
  | 'conflict'
  | 'project-limit'
  | 'unavailable'

export type ProjectOperationFailure = {
  ok: false
  reason: ProjectFailureReason
  /** Safe diagnostic detail (for example the drifted Spec source fields). */
  detail?: string
}
export type ListProjectsResult =
  | { ok: true; projects: CanonicalProjectRecord[] }
  | ProjectOperationFailure
export type GetProjectResult =
  | { ok: true; project: CanonicalProjectRecord }
  | ProjectOperationFailure
export type ProjectRecordResult =
  | { ok: true; project: CanonicalProjectRecord }
  | ProjectOperationFailure
export type DeleteProjectResult = { ok: true; deletedId: string } | ProjectOperationFailure

export type ProjectAssistantWorkspaceUpdate =
  | { target: 'prd'; state: ProjectPrdWorkspaceState }
  | { target: 'ac'; state: AcWorkspaceState }
  | { target: 'design'; state: ProjectDesignArtifact }
  | { target: 'tasks'; state: TaskWorkspaceState }

export interface SaveProjectAssistantStateRequest {
  ownerId: string
  projectId: string
  projectAssistantState: ProjectAssistantState
  workspaceUpdate?: ProjectAssistantWorkspaceUpdate
  expectedAssistantWriteRevision?: number
  delayMs?: number
}

export interface ListProjectsRequest {
  ownerId: string
  delayMs?: number
}

export interface GetProjectRequest {
  ownerId: string
  projectId: string
  delayMs?: number
}

export interface RenameProjectRequest {
  ownerId: string
  projectId: string
  name: string
  /** Canonical project metadata revision precondition (server-backed operations). */
  expectedRevision?: number
  delayMs?: number
}

export interface ProjectLifecycleRequest {
  ownerId: string
  projectId: string
  /** Canonical project metadata revision precondition (server-backed operations). */
  expectedRevision?: number
  delayMs?: number
}

export interface CreateDraftProjectRequest {
  ownerId: string
  projectId?: string
  name: string
  description: string
  discoveryDraft: DiscoveryDraft
  delayMs?: number
}

export interface SaveDiscoveryDraftRequest {
  ownerId: string
  projectId: string
  name?: string
  description?: string
  discoveryDraft: DiscoveryDraft
  /** Canonical project metadata revision precondition (required by the real server path). */
  expectedRevision?: number
  /** Discovery artifact write revision precondition (required by the real server path). */
  expectedWriteRevision?: number
  delayMs?: number
}

export interface CompleteDiscoveryRequest {
  ownerId: string
  projectId: string
  draft: DiscoveryDraft
  /** Canonical project metadata revision precondition (required by the real server path). */
  expectedRevision?: number
  /** Discovery artifact write revision precondition (required by the real server path). */
  expectedWriteRevision?: number
  delayMs?: number
}

export interface SaveTechStackDraftRequest {
  ownerId: string
  projectId: string
  techStackDraft: ProjectTechStackDraft
  /** Canonical project metadata revision precondition (required by the real server path). */
  expectedRevision?: number
  /** Tech Stack artifact write revision precondition (required by the real server path). */
  expectedWriteRevision?: number
  delayMs?: number
}

export interface CompleteTechStackRequest {
  ownerId: string
  projectId: string
  techStackDraft: ProjectTechStackDraft
  featureGenerationHandoff: FeatureGenerationHandoff
  /** Canonical project metadata revision precondition (required by the real server path). */
  expectedRevision?: number
  /** Tech Stack artifact write revision precondition (required by the real server path). */
  expectedWriteRevision?: number
  delayMs?: number
}

export interface SaveFeatureCanvasRequest {
  ownerId: string
  projectId: string
  expectedWriteRevision?: number
  featureCanvasState: ProjectFeatureCanvasState
  planningStage?: PlanningStage
  delayMs?: number
}

export interface SaveWireframeRequest {
  ownerId: string
  projectId: string
  expectedWriteRevision?: number
  wireframeState: ProjectWireframeState
  delayMs?: number
}

export interface UpdateWireframeCanvasRequest {
  ownerId: string
  projectId: string
  expectedWriteRevision?: number
  canvasState: WireframeCanvasState
  delayMs?: number
}

export interface CompleteFeaturesGeneratePrdRequest {
  ownerId: string
  projectId: string
  expectedRevision?: number
  featureCanvasState: ProjectFeatureCanvasState
  initialPrdHandoff: InitialPrdHandoff
  delayMs?: number
}

export interface SavePrdWorkspaceRequest {
  ownerId: string
  projectId: string
  prdWorkspaceState: ProjectPrdWorkspaceState
  /** Canonical Spec write revision precondition (required by the real server path). */
  expectedWriteRevision?: number
  /** Bounded mutation intent; the document mutation defaults to an autosave. */
  mutation?: WorkspaceMutationIntent
  delayMs?: number
}

export type WorkspaceMutationIntent =
  | { kind: 'document' }
  | { kind: 'checkpoint'; source: 'manual' | 'ai-assisted'; title?: string }
  | { kind: 'proposal'; baseRevision: string; title?: string }
  | { kind: 'restore'; versionId: string }

export interface CompletePrdAndGenerateAcRequest {
  ownerId: string
  projectId: string
  prdWorkspaceState: ProjectPrdWorkspaceState
  acGenerationResult: AcceptanceCriteriaGenerationResult
  delayMs?: number
}

export interface SaveAcWorkspaceRequest {
  ownerId: string
  projectId: string
  acWorkspaceState: AcWorkspaceState
  acknowledgeReview?: boolean
  /** Canonical AC write revision precondition (required by the real server path). */
  expectedWriteRevision?: number
  /** Bounded mutation intent; the criteria mutation defaults to an autosave. */
  mutation?: WorkspaceMutationIntent
  delayMs?: number
}

export interface AcceptSpecGenerationRequest {
  ownerId: string
  projectId: string
  operationId: string
  expectedProjectRevision?: number
  expectedPrdWriteRevision?: number
}

export interface AcceptAcGenerationRequest {
  ownerId: string
  projectId: string
  operationId: string
  expectedAcWriteRevision?: number
}
export interface SaveTaskGenerationResultRequest {
  ownerId: string
  projectId: string
  result: TaskGenerationResult
  delayMs?: number
}
export interface SaveDesignGenerationResultRequest {
  ownerId: string
  projectId: string
  result: ProjectDesignArtifact
  delayMs?: number
}
export interface AcceptDesignGenerationRequest {
  ownerId: string
  projectId: string
  operationId: string
  expectedProjectRevision?: number
  expectedDesignWriteRevision?: number
}
export interface UpdateDesignLayoutRequest {
  ownerId: string
  projectId: string
  /** Per-screen layout patches: position and/or device. Identity and HTML stay untouched. */
  screens?: readonly {
    id: string
    position?: { x: number; y: number }
    device?: 'desktop' | 'tablet' | 'mobile'
  }[]
  /** Layout-only canvas viewport/selection state (never a content revision). */
  canvasState?: ProjectDesignArtifact['canvasState']
  /** Layout write revision the patch was prepared against. */
  expectedLayoutRevision?: number
  delayMs?: number
}
export interface UpdateDesignContentRequest {
  ownerId: string
  projectId: string
  baseVersionId: string
  screens: readonly { id: string; html: string }[]
  title: string
  source: 'manual' | 'ai-assisted' | 'restored'
  proposalId?: string
  /** Historical version id for an explicit restoration. */
  versionId?: string
  /** Content write revision the edit was prepared against. */
  expectedWriteRevision?: number
  delayMs?: number
}
export interface SaveTaskWorkspaceRequest {
  ownerId: string
  projectId: string
  taskWorkspaceState: TaskWorkspaceState
  acknowledgeReview?: boolean
  /** Rejects a save that was prepared before a newer accepted update. */
  expectedUpdatedAt?: string
  delayMs?: number
}

// ── P10 canonical Build requests ───────────────────────────────────────

export interface AcceptBuildGenerationRequest {
  ownerId: string
  projectId: string
  operationId: string
  expectedProjectRevision?: number
}

export interface MutateBuildPlanRequest {
  ownerId: string
  projectId: string
  mutation: BuildPlanMutationInput
}

export interface MutateBuildProgressRequest {
  ownerId: string
  projectId: string
  mutation: BuildProgressMutationInput
}

export interface SaveBuildLayoutRequest extends SaveBuildLayoutInput {
  ownerId: string
}

export interface CreateBuildVersionRequest extends CreateBuildVersionInput {
  ownerId: string
}

export interface ApplyBuildProposalRequest extends ApplyBuildProposalInput {
  ownerId: string
}

export interface ApplyDesignProposalRequest {
  ownerId: string
  projectId: string
  proposalId: string
  baseVersionId: string
  screenId: string
  html: string
  title: string
  expectedWriteRevision: number
}

export interface ApplyScopeProposalRequest {
  ownerId: string
  projectId: string
  proposalId: string
  expectedAssistantWriteRevision: number
}

export interface RestoreBuildVersionRequest extends RestoreBuildVersionInput {
  ownerId: string
}

export interface ProjectService {
  listProjects: (request: ListProjectsRequest) => Promise<ProjectRecord[]>
  getProject: (request: GetProjectRequest) => Promise<ProjectRecord | null>
  renameProject: (request: RenameProjectRequest) => Promise<ProjectRecord>
  archiveProject: (request: ProjectLifecycleRequest) => Promise<ProjectRecord>
  restoreProject: (request: ProjectLifecycleRequest) => Promise<ProjectRecord>
  deleteProject: (request: ProjectLifecycleRequest) => Promise<{ deletedId: string }>
  createDraftProject: (request: CreateDraftProjectRequest) => Promise<ProjectRecord>
  saveDiscoveryDraft: (request: SaveDiscoveryDraftRequest) => Promise<ProjectRecord>
  completeDiscovery: (request: CompleteDiscoveryRequest) => Promise<ProjectRecord>
  saveTechStackDraft: (request: SaveTechStackDraftRequest) => Promise<ProjectRecord>
  completeTechStackAndGenerateFeatures: (
    request: CompleteTechStackRequest,
  ) => Promise<ProjectRecord>
  saveFeatureCanvas: (request: SaveFeatureCanvasRequest) => Promise<ProjectRecord>
  saveWireframe: (request: SaveWireframeRequest) => Promise<ProjectRecord>
  updateWireframeCanvas: (request: UpdateWireframeCanvasRequest) => Promise<ProjectRecord>
  completeFeaturesAndGeneratePrd: (
    request: CompleteFeaturesGeneratePrdRequest,
  ) => Promise<ProjectRecord>
  savePrdWorkspace: (request: SavePrdWorkspaceRequest) => Promise<ProjectRecord>
  completePrdAndGenerateAc: (request: CompletePrdAndGenerateAcRequest) => Promise<ProjectRecord>
  saveAcWorkspace: (request: SaveAcWorkspaceRequest) => Promise<ProjectRecord>
  acceptSpecGeneration: (request: AcceptSpecGenerationRequest) => Promise<ProjectRecord>
  acceptAcGeneration: (request: AcceptAcGenerationRequest) => Promise<ProjectRecord>
  acceptDesignGeneration: (request: AcceptDesignGenerationRequest) => Promise<ProjectRecord>
  acceptBuildGeneration: (request: AcceptBuildGenerationRequest) => Promise<ProjectRecord>
  mutateBuildPlan: (request: MutateBuildPlanRequest) => Promise<ProjectRecord>
  mutateBuildProgress: (request: MutateBuildProgressRequest) => Promise<ProjectRecord>
  saveBuildLayout: (request: SaveBuildLayoutRequest) => Promise<ProjectRecord>
  createBuildVersion: (request: CreateBuildVersionRequest) => Promise<ProjectRecord>
  applyBuildProposal: (request: ApplyBuildProposalRequest) => Promise<ProjectRecord>
  applyDesignProposal: (request: ApplyDesignProposalRequest) => Promise<ProjectRecord>
  applyScopeProposal: (request: ApplyScopeProposalRequest) => Promise<ProjectRecord>
  restoreBuildVersion: (request: RestoreBuildVersionRequest) => Promise<ProjectRecord>
  saveTaskGenerationResult: (request: SaveTaskGenerationResultRequest) => Promise<ProjectRecord>
  saveDesignGenerationResult: (request: SaveDesignGenerationResultRequest) => Promise<ProjectRecord>
  updateDesignLayout: (request: UpdateDesignLayoutRequest) => Promise<ProjectRecord>
  updateDesignContent: (request: UpdateDesignContentRequest) => Promise<ProjectRecord>
  saveTaskWorkspace: (request: SaveTaskWorkspaceRequest) => Promise<ProjectRecord>
  saveProjectAssistantState: (request: SaveProjectAssistantStateRequest) => Promise<ProjectRecord>
}
