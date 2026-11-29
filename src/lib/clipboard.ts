export interface ClipboardResult {
  copied: boolean
  method: 'clipboard-api' | 'fallback'
}

/**
 * Uses the browser Clipboard API first, then a selectable textarea fallback.
 * The fallback is intentionally explicit so callers never report success
 * merely because the button was clicked.
 */
export async function copyText(text: string): Promise<ClipboardResult> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return { copied: true, method: 'clipboard-api' }
    } catch {
      // Fall through to the DOM fallback.
    }
  }

  if (typeof document === 'undefined') {
    throw new Error('Clipboard is unavailable in this environment.')
  }

  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.setAttribute('readonly', '')
  textarea.style.position = 'fixed'
  textarea.style.left = '-9999px'
  textarea.style.top = '0'
  document.body.appendChild(textarea)
  textarea.select()
  try {
    const copied = document.execCommand('copy')
    if (!copied) {
      throw new Error('The browser rejected the clipboard operation.')
    }
    return { copied: true, method: 'fallback' }
  } finally {
    document.body.removeChild(textarea)
  }
}
