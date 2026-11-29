import { strToU8, zipSync } from 'fflate'
import type { ExportSnapshot } from './export-snapshot'

export function createZipBytes(snapshot: ExportSnapshot): Uint8Array {
  const entries: Record<string, Uint8Array> = {}
  for (const file of snapshot.files) {
    entries[file.path] = strToU8(file.content)
  }
  return zipSync(entries, { level: 6 })
}

export function downloadBlob(blob: Blob, filename: string): void {
  if (typeof window === 'undefined' || typeof URL.createObjectURL !== 'function') {
    throw new Error('Browser downloads are unavailable in this environment.')
  }
  const objectUrl = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = objectUrl
  anchor.download = filename
  anchor.style.display = 'none'
  document.body.appendChild(anchor)
  try {
    anchor.click()
  } finally {
    document.body.removeChild(anchor)
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 0)
  }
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
