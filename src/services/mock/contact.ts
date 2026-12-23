import type { ContactSubmissionService } from '@/services/contact'

export type {
  ContactSubmissionFailureReason,
  ContactSubmissionPayload,
  ContactSubmissionResult,
  ContactSubmissionService,
} from '@/services/contact'

/**
 * Test-only simulated Contact submission boundary.
 *
 * Retained for isolated UI tests. Production uses the server-backed adapter
 * `serverContactSubmissionService`; this fixture performs no network request
 * and must never be presented as a real delivery.
 */
export const submitContactMessage: ContactSubmissionService = async () => {
  await new Promise<void>((resolve) => {
    setTimeout(resolve, 160)
  })
  return { ok: true }
}
