import { useRef, useState, type ReactNode, type RefObject } from 'react'
import { useToast } from '@/components/ui/toast'
import { PricingModal } from '@/features/billing/components/pricing-modal'
import { hasActivePaidEntitlement } from '@/features/billing/domain/billing-schema'
import { useBillingQuery } from '@/features/billing/hooks/use-billing'
import { ImplementationPromptDialog } from '@/features/project-handoff/components/implementation-prompt-dialog'
import { buildImplementationPrompt } from '@/features/project-handoff/domain/implementation-prompt'
import {
  downloadPreparedProjectArchive,
  prepareProjectArchive,
} from '@/features/project-export/domain/file-generation'
import {
  getExportAvailability,
  getImplementationReadiness,
} from '@/features/tasks/domain/implementation-readiness'
import type { ProjectRecord } from '@/schemas/project'
import type { ImplementationTask } from '@/schemas/task'
import { getExportArtifactInventory } from '@/features/project-export/domain/export-snapshot'
import {
  buildDesignScreenSlugs,
  stackLabelsFor,
} from '@/features/project-export/domain/design-export'
import { useMockSessionStore } from '@/stores/mock-session'

export interface WorkspaceImplementationActions {
  /** Implementation-readiness of the canonical committed project package. */
  implementationAvailable: boolean
  implementationEntitled: boolean
  implementationAccessLoading: boolean
  implementationTriggerRef: RefObject<HTMLButtonElement | null>
  exportPending: boolean
  openImplementationPrompt: () => void
  exportProjectZip: () => void
  dialogs: ReactNode
}

export interface UseWorkspaceImplementationActionsOptions {
  /**
   * Tasks for the readiness check. The Tasks workspace passes its live
   * workspace tasks; Spec/AC omit this and readiness reads the committed
   * canonical task artifact from the project record.
   */
  tasks?: readonly ImplementationTask[]
  /** Invoked when export is unavailable for the current project (Tasks workspace). */
  onExportUnavailable?: () => void
}

/**
 * Shared Implementation dropdown ownership for the Spec, AC, and Tasks
 * workspaces: readiness, entitlement, prompt preparation, Pricing Modal
 * state, prompt dialog state, and the Export ZIP download. Executes directly
 * from the active workspace against canonical committed project data — no
 * hidden Tasks workspace and no navigation to Tasks as an intermediate step.
 */
export function useWorkspaceImplementationActions(
  project: ProjectRecord | null | undefined,
  { tasks, onExportUnavailable }: UseWorkspaceImplementationActionsOptions = {},
): WorkspaceImplementationActions {
  const toast = useToast()
  const user = useMockSessionStore((state) => state.user)
  const billingQuery = useBillingQuery(user?.id)
  const [implementationPromptOpen, setImplementationPromptOpen] = useState(false)
  const [pricingModalOpen, setPricingModalOpen] = useState(false)
  const [implementationPromptState, setImplementationPromptState] = useState<{
    prompt: string | null
    error: string | null
  }>({ prompt: null, error: null })
  const [exportPending, setExportPending] = useState(false)
  const exportInFlightRef = useRef(false)
  const implementationTriggerRef = useRef<HTMLButtonElement | null>(null)

  const readiness = getImplementationReadiness(
    project,
    tasks ?? project?.taskWorkspaceState?.tasks ?? [],
  )
  const implementationEntitled = Boolean(
    billingQuery.data && hasActivePaidEntitlement(billingQuery.data.subscription),
  )

  function prepareImplementationPrompt() {
    if (!project) {
      setImplementationPromptState({
        prompt: null,
        error: 'This project is no longer available.',
      })
      return
    }
    try {
      const designArtifact =
        project.designGenerationResult && project.designGenerationResult.screens.length > 0
          ? project.designGenerationResult
          : null
      const files = getExportArtifactInventory(project)
        .filter((artifact) => artifact.available)
        .map((artifact) => artifact.packageFilename)
      if (designArtifact) {
        files.push(
          'design/design-tokens.json',
          'design/screen-manifest.json',
          ...buildDesignScreenSlugs(designArtifact).map(
            (entry) => `design/screens/${entry.slug}.html`,
          ),
        )
      }
      files.push('implementation.md')
      const prompt = buildImplementationPrompt(project.name, {
        stackLabels: stackLabelsFor(project),
        hasDesign: Boolean(designArtifact),
        designChanged: Boolean(
          designArtifact &&
          project.taskWorkspaceState?.source.designRevision &&
          project.taskWorkspaceState.source.designRevision !== designArtifact.versionId,
        ),
        files,
      })
      if (!prompt.trim()) {
        throw new Error('The implementation prompt is empty.')
      }
      setImplementationPromptState({ prompt, error: null })
    } catch (error) {
      setImplementationPromptState({
        prompt: null,
        error: error instanceof Error ? error.message : 'Could not prepare the prompt.',
      })
    }
  }

  function openImplementationPrompt() {
    if (!implementationEntitled) {
      setPricingModalOpen(true)
      return
    }
    if (!readiness.available || !project) {
      return
    }
    prepareImplementationPrompt()
    setImplementationPromptOpen(true)
  }

  function changeImplementationPromptOpen(open: boolean) {
    setImplementationPromptOpen(open)
    if (!open) {
      setImplementationPromptState({ prompt: null, error: null })
    }
  }

  async function exportProjectZip() {
    if (exportInFlightRef.current) {
      return
    }
    if (!project) {
      toast.add({
        type: 'error',
        title: "Couldn't export this project.",
        description: 'Project is no longer available.',
        timeout: 6000,
      })
      return
    }
    if (!getExportAvailability(project).available) {
      onExportUnavailable?.()
      return
    }
    exportInFlightRef.current = true
    setExportPending(true)
    try {
      const prepared = await prepareProjectArchive(project)
      downloadPreparedProjectArchive(prepared)
      toast.add({ title: 'Project export download started.', timeout: 3500 })
    } catch (error) {
      toast.add({
        type: 'error',
        title: "Couldn't export this project.",
        description: error instanceof Error ? error.message : 'The archive could not be prepared.',
        timeout: 6000,
      })
    } finally {
      exportInFlightRef.current = false
      setExportPending(false)
    }
  }

  return {
    implementationAvailable: readiness.available,
    implementationEntitled,
    implementationAccessLoading: billingQuery.isLoading,
    implementationTriggerRef,
    exportPending,
    openImplementationPrompt,
    exportProjectZip: () => void exportProjectZip(),
    dialogs: (
      <>
        <PricingModal
          open={pricingModalOpen}
          onOpenChange={setPricingModalOpen}
          title="Upgrade your plan"
          description="Unlock implementation with your AI coding agent."
        />
        <ImplementationPromptDialog
          key={project?.id ?? 'no-project'}
          open={implementationPromptOpen}
          prompt={implementationPromptState.prompt}
          preparationError={implementationPromptState.error}
          finalFocus={implementationTriggerRef}
          onOpenChange={changeImplementationPromptOpen}
          onRetry={prepareImplementationPrompt}
        />
      </>
    ),
  }
}
