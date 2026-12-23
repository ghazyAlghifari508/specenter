import { createServerFn } from '@tanstack/react-start'
import type { ContactSubmissionResult } from '@/services/contact'

/**
 * Client-callable contact transport. Holds no server logic: the handler
 * imports the server-only implementation dynamically so it is stripped from
 * the client bundle. The server re-validates every field and derives the
 * client bucket from the request; nothing in `data` is trusted as identity.
 */
export const submitContactMessageFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<ContactSubmissionResult> => {
    const { submitContactFromRequest } = await import('@/server/contact/service')
    return submitContactFromRequest(data)
  })
