import { strToU8, zipSync } from 'fflate'
import { downloadBlob } from '@/lib/download-blob'
import type { ProjectRecord } from '@/schemas/project'
import {
  buildExportSnapshot,
  defaultSelectedArtifacts,
  getExportArtifactInventory,
  type ExportSnapshot,
} from './export-snapshot'
import { readExportPreference } from './export-preference'
import { packageDirectory, packageFilename } from './filenames'

export interface PreparedProjectArchive {
  snapshot: ExportSnapshot
  zipBytes: Uint8Array | null
  markdown: string | null
}

export async function prepareProjectArchive(
  project: ProjectRecord,
): Promise<PreparedProjectArchive> {
  const availableArtifacts = defaultSelectedArtifacts(project)
  const preferredArtifacts = readExportPreference(project.id)?.selected
  const selectedArtifacts = (preferredArtifacts ?? availableArtifacts).filter((kind) =>
    availableArtifacts.includes(kind),
  )
  if (selectedArtifacts.length === 0) {
    throw new Error('No exportable planning files are available.')
  }

  const snapshot = await buildExportSnapshot(project, selectedArtifacts, 'zip')
  if (snapshot.files.length === 0) {
    throw new Error('No exportable planning files were produced.')
  }

  if (snapshot.format === 'markdown' && snapshot.selectedArtifacts.length === 1) {
    const artifactKind = snapshot.selectedArtifacts[0]!
    const artifact = getExportArtifactInventory(project).find(
      (item) => item.kind === artifactKind && item.available,
    )
    if (!artifact) {
      throw new Error('The selected planning file is no longer available.')
    }
    const directory = packageDirectory(project.name)
    snapshot.format = 'zip'
    snapshot.filename = packageFilename(project.name)
    snapshot.rootDirectory = directory
    snapshot.files = snapshot.files.map((file) => ({
      ...file,
      name: artifact.packageFilename,
      path: `${directory}${artifact.packageFilename}`,
    }))
  }

  return {
    snapshot,
    zipBytes: snapshot.format === 'zip' ? createZipBytes(snapshot) : null,
    markdown: snapshot.format === 'markdown' ? (snapshot.files[0]?.content ?? null) : null,
  }
}

export function downloadPreparedProjectArchive(prepared: PreparedProjectArchive): void {
  if (prepared.snapshot.format === 'zip') {
    if (!prepared.zipBytes) {
      throw new Error('ZIP output is unavailable.')
    }
    downloadBytes(prepared.snapshot.filename, prepared.zipBytes, 'application/zip')
    return
  }
  if (prepared.markdown === null) {
    throw new Error('Markdown output is unavailable.')
  }
  downloadMarkdown(prepared.snapshot.filename, prepared.markdown)
}

export function createZipBytes(snapshot: {
  files: ReadonlyArray<{ path: string; content: string }>
}): Uint8Array {
  const entries: Record<string, Uint8Array> = {}
  for (const file of snapshot.files) {
    entries[file.path] = strToU8(file.content)
  }
  return zipSync(entries, { level: 6 })
}

export function downloadMarkdown(filename: string, content: string): void {
  downloadBlob(new Blob([content], { type: 'text/markdown;charset=utf-8' }), filename)
}

export function downloadBytes(
  filename: string,
  bytes: Uint8Array,
  mime = 'application/octet-stream',
): void {
  downloadBlob(new Blob([bytes as unknown as BlobPart], { type: mime }), filename)
}
