/** Case-sensitive prototype confirmation policy for simulated deletion. */
export const ACCOUNT_DELETION_CONFIRMATION = 'DELETE'

export const DELETION_CONFIRMATION_ERROR = 'Type DELETE to confirm.'

export function isDeletionConfirmationValid(value: string): boolean {
  return value === ACCOUNT_DELETION_CONFIRMATION
}

export type DeletionFailureKind = 'unchanged' | 'partial' | 'stale'

export function resolveDeletionFailure(kind: DeletionFailureKind): {
  message: string
  retryLabel: string
} {
  if (kind === 'partial') {
    return {
      message:
        "Couldn't delete your account, and some local prototype data may have changed. Reload the page before trying again.",
      retryLabel: 'Reload page',
    }
  }
  if (kind === 'stale') {
    return {
      message: 'Your account changed while deleting. Reload the page and try again.',
      retryLabel: 'Try again',
    }
  }
  return {
    message: "Couldn't delete your account. Your account and projects are unchanged.",
    retryLabel: 'Try again',
  }
}
