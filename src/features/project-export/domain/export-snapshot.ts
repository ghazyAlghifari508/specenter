import type { ProjectRecord } from '@/schemas/project'
import { ARTIFACT_DISPLAY_LABELS } from '@/lib/artifact-display'
import type { TaskWorkspaceState } from '@/schemas/task'
import { isValidDependencyGraph } from '@/features/tasks/domain/dependency-validation'
import { serializePrdJsonToMarkdown } from '@/features/prd/editor/editor-extensions'
import { projectLegacySpecContent } from '@/features/prd/domain/legacy-projection'
import { serializeAcToMarkdown } from '@/features/ac/domain/criteria'
import {
  combinedFilename,
  packageDirectory,
  packageFilename,
  safeArtifactFilename,
} from './filenames'
import { serializeTasksToMarkdown } from './tasks-markdown'

export const EXPORT_ARTIFACT_KINDS = ['prd', 'ac', 'tasks'] as const
export type ExportArtifactKind = (typeof EXPORT_ARTIFACT_KINDS)[number]
export type ExportFormat = 'zip' | 'markdown'

export interface ExportArtifactInfo {
  kind: ExportArtifactKind
  label: string
  packageFilename: string
  directFilenameSuffix: string
  available: boolean
  reason?: string
}

export interface ExportManifestFile {
  artifactKind: ExportArtifactKind | 'combined'
  name: string
  path: string
}

export interface ExportManifest {
  projectId: string
  projectName: string
  selectedArtifacts: ExportArtifactKind[]
  requestedFormat: ExportFormat
  format: ExportFormat
  filename: string
  rootDirectory: string | null
  files: ExportManifestFile[]
  fileCount: number
  artifactRevisions: Record<ExportArtifactKind, string | null>
}

export interface ExportSnapshot extends ExportManifest {
  files: Array<ExportManifestFile & { content: string }>
}

const ARTIFACT_META: Record<
  ExportArtifactKind,
  Omit<ExportArtifactInfo, 'available' | 'reason'>
> = {
  prd: {
    kind: 'prd',
    label: ARTIFACT_DISPLAY_LABELS.prd.label,
    packageFilename: 'spec.md',
    directFilenameSuffix: 'spec',
  },
  ac: {
    kind: 'ac',
    label: 'Acceptance Criteria',
    packageFilename: 'acceptance-criteria.md',
    directFilenameSuffix: 'acceptance-criteria',
  },
  tasks: {
    kind: 'tasks',
    label: 'Tasks',
    packageFilename: 'tasks.md',
    directFilenameSuffix: 'tasks',
  },
}

function taskWorkspace(project: ProjectRecord | null | undefined): TaskWorkspaceState | null {
  return project?.taskWorkspaceState ?? null
}

export function getExportArtifactInventory(
  project: ProjectRecord | null | undefined,
): ExportArtifactInfo[] {
  const prdAvailable = Boolean(project?.prdWorkspaceState?.document)
  const acAvailable = (project?.acWorkspaceState?.criteria.length ?? 0) > 0
  const tasks = taskWorkspace(project)
  const taskGraphValid = Boolean(tasks && isValidDependencyGraph(tasks.tasks, project!.id))
  const tasksAvailable = Boolean(tasks && tasks.tasks.length > 0 && taskGraphValid)
  return [
    {
      ...ARTIFACT_META.prd,
      available: prdAvailable,
      reason: prdAvailable ? undefined : 'Spec has not been generated yet.',
    },
    {
      ...ARTIFACT_META.ac,
      available: acAvailable,
      reason: acAvailable ? undefined : 'Acceptance Criteria have not been generated yet.',
    },
    {
      ...ARTIFACT_META.tasks,
      available: tasksAvailable,
      reason: tasksAvailable
        ? undefined
        : tasks?.tasks.length
          ? 'Task dependencies need repair before export.'
          : 'Tasks have not been generated yet.',
    },
  ]
}

export function defaultSelectedArtifacts(
  project: ProjectRecord | null | undefined,
): ExportArtifactKind[] {
  return getExportArtifactInventory(project)
    .filter((artifact) => artifact.available)
    .map((artifact) => artifact.kind)
}

export function resolveEffectiveFormat(
  selectedArtifacts: readonly ExportArtifactKind[],
  requestedFormat: ExportFormat,
): ExportFormat {
  return selectedArtifacts.length === 1 ? 'markdown' : requestedFormat
}

export function artifactRevision(project: ProjectRecord, kind: ExportArtifactKind): string | null {
  switch (kind) {
    case 'prd':
      return project.prdWorkspaceState?.document.documentRevision ?? null
    case 'ac':
      return project.acWorkspaceState?.revision ?? null
    case 'tasks':
      return project.taskWorkspaceState
        ? `${project.taskWorkspaceState.planRevision}:${project.taskWorkspaceState.progressRevision}`
        : null
  }
}

export function buildExportManifest(
  project: ProjectRecord,
  selectedArtifacts: readonly ExportArtifactKind[],
  requestedFormat: ExportFormat,
): ExportManifest {
  const available = new Set(
    getExportArtifactInventory(project)
      .filter((artifact) => artifact.available)
      .map((artifact) => artifact.kind),
  )
  const selected = EXPORT_ARTIFACT_KINDS.filter(
    (kind) => selectedArtifacts.includes(kind) && available.has(kind),
  )
  const format = resolveEffectiveFormat(selected, requestedFormat)
  const artifactRevisions = {
    prd: artifactRevision(project, 'prd'),
    ac: artifactRevision(project, 'ac'),
    tasks: artifactRevision(project, 'tasks'),
  }

  if (selected.length === 0) {
    return {
      projectId: project.id,
      projectName: project.name,
      selectedArtifacts: [],
      requestedFormat,
      format,
      filename: '',
      rootDirectory: null,
      files: [],
      fileCount: 0,
      artifactRevisions,
    }
  }

  if (selected.length === 1) {
    const kind = selected[0]!
    const meta = ARTIFACT_META[kind]
    const name = safeArtifactFilename(project.name, meta.directFilenameSuffix)
    return {
      projectId: project.id,
      projectName: project.name,
      selectedArtifacts: selected,
      requestedFormat,
      format: 'markdown',
      filename: name,
      rootDirectory: null,
      files: [{ artifactKind: kind, name, path: name }],
      fileCount: 1,
      artifactRevisions,
    }
  }

  if (format === 'markdown') {
    const name = combinedFilename(project.name)
    return {
      projectId: project.id,
      projectName: project.name,
      selectedArtifacts: selected,
      requestedFormat,
      format,
      filename: name,
      rootDirectory: null,
      files: [{ artifactKind: 'combined', name, path: name }],
      fileCount: 1,
      artifactRevisions,
    }
  }

  const rootDirectory = packageDirectory(project.name)
  return {
    projectId: project.id,
    projectName: project.name,
    selectedArtifacts: selected,
    requestedFormat,
    format,
    filename: packageFilename(project.name),
    rootDirectory,
    files: selected.map((kind) => ({
      artifactKind: kind,
      name: ARTIFACT_META[kind].packageFilename,
      path: `${rootDirectory}${ARTIFACT_META[kind].packageFilename}`,
    })),
    fileCount: selected.length,
    artifactRevisions,
  }
}

function combineSelectedMarkdown(
  projectName: string,
  selectedFiles: ReadonlyArray<{ kind: ExportArtifactKind; content: string }>,
): string {
  const sections: string[] = [`# ${projectName.trim() || 'Project'} — Project Plan`, '']
  const sectionTitles: Record<ExportArtifactKind, string> = {
    prd: ARTIFACT_DISPLAY_LABELS.prd.fullLabel,
    ac: 'Acceptance Criteria',
    tasks: 'Implementation Tasks',
  }
  for (const file of selectedFiles) {
    sections.push(`## ${sectionTitles[file.kind]}`, '', file.content.trim(), '')
  }
  return `${sections.join('\n').trimEnd()}\n`
}

export async function buildExportSnapshot(
  project: ProjectRecord,
  selectedArtifacts: readonly ExportArtifactKind[],
  requestedFormat: ExportFormat,
): Promise<ExportSnapshot> {
  const manifest = buildExportManifest(project, selectedArtifacts, requestedFormat)
  if (manifest.selectedArtifacts.length === 0) {
    return { ...manifest, files: [] }
  }

  const contents: Partial<Record<ExportArtifactKind, string>> = {}
  if (manifest.selectedArtifacts.includes('prd') && project.prdWorkspaceState?.document) {
    contents.prd = `${serializePrdJsonToMarkdown(projectLegacySpecContent(project.prdWorkspaceState.document.content)).trim()}\n`
  }
  if (manifest.selectedArtifacts.includes('ac') && project.acWorkspaceState) {
    contents.ac = serializeAcToMarkdown(
      project.name,
      project.acWorkspaceState.criteria,
      project.prdWorkspaceState?.document ?? null,
      project.featureCanvasState?.nodes ?? [],
      project.acWorkspaceState.document ?? null,
    )
  }
  if (manifest.selectedArtifacts.includes('tasks') && project.taskWorkspaceState) {
    contents.tasks = serializeTasksToMarkdown(project.name, project.taskWorkspaceState)
  }

  if (manifest.format === 'markdown' && manifest.selectedArtifacts.length > 1) {
    const selectedContents = manifest.selectedArtifacts
      .map((kind) => ({ kind, content: contents[kind] ?? '' }))
      .filter((item) => item.content.length > 0)
    return {
      ...manifest,
      files: manifest.files.map((file) => ({
        ...file,
        content: combineSelectedMarkdown(project.name, selectedContents),
      })),
    }
  }

  return {
    ...manifest,
    files: manifest.files.map((file) => {
      if (file.artifactKind === 'combined') {
        return {
          ...file,
          content: combineSelectedMarkdown(
            project.name,
            manifest.selectedArtifacts.map((kind) => ({
              kind,
              content: contents[kind] ?? '',
            })),
          ),
        }
      }
      return { ...file, content: contents[file.artifactKind] ?? '' }
    }),
  }
}

export function pendingProposalKinds(project: ProjectRecord): ExportArtifactKind[] {
  const pending: ExportArtifactKind[] = []
  if (
    project.prdWorkspaceState?.conversations.some((conversation) =>
      conversation.proposals.some((proposal) => proposal.status === 'ready'),
    )
  ) {
    pending.push('prd')
  }
  if (
    project.acWorkspaceState?.conversations.some((conversation) =>
      conversation.proposals.some((proposal) => proposal.status === 'ready'),
    )
  ) {
    pending.push('ac')
  }
  if (project.taskWorkspaceState?.proposals.some((proposal) => proposal.status === 'ready')) {
    pending.push('tasks')
  }
  return pending
}
