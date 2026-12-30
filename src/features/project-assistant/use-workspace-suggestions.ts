import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { WorkspaceSuggestionSelection } from '@/schemas/ai'
import type { ProjectRecord } from '@/schemas/project'
import type {
  ProjectAssistantArtifactTarget,
  SelectedProjectAssistantContext,
} from '@/schemas/project-assistant'
import {
  WorkspaceSuggestionError,
  type WorkspaceSuggestionService,
} from '@/services/workspace-suggestions'
import { getArtifactBaseRevision } from './domain/artifact-revision'
import { toContextualShortcuts, type ContextualShortcut } from './domain/contextual-shortcuts'

/** An artifact that is still being edited settles before it is read again. */
const REVISION_SETTLE_MS = 10_000
/** Passing over sections or frames is not a selection worth a request. */
const SELECTION_SETTLE_MS = 1_200
/** Another tab may be producing the same suggestions, or a slot is still taken. */
const BUSY_RETRY_MS = 5_000
const MAX_BUSY_RETRIES = 8

/** The value once it stopped changing; a different scope starts with its own value. */
function useSettled(scope: string, value: string, delayMs: number): string {
  const [settled, setSettled] = useState({ scope, value })
  const sameScope = settled.scope === scope
  useEffect(() => {
    if (sameScope && settled.value === value) return
    const timer = setTimeout(() => setSettled({ scope, value }), sameScope ? delayMs : 0)
    return () => clearTimeout(timer)
  }, [delayMs, sameScope, scope, settled.value, value])
  return sameScope ? settled.value : value
}

/** Only the identity of the selected part; the server reads the saved content. */
function selectionOf(
  selected: SelectedProjectAssistantContext | null,
): WorkspaceSuggestionSelection | null {
  if (selected?.target === 'prd') {
    const { sectionId } = selected.context
    return sectionId ? { kind: 'section', sectionId } : null
  }
  if (selected?.target === 'ac') {
    const { criterionId } = selected.context
    return criterionId ? { kind: 'criterion', criterionId } : null
  }
  if (selected?.target === 'design') {
    const { screenId, scope, elementLabel } = selected.context
    const element = scope === 'element' ? elementLabel?.trim().slice(0, 200) : undefined
    return { kind: 'screen', screenId, ...(element ? { element } : {}) }
  }
  if (selected?.target === 'tasks') {
    const taskIds = [...selected.context.selectedTaskIds].sort().slice(0, 20)
    return taskIds.length > 0 ? { kind: 'tasks', taskIds } : null
  }
  return null
}

function isBusy(error: Error): boolean {
  return (
    error instanceof WorkspaceSuggestionError &&
    (error.reason === 'in-progress' || error.reason === 'concurrency-limit')
  )
}

/**
 * AI suggestions for the open artifact and, when something is selected, for that
 * part. They load beside the conversation: nothing waits for them, and while
 * there are none the composer simply has no suggestions.
 */
export function useWorkspaceSuggestions(input: {
  project: ProjectRecord | null
  target: ProjectAssistantArtifactTarget
  selectedContext: SelectedProjectAssistantContext | null
  service: WorkspaceSuggestionService
  /** True while the assistant is closed or the user waits for other AI work. */
  paused: boolean
}): ContextualShortcut[] {
  const { project, target, service, paused } = input
  const projectId = project?.id ?? ''
  const revision = project ? getArtifactBaseRevision(project, target) : ''
  const scope = `${projectId}:${target}`
  const settledRevision = useSettled(`${scope}:${revision !== ''}`, revision, REVISION_SETTLE_MS)
  const selection = selectionOf(input.selectedContext)
  const selectionKey = selection ? JSON.stringify(selection) : ''
  const settledSelectionKey = useSettled(scope, selectionKey, SELECTION_SETTLE_MS)
  const ready = settledRevision !== '' && !paused

  const shared = {
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 60 * 60_000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    // A failed request is not repeated by moving between workspaces.
    retryOnMount: false,
    retry: (failures: number, error: Error) => isBusy(error) && failures < MAX_BUSY_RETRIES,
    retryDelay: BUSY_RETRY_MS,
  }
  const key = ['workspace-suggestions', project?.ownerId ?? '', projectId, target] as const
  const artifactQuery = useQuery({
    ...shared,
    queryKey: [...key, settledRevision, ''],
    queryFn: () => service.suggest({ projectId, target }),
    enabled: ready,
    // The previous suggestions stay until the changed artifact has its own.
    placeholderData: (previous, query) =>
      query?.queryKey[2] === projectId && query.queryKey[3] === target ? previous : undefined,
  })
  const selectionQuery = useQuery({
    ...shared,
    queryKey: [...key, settledRevision, selectionKey],
    queryFn: () => service.suggest({ projectId, target, selection }),
    enabled: ready && selectionKey !== '' && settledSelectionKey === selectionKey,
  })
  const suggestions = (selectionKey === '' ? undefined : selectionQuery.data) ?? artifactQuery.data
  return useMemo(() => toContextualShortcuts(target, suggestions ?? []), [suggestions, target])
}
