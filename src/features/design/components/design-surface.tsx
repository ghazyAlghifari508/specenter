import { useCallback, useMemo, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import {
  DraftInterruptionNotice,
  GenerationAnnouncement,
  GenerationFailurePanel,
} from '@/features/generation/components/generation-progress'
import {
  isActiveGenerationStatus,
  retryDesignFrame,
  saveDesignDraftContent,
  saveDesignDraftLayout,
  type GenerationTargetOperation,
} from '@/features/generation/generation-manager'
import {
  useDesignDraftChanges,
  useGenerationOperation,
} from '@/features/generation/generation-workflow'
import type { ProjectDesignArtifact } from '@/schemas/design'
import type { ProjectRecord } from '@/schemas/project'
import { buildDraftDesignArtifact } from '../domain/generation/draft-artifact'
import {
  unfinishedDesignFrames,
  type DesignProvisionalDocument,
} from '../domain/generation/provisional-design'
import {
  DesignCanvas,
  type DesignCanvasDraft,
  type DesignCanvasLayoutPatch,
  type DesignCanvasProps,
  type DesignContentCommitInput,
  type DesignContentCommitResult,
} from './design-canvas'

/** Whether the frames themselves already explain the failure and offer the retry. */
function framesExplainFailure(
  operation: GenerationTargetOperation,
  provisional: DesignProvisionalDocument,
): boolean {
  if (operation.status !== 'failed') return false
  if (operation.failureKind !== 'generation' && operation.failureKind !== 'interrupted') {
    return false
  }
  // Frames that never ran, or a design without any ready frame, need the
  // recovery of the whole operation.
  const unfinished = unfinishedDesignFrames(provisional)
  return (
    provisional.screens.length > 0 &&
    unfinished.length > 0 &&
    unfinished.every((frame) => frame.status === 'failed')
  )
}

export interface DesignSurfaceProps extends Omit<DesignCanvasProps, 'artifact' | 'draft'> {
  project: ProjectRecord
  /** The accepted design, or null while the first one is being generated. */
  artifact: ProjectDesignArtifact | null
}

/**
 * The one canvas of the Design workspace. Planning, generation, interruption
 * and the accepted design are states of the same mounted canvas, so its
 * viewport, active tool, selection and loaded previews carry through all of
 * them.
 */
export function DesignSurface({ project, artifact, ...canvas }: DesignSurfaceProps) {
  const navigate = useNavigate()
  const operation = useGenerationOperation(project.id, 'design')
  const pending = artifact === null
  const changes = useDesignDraftChanges(project.id)
  const [editingText, setEditingText] = useState(false)
  const [showsDraft, setShowsDraft] = useState(pending)
  // Text being typed lives in the draft preview. The accepted design replaces
  // the draft as soon as that text is committed or discarded.
  if (showsDraft !== pending && (pending || !editingText)) setShowsDraft(pending)
  const provisional = showsDraft ? operation?.progress?.design?.provisional : undefined
  const active = Boolean(operation && isActiveGenerationStatus(operation.status))
  const draftArtifact = useMemo(
    () => (showsDraft ? buildDraftDesignArtifact(project, provisional, changes) : null),
    [changes, project, provisional, showsDraft],
  )
  const retryFrame = useCallback(
    (frameId: string) => void retryDesignFrame(project.id, frameId),
    [project.id],
  )
  const frames = provisional?.frames
  const draft = useMemo<DesignCanvasDraft | undefined>(
    () =>
      showsDraft
        ? {
            frames: frames ?? [],
            active,
            onRetryFrame: retryFrame,
            onTextEditingChange: setEditingText,
          }
        : undefined,
    [active, frames, retryFrame, showsDraft],
  )
  const displayed = draftArtifact ?? artifact
  const commitDraftContent = async (
    input: DesignContentCommitInput,
  ): Promise<DesignContentCommitResult> => {
    if (artifact) {
      // Accepted while this text was being typed: write to the real design.
      return canvas.onCommitContent
        ? canvas.onCommitContent({ ...input, baseVersionId: artifact.versionId })
        : { ok: false, error: "Saving design changes isn't available right now." }
    }
    const result = saveDesignDraftContent(project.id, input.screens)
    return result.ok ? { ok: true, versionId: input.baseVersionId } : result
  }
  const draftHandlers: Partial<DesignCanvasProps> = showsDraft
    ? {
        onCommitContent: commitDraftContent,
        // The assistant edits accepted designs only.
        onAttachFrameContext: undefined,
        onAttachElementContext: undefined,
        ...(pending
          ? {
              onPersistLayout: (patch: DesignCanvasLayoutPatch) =>
                saveDesignDraftLayout(project.id, patch),
            }
          : {}),
      }
    : {}
  const interrupted =
    pending && operation && (operation.status === 'failed' || operation.status === 'cancelled')
      ? operation
      : null
  const backToAc = () =>
    void navigate({ to: '/projects/$projectId/ac', params: { projectId: project.id } })

  if (!displayed) return null
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <DesignCanvas {...canvas} {...draftHandlers} artifact={displayed} draft={draft} />
        {pending && active && !provisional ? (
          <p className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center text-[13px] text-foreground-secondary">
            Planning screens
          </p>
        ) : null}
        {interrupted && !provisional ? (
          <div className="absolute inset-x-0 top-12 z-20">
            <GenerationFailurePanel
              operation={interrupted}
              title="Couldn't generate the design"
              description="Your Spec and acceptance criteria are unchanged. Try again."
              backLabel="Back to acceptance criteria"
              onBack={backToAc}
            />
          </div>
        ) : null}
      </div>
      {pending && operation && !interrupted ? (
        <GenerationAnnouncement operation={operation} />
      ) : null}
      {interrupted && provisional && !framesExplainFailure(interrupted, provisional) ? (
        <DraftInterruptionNotice
          operation={interrupted}
          title={
            interrupted.failureKind === 'save-failed'
              ? "Couldn't save the design."
              : "Couldn't finish the design."
          }
          openStage={backToAc}
        />
      ) : null}
    </div>
  )
}
