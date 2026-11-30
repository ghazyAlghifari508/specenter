import { strToU8, zipSync } from 'fflate'
import { downloadBlob } from '@/lib/download-blob'
import type { ExportSnapshot } from './export-snapshot'

export function createZipBytes(snapshot: ExportSnapshot): Uint8Array {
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
