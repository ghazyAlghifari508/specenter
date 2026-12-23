import type { ContactTopic } from '@/features/contact/contact-schema'

/**
 * Shared contact submission contract between the browser form, the server
 * function transport and the server-only implementation.
 */
export interface ContactSubmissionPayload {
  name: string
  email: string
  topic: ContactTopic
  subject: string
  message: string
}

export type ContactSubmissionFailureReason =
  | 'invalid'
  | 'rate-limited'
  | 'unavailable'
  | 'submission-failed'

export type ContactSubmissionResult =
  | { ok: true; referenceId?: string }
  | { ok: false; reason: ContactSubmissionFailureReason }

export type ContactSubmissionService = (
  payload: ContactSubmissionPayload,
) => Promise<ContactSubmissionResult>
