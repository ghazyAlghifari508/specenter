import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import {
  AlertTriangle,
  Check,
  ChevronRight,
  Download,
  FileArchive,
  FileText,
  Loader2,
} from 'lucide-react'
import { ProjectHandoffTopbar } from '@/components/layout/project-handoff/project-handoff-topbar'
import { Button } from '@/components/ui/button'
import { useToast } from '@/components/ui/toast'
import { cn } from '@/lib/cn'
import { copyText } from '@/lib/clipboard'
import {
  useProjectQuery,
  useSaveTaskWorkspaceMutation,
} from '@/features/projects/hooks/use-projects'
import { useMockSessionStore } from '@/stores/mock-session'
import { useTaskWorkspaceStore } from '@/features/tasks/store/task-workspace-store'
import type { ProjectService } from '@/services/projects'
import type { ProjectRecord } from '@/schemas/project'
import {
  buildExportManifest,
  buildExportSnapshot,
  defaultSelectedArtifacts,
  getExportArtifactInventory,
  pendingProposalKinds,
  resolveEffectiveFormat,
  type ExportArtifactKind,
  type ExportFormat,
  type ExportManifest,
  type ExportSnapshot,
} from '../domain/export-snapshot'
import { readExportPreference, writeExportPreference } from '../domain/export-preference'
import { createZipBytes, downloadBytes, downloadMarkdown } from '../domain/file-generation'
import { FilePreviewPage } from './file-preview'

export interface ExportPageProps {
  projectId: string
  projectService?: ProjectService
}

interface PreparedExport {
  snapshot: ExportSnapshot
  zipBytes: Uint8Array | null
  markdown: string | null
}

export function ExportPage({ projectId, projectService }: ExportPageProps) {
  const navigate = useNavigate()
  const toast = useToast()
  const ownerId = useMockSessionStore((state) => state.user?.id ?? 'user_demo')
  const projectQuery = useProjectQuery(ownerId, projectId, projectService)
  const project = projectQuery.data ?? null
  const saveMutation = useSaveTaskWorkspaceMutation(ownerId)
  const taskStoreWorkspace = useTaskWorkspaceStore((state) => state.workspace)
  const taskStoreProjectId = useTaskWorkspaceStore((state) => state.projectId)
  const taskSaveStatus = useTaskWorkspaceStore((state) => state.saveStatus)

  const inventory = useMemo(() => getExportArtifactInventory(project), [project])
  const [selected, setSelected] = useState<ExportArtifactKind[] | null>(
    () => readExportPreference(projectId)?.selected ?? null,
  )
  const selectedArtifacts = (selected ?? defaultSelectedArtifacts(project)).filter((kind) =>
    inventory.some((artifact) => artifact.kind === kind && artifact.available),
  )
  const [requestedFormat, setRequestedFormat] = useState<ExportFormat>(
    () => readExportPreference(projectId)?.requestedFormat ?? 'zip',
  )
  const effectiveFormat = resolveEffectiveFormat(selectedArtifacts, requestedFormat)
  const manifest = useMemo(
    () => (project ? buildExportManifest(project, selectedArtifacts, requestedFormat) : null),
    [project, selectedArtifacts, requestedFormat],
  )
  const pendingKinds = useMemo(() => (project ? pendingProposalKinds(project) : []), [project])

  const [prepared, setPrepared] = useState<PreparedExport | null>(null)
  const [preparing, setPreparing] = useState(false)
  const [preparationError, setPreparationError] = useState<string | null>(null)
  const [savingDraft, setSavingDraft] = useState(false)
  const [previewSnapshot, setPreviewSnapshot] = useState<ExportSnapshot | null>(null)
  const [cachedSnapshot, setCachedSnapshot] = useState<ExportSnapshot | null>(null)
  const [previewPath, setPreviewPath] = useState<string | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [copyingPreview, setCopyingPreview] = useState(false)
  const operationRef = useRef(0)
  const previewOperationRef = useRef(0)

  const hasUnsavedTaskChanges =
    taskStoreProjectId === projectId &&
    Boolean(taskStoreWorkspace) &&
    (taskSaveStatus === 'dirty' || taskSaveStatus === 'error')

  useEffect(() => {
    if (selected) {
      writeExportPreference(projectId, { selected, requestedFormat })
    }
  }, [projectId, selected, requestedFormat])

  useEffect(() => {
    return () => {
      operationRef.current += 1
      previewOperationRef.current += 1
    }
  }, [])

  function invalidatePreparation() {
    operationRef.current += 1
    previewOperationRef.current += 1
    setPrepared(null)
    setPreparationError(null)
    setPreparing(false)
    setPreviewSnapshot(null)
    setPreviewPath(null)
    setCachedSnapshot(null)
  }

  function toggleArtifact(kind: ExportArtifactKind, checked: boolean) {
    const current = selectedArtifacts
    setSelected(
      checked
        ? [...current.filter((item) => item !== kind), kind]
        : current.filter((item) => item !== kind),
    )
    invalidatePreparation()
  }

  function downloadPrepared(preparedExport: PreparedExport) {
    if (preparedExport.snapshot.format === 'zip') {
      if (!preparedExport.zipBytes) {
        throw new Error('ZIP output is unavailable.')
      }
      downloadBytes(preparedExport.snapshot.filename, preparedExport.zipBytes, 'application/zip')
      return
    }
    if (preparedExport.markdown === null) {
      throw new Error('Markdown output is unavailable.')
    }
    downloadMarkdown(preparedExport.snapshot.filename, preparedExport.markdown)
  }

  async function prepareExport(
    projectOverride: ProjectRecord | null = project,
    autoDownload = true,
  ) {
    if (!projectOverride || selectedArtifacts.length === 0 || preparing) {
      return
    }
    const operationId = ++operationRef.current
    setPreparing(true)
    setPreparationError(null)
    setPrepared(null)
    try {
      // Let the preparation state render and refresh the committed source revision set first.
      await Promise.resolve()
      let currentProject = projectOverride
      if (projectOverride.id === projectId) {
        const refreshed = await projectQuery.refetch()
        if (!refreshed.data) {
          throw new Error('Project is no longer available.')
        }
        currentProject = refreshed.data
      }
      if (operationRef.current !== operationId) {
        return
      }
      const currentManifest = buildExportManifest(
        currentProject,
        selectedArtifacts,
        requestedFormat,
      )
      const cachedMatches =
        cachedSnapshot &&
        cachedSnapshot.projectId === currentProject.id &&
        cachedSnapshot.filename === currentManifest.filename &&
        cachedSnapshot.format === currentManifest.format &&
        JSON.stringify(cachedSnapshot.artifactRevisions) ===
          JSON.stringify(currentManifest.artifactRevisions)
      const snapshot = cachedMatches
        ? cachedSnapshot
        : await buildExportSnapshot(currentProject, selectedArtifacts, requestedFormat)
      if (operationRef.current !== operationId) {
        return
      }
      if (snapshot.files.length === 0) {
        throw new Error('No exportable files were produced.')
      }
      const zipBytes = snapshot.format === 'zip' ? createZipBytes(snapshot) : null
      const markdown = snapshot.format === 'markdown' ? (snapshot.files[0]?.content ?? null) : null
      const next: PreparedExport = { snapshot, zipBytes, markdown }
      if (autoDownload) {
        downloadPrepared(next)
      }
      if (operationRef.current !== operationId) {
        return
      }
      setPrepared(next)
      setPreparing(false)
    } catch (error) {
      if (operationRef.current !== operationId) {
        return
      }
      setPreparing(false)
      setPreparationError(
        error instanceof Error ? error.message : 'The export could not be prepared.',
      )
    }
  }

  async function saveAndContinue() {
    if (!project || !taskStoreWorkspace || savingDraft) {
      return
    }
    setSavingDraft(true)
    try {
      const updated = await saveMutation.mutateAsync({
        projectId,
        taskWorkspaceState: taskStoreWorkspace,
        acknowledgeReview: !taskStoreWorkspace.tasks.some((task) => task.reviewState.required),
        expectedUpdatedAt: project.updatedAt,
      })
      setSavingDraft(false)
      await prepareExport(updated)
    } catch (error) {
      setSavingDraft(false)
      toast.add({
        type: 'error',
        title: "Couldn't save task changes.",
        description: error instanceof Error ? error.message : 'Save failed.',
        timeout: 6000,
      })
    }
  }

  async function openPreview(fileName: string) {
    if (!project) {
      return
    }
    const operationId = ++previewOperationRef.current
    setPreviewLoading(true)
    try {
      let sourceProject = project
      if (!prepared) {
        const refreshed = await projectQuery.refetch()
        sourceProject = refreshed.data ?? project
      }
      if (previewOperationRef.current !== operationId) {
        return
      }
      const snapshot =
        prepared?.snapshot ??
        (await buildExportSnapshot(sourceProject, selectedArtifacts, requestedFormat))
      if (previewOperationRef.current !== operationId) {
        return
      }
      const file =
        snapshot.files.find((item) => item.name === fileName) ??
        snapshot.files.find((item) => item.path === fileName)
      if (!file) {
        throw new Error('The selected file is no longer part of the export.')
      }
      setPreviewSnapshot(snapshot)
      setCachedSnapshot(snapshot)
      setPreviewPath(file.path)
      setPreviewLoading(false)
    } catch (error) {
      if (previewOperationRef.current !== operationId) {
        return
      }
      setPreviewLoading(false)
      toast.add({
        type: 'error',
        title: 'Preview unavailable',
        description: error instanceof Error ? error.message : 'Could not build the preview.',
        timeout: 6000,
      })
    }
  }

  async function copyPreviewFile() {
    if (!previewSnapshot || !previewPath) {
      return
    }
    const file = previewSnapshot.files.find((item) => item.path === previewPath)
    if (!file) {
      return
    }
    setCopyingPreview(true)
    try {
      await copyText(file.content)
      toast.add({ title: 'Markdown copied.', timeout: 3500 })
    } catch (error) {
      toast.add({
        type: 'error',
        title: "Couldn't copy Markdown.",
        description: error instanceof Error ? error.message : 'Clipboard operation failed.',
        timeout: 6000,
      })
    } finally {
      setCopyingPreview(false)
    }
  }

  function goBackToWorkspace() {
    void navigate({ to: '/projects/$projectId/tasks', params: { projectId } })
  }

  function editArtifact(kind: 'prd' | 'ac' | 'tasks') {
    void navigate({
      to:
        kind === 'prd'
          ? '/projects/$projectId/prd'
          : kind === 'ac'
            ? '/projects/$projectId/ac'
            : '/projects/$projectId/tasks',
      params: { projectId },
    })
  }

  function reviewPending() {
    const kind = pendingKinds[0]
    if (kind) {
      editArtifact(kind)
    }
  }

  const projectName = project?.name ?? 'Project'
  const topbar = <ProjectHandoffTopbar projectName={projectName} onBack={goBackToWorkspace} />

  if (previewSnapshot && previewPath) {
    return (
      <FilePreviewPage
        projectName={projectName}
        snapshot={previewSnapshot}
        activePath={previewPath}
        copying={copyingPreview}
        onSelect={setPreviewPath}
        onBack={() => {
          setPreviewSnapshot(null)
          setPreviewPath(null)
        }}
        onCopy={() => void copyPreviewFile()}
        onEditArtifact={editArtifact}
      />
    )
  }

  if (projectQuery.isLoading && !project) {
    return (
      <div className="flex min-h-screen flex-col bg-background">
        {topbar}
        <div className="flex min-h-0 flex-1 items-center justify-center gap-2 text-[13px] text-foreground-secondary">
          <Loader2 className="size-4 animate-spin text-accent" aria-hidden="true" />
          Loading export configuration...
        </div>
      </div>
    )
  }

  if (!project) {
    return (
      <div className="flex min-h-screen flex-col bg-background">
        {topbar}
        <main className="mx-auto flex w-full max-w-[920px] flex-1 flex-col items-center justify-center gap-3 px-5 text-center">
          <AlertTriangle className="size-5 text-warning" aria-hidden="true" />
          <h1 className="text-[18px] font-semibold text-foreground">Project unavailable</h1>
          <p className="max-w-[460px] text-[12px] text-foreground-secondary">
            Deleted or archived projects cannot be restored through cached export selections.
          </p>
          <Button size="sm" onClick={() => void navigate({ to: '/app' })}>
            Back to projects
          </Button>
        </main>
      </div>
    )
  }

  if (prepared) {
    const fileType = prepared.snapshot.format === 'zip' ? 'Markdown package' : 'Single Markdown'
    return (
      <div className="flex min-h-screen flex-col bg-background">
        {topbar}
        <main className="mx-auto flex w-full max-w-[920px] flex-1 flex-col items-center justify-center px-5 py-10">
          <section className="w-full max-w-[520px] rounded-[12px] border border-border bg-surface p-6 text-center">
            <div className="mx-auto flex size-10 items-center justify-center rounded-full bg-success-subtle text-success-text">
              <Check className="size-5" aria-hidden="true" />
            </div>
            <h1 className="mt-3 text-[20px] font-semibold text-foreground">Your export is ready</h1>
            <p className="mt-1 break-words text-[12px] text-foreground-secondary">
              {prepared.snapshot.filename} — {fileType} — {prepared.snapshot.fileCount} file
              {prepared.snapshot.fileCount === 1 ? '' : 's'}
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              <Button
                size="sm"
                onClick={() => {
                  try {
                    downloadPrepared(prepared)
                  } catch (error) {
                    toast.add({
                      type: 'error',
                      title: "Couldn't download the prepared export.",
                      description: error instanceof Error ? error.message : 'Download failed.',
                      timeout: 6000,
                    })
                  }
                }}
              >
                <Download className="size-3.5" aria-hidden="true" />
                Download again
              </Button>
              <Button variant="secondary" size="sm" onClick={goBackToWorkspace}>
                Back to workspace
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setPrepared(null)
                  setPreparationError(null)
                }}
              >
                Back to export
              </Button>
            </div>
          </section>
        </main>
      </div>
    )
  }

  const unavailable = inventory.filter((artifact) => !artifact.available)
  const noSelection = selectedArtifacts.length === 0
  const formatLabel = effectiveFormat === 'zip' ? 'Markdown package' : 'Single Markdown'
  const formatValue = effectiveFormat
  const oneSelected = selectedArtifacts.length === 1

  return (
    <div className="flex min-h-screen flex-col bg-background">
      {topbar}
      <main className="mx-auto flex w-full max-w-[920px] flex-1 flex-col gap-4 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <header>
          <h1 className="text-[22px] font-semibold tracking-[-0.01em] text-foreground">
            Export project
          </h1>
          <p className="mt-1 text-[13px] text-foreground-secondary">
            Download your planning files.
          </p>
        </header>

        {unavailable.length > 0 ? (
          <section className="rounded-[10px] border border-warning/40 bg-warning-subtle px-4 py-2.5">
            <h2 className="text-[12px] font-medium text-warning-text">Artifact unavailable</h2>
            <p className="mt-0.5 text-[11px] text-foreground-secondary">
              {unavailable.map((artifact) => `${artifact.label}: ${artifact.reason}`).join(' ')}{' '}
              Other available artifacts remain exportable.
            </p>
            {unavailable.some((artifact) => artifact.kind === 'tasks') ? (
              <button
                type="button"
                className="mt-1 text-[11px] text-accent-text underline"
                onClick={() => editArtifact('tasks')}
              >
                Open workspace
              </button>
            ) : null}
          </section>
        ) : null}

        {pendingKinds.length > 0 ? (
          <section className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-accent/30 bg-accent-subtle px-4 py-2.5">
            <div>
              <h2 className="text-[12px] font-medium text-accent-text">Pending AI proposal</h2>
              <p className="mt-0.5 text-[11px] text-foreground-secondary">
                Your export includes current applied content. Pending AI changes are not included.
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              className="h-8 px-2.5 text-[11px]"
              onClick={reviewPending}
            >
              Review changes
            </Button>
          </section>
        ) : null}

        {hasUnsavedTaskChanges ? (
          <section className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-warning/40 bg-warning-subtle px-4 py-2.5">
            <div>
              <h2 className="text-[12px] font-medium text-warning-text">Unsaved changes</h2>
              <p className="mt-0.5 text-[11px] text-foreground-secondary">
                Unsaved task changes are excluded. The download uses the last saved version.
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              className="h-8 px-2.5 text-[11px]"
              onClick={() => void saveAndContinue()}
              loading={savingDraft}
            >
              Save &amp; continue
            </Button>
          </section>
        ) : null}

        {noSelection ? (
          <section className="rounded-[10px] border border-border bg-surface px-4 py-2.5 text-[12px] text-foreground-secondary">
            <p className="font-medium text-foreground">No artifact selected</p>
            <p className="mt-0.5">Select at least one artifact to continue.</p>
          </section>
        ) : null}

        {preparationError ? (
          <section className="rounded-[10px] border border-danger/30 bg-danger-subtle px-4 py-2.5">
            <h2 className="text-[12px] font-medium text-danger-text">
              Couldn&apos;t prepare your export
            </h2>
            <p className="mt-0.5 text-[11px] text-foreground-secondary">
              {preparationError} Selection is preserved.
            </p>
            <Button
              variant="secondary"
              size="sm"
              className="mt-2 h-8 px-2.5 text-[11px]"
              onClick={() => void prepareExport()}
            >
              Try again
            </Button>
          </section>
        ) : null}

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
          <section className="rounded-[10px] border border-border bg-surface">
            <div className="flex items-end justify-between gap-2 border-b border-border-subtle px-4 py-3">
              <div>
                <h2 className="text-[13px] font-semibold text-foreground">Include in export</h2>
                <p className="mt-0.5 text-[11px] text-foreground-muted">
                  Select the planning artifacts to include.
                </p>
              </div>
              <span className="text-[10px] text-foreground-muted">
                {selectedArtifacts.length} selected
              </span>
            </div>
            <div className="space-y-2 px-4 py-3">
              {inventory.map((artifact) => {
                const checked = selectedArtifacts.includes(artifact.kind)
                return (
                  <label
                    key={artifact.kind}
                    className={cn(
                      'flex items-start gap-2.5 rounded-[7px] border px-2.5 py-2',
                      checked ? 'border-accent/40 bg-accent-subtle/40' : 'border-border-subtle',
                      !artifact.available && 'opacity-60',
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={!artifact.available}
                      onChange={(event) => toggleArtifact(artifact.kind, event.target.checked)}
                      className="mt-0.5"
                    />
                    <span className="min-w-0">
                      <span className="block text-[12px] font-medium text-foreground">
                        {artifact.label}
                      </span>
                      <span className="block font-mono text-[10px] text-foreground-muted">
                        {artifact.packageFilename}
                      </span>
                      {!artifact.available ? (
                        <span className="mt-0.5 block text-[10px] text-warning-text">
                          {artifact.reason}
                        </span>
                      ) : null}
                    </span>
                  </label>
                )
              })}
            </div>
            <div className="border-t border-border-subtle px-4 py-3">
              <label
                htmlFor="export-format"
                className="text-[11px] font-medium text-foreground-secondary"
              >
                Format
              </label>
              <select
                id="export-format"
                value={formatValue}
                disabled={oneSelected || noSelection}
                onChange={(event) => {
                  setRequestedFormat(event.target.value === 'markdown' ? 'markdown' : 'zip')
                  invalidatePreparation()
                }}
                className="mt-1 h-9 w-full rounded-[6px] border border-border-strong bg-surface px-2.5 text-[12px] text-foreground disabled:opacity-70"
              >
                <option value="zip">Markdown package (.zip)</option>
                <option value="markdown">Single Markdown (.md)</option>
              </select>
              {oneSelected ? (
                <p className="mt-1 text-[10px] text-foreground-muted">
                  One selected artifact downloads directly as Markdown.
                </p>
              ) : null}
            </div>
          </section>

          <PackagePreview
            manifest={manifest}
            onOpen={(file) => void openPreview(file)}
            loading={previewLoading}
          />
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
          <p className="text-[11px] text-foreground-secondary">
            {manifest?.fileCount ?? 0} file
            {manifest?.fileCount === 1 ? '' : 's'} — {formatLabel}
          </p>
          <div className="flex items-center gap-2">
            {preparing ? (
              <>
                <span
                  className="inline-flex items-center gap-1.5 text-[11px] text-foreground-secondary"
                  role="status"
                >
                  <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                  Preparing files...
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  className="h-8 px-2.5 text-[11px]"
                  onClick={() => {
                    operationRef.current += 1
                    setPreparing(false)
                  }}
                >
                  Cancel
                </Button>
              </>
            ) : (
              <Button
                size="sm"
                className="gap-1.5"
                disabled={noSelection || !manifest}
                onClick={() => void prepareExport()}
              >
                <Download className="size-3.5" aria-hidden="true" />
                {effectiveFormat === 'zip' ? 'Download ZIP' : 'Download Markdown'}
              </Button>
            )}
          </div>
        </footer>
      </main>
    </div>
  )
}

function PackagePreview({
  manifest,
  onOpen,
  loading,
}: {
  manifest: ExportManifest | null
  onOpen: (fileName: string) => void
  loading: boolean
}) {
  if (!manifest || manifest.fileCount === 0) {
    return (
      <section className="rounded-[10px] border border-border bg-surface p-4">
        <h2 className="text-[12px] font-semibold text-foreground">Package preview</h2>
        <p className="mt-2 text-[11px] text-foreground-muted">No files selected.</p>
      </section>
    )
  }
  return (
    <section className="rounded-[10px] border border-border bg-surface">
      <div className="flex items-center justify-between border-b border-border-subtle px-4 py-3">
        <h2 className="text-[12px] font-semibold text-foreground">Package preview</h2>
        <span className="text-[10px] text-foreground-muted">
          {manifest.fileCount} file{manifest.fileCount === 1 ? '' : 's'}
        </span>
      </div>
      <div className="px-4 py-3 font-mono text-[11px] text-foreground-secondary">
        {manifest.rootDirectory ? (
          <p className="mb-1 flex items-center gap-1 text-foreground-muted">
            <FileArchive className="size-3.5" aria-hidden="true" />
            {manifest.rootDirectory}
          </p>
        ) : null}
        <div className={manifest.rootDirectory ? 'ml-3' : ''}>
          {manifest.files.map((file, index) => (
            <button
              key={file.path}
              type="button"
              onClick={() => onOpen(file.name)}
              disabled={loading}
              className="flex w-full items-center gap-1.5 rounded-[4px] px-1 py-0.5 text-left hover:bg-surface-hover hover:text-foreground disabled:opacity-60"
            >
              <span className="text-foreground-muted" aria-hidden="true">
                {index === manifest.files.length - 1 ? '└──' : '├──'}
              </span>
              <FileText className="size-3" aria-hidden="true" />
              <span className="truncate">{file.name}</span>
              <ChevronRight className="ml-auto size-3 opacity-40" aria-hidden="true" />
            </button>
          ))}
        </div>
      </div>
      <p className="border-t border-border-subtle px-4 py-2.5 text-[10px] text-foreground-muted">
        {manifest.format === 'zip'
          ? 'ZIP entries use the selected Markdown files.'
          : 'A single Markdown file is generated from the current selection.'}
      </p>
    </section>
  )
}
