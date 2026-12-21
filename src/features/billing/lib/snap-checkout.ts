/**
 * Snap checkout script loader.
 *
 * The Snap script is loaded at most once per Client Key / environment and then
 * reused. A load failure is reported honestly: callers must never show a fake
 * payment success when the provider UI could not open.
 */

interface SnapPaymentResult {
  order_id?: string
  transaction_status?: string
  status_code?: string
  status_message?: string
  transaction_id?: string
  payment_type?: string
}

export interface SnapCallbacks {
  onSuccess?: (result: SnapPaymentResult) => void
  onPending?: (result: SnapPaymentResult) => void
  onError?: (result: SnapPaymentResult) => void
  onClose?: () => void
}

interface SnapGlobal {
  pay: (token: string, callbacks?: SnapCallbacks) => void
}

declare global {
  interface Window {
    snap?: SnapGlobal
  }
}

export class SnapScriptError extends Error {
  constructor() {
    super('The payment checkout could not be opened.')
    this.name = 'SnapScriptError'
  }
}

let scriptState: {
  clientKey: string
  isProduction: boolean
  promise: Promise<void>
} | null = null

export function isSnapLoaded(): boolean {
  return typeof window !== 'undefined' && window.snap !== undefined
}

export function loadSnapScript(config: {
  clientKey: string
  isProduction: boolean
}): Promise<void> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new SnapScriptError())
  }
  if (window.snap) {
    return Promise.resolve()
  }
  if (
    scriptState &&
    scriptState.clientKey === config.clientKey &&
    scriptState.isProduction === config.isProduction
  ) {
    return scriptState.promise
  }

  const promise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-snap-checkout]')
    const script = existing ?? document.createElement('script')
    script.setAttribute('data-snap-checkout', 'true')
    script.setAttribute('data-client-key', config.clientKey)
    script.src = config.isProduction
      ? 'https://app.midtrans.com/snap/snap.js'
      : 'https://app.sandbox.midtrans.com/snap/snap.js'
    script.async = true
    const handleLoad = () => resolve()
    const handleError = () => reject(new SnapScriptError())
    script.addEventListener('load', handleLoad, { once: true })
    script.addEventListener('error', handleError, { once: true })
    if (!existing) {
      document.head.appendChild(script)
    }
  })

  scriptState = { ...config, promise }
  return promise
}

/** Opens the hosted Snap checkout. Requires a successfully loaded script. */
export function payWithSnap(token: string, callbacks: SnapCallbacks): void {
  if (typeof window === 'undefined' || !window.snap) {
    throw new SnapScriptError()
  }
  window.snap.pay(token, callbacks)
}

/** Test-only reset so script-loading state never leaks between tests. */
export function resetSnapScriptStateForTests(): void {
  scriptState = null
  if (typeof document !== 'undefined') {
    document.querySelectorAll('script[data-snap-checkout]').forEach((script) => {
      script.remove()
    })
  }
  if (typeof window !== 'undefined') {
    delete window.snap
  }
}
