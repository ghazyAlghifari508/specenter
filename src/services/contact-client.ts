import type { ContactSubmissionService } from '@/services/contact'
import { submitContactMessageFn } from '@/services/contact-functions'

/**
 * Production contact submission adapter.
 *
 * The server function result is already an explicit union; a transport
 * failure is mapped to the same honest failure the UI understands instead of
 * being shown as a successful submission.
 */
export const serverContactSubmissionService: ContactSubmissionService = async (payload) => {
  try {
    return await submitContactMessageFn({ data: payload })
  } catch {
    return { ok: false, reason: 'submission-failed' }
  }
}
