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
