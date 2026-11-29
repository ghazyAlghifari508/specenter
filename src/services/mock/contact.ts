import type { ContactTopic } from '@/features/contact/contact-schema'

export interface ContactSubmissionPayload {
  name: string
  email: string
  topic: ContactTopic
  subject: string
  message: string
}

export type ContactSubmissionResult = { ok: true } | { ok: false; reason: 'submission-failed' }

export type ContactSubmissionService = (
  payload: ContactSubmissionPayload,
) => Promise<ContactSubmissionResult>

/**
 * Frontend-only simulated Contact submission boundary.
 * Performs no network requests, transmits zero personal data externally,
 * persists nothing to storage, and avoids logging raw form fields.
 */
export const submitContactMessage: ContactSubmissionService = async () => {
  await new Promise<void>((resolve) => {
    setTimeout(resolve, 160)
  })
  return { ok: true }
}
