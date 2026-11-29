import { z } from 'zod'

export type ContactTopic = 'general' | 'technical' | 'account' | 'billing' | 'feedback'

export interface ContactTopicOption {
  value: ContactTopic
  label: string
}

export const CONTACT_TOPICS: readonly ContactTopicOption[] = [
  { value: 'general', label: 'General question' },
  { value: 'technical', label: 'Technical issue' },
  { value: 'account', label: 'Account & workspace' },
  { value: 'billing', label: 'Billing & usage' },
  { value: 'feedback', label: 'Product feedback' },
] as const

const CONTACT_TOPIC_VALUES: readonly ContactTopic[] = CONTACT_TOPICS.map((t) => t.value)

export interface ContactFormValues {
  name: string
  email: string
  topic: ContactTopic | ''
  subject: string
  message: string
}

export type ContactFieldName = keyof ContactFormValues
export type ContactFieldErrors = Partial<Record<ContactFieldName, string>>

export const INITIAL_CONTACT_VALUES: ContactFormValues = {
  name: '',
  email: '',
  topic: '',
  subject: '',
  message: '',
}

export function parseContactTopicParam(raw: unknown): ContactTopic | '' {
  if (typeof raw !== 'string') {
    return ''
  }
  return CONTACT_TOPIC_VALUES.includes(raw as ContactTopic) ? (raw as ContactTopic) : ''
}

export const contactFormSchema = z.object({
  name: z.string().trim().min(1, 'Enter your name.'),
  email: z.string().trim().email('Enter a valid email address.'),
  topic: z
    .string()
    .refine(
      (value): value is ContactTopic => CONTACT_TOPIC_VALUES.includes(value as ContactTopic),
      'Select a topic.',
    ),
  subject: z.string().trim().min(1, 'Enter a subject.'),
  message: z.string().trim().min(1, 'Enter a message.'),
})

export function validateContactForm(values: ContactFormValues): {
  success: boolean
  errors: ContactFieldErrors
} {
  const parsed = contactFormSchema.safeParse(values)
  if (parsed.success) {
    return { success: true, errors: {} }
  }

  const errors: ContactFieldErrors = {}
  for (const issue of parsed.error.issues) {
    const field = issue.path[0] as ContactFieldName | undefined
    if (field && !errors[field]) {
      errors[field] = issue.message
    }
  }
  return { success: false, errors }
}

export function validateContactField(
  field: ContactFieldName,
  values: ContactFormValues,
): string | undefined {
  const result = validateContactForm(values)
  return result.errors[field]
}

export type TopicHelperGuidance =
  | {
      kind: 'bullets'
      title: string
      items: readonly string[]
    }
  | {
      kind: 'note'
      title: string
      text: string
    }

/**
 * Returns source-defined contextual helper guidance (`18787` / `36326`).
 * `general` and `account` have no extra helper box.
 */
export function getTopicHelperGuidance(topic: ContactTopic | ''): TopicHelperGuidance | null {
  switch (topic) {
    case 'technical':
      return {
        kind: 'bullets',
        title: 'Technical issue',
        items: ['What happened', 'What you expected to happen', 'Steps to reproduce'],
      }
    case 'billing':
      return {
        kind: 'note',
        title: 'Billing & usage',
        text: 'Include your workspace name or plan context without sharing payment card details.',
      }
    case 'feedback':
      return {
        kind: 'note',
        title: 'Product feedback',
        text: 'Share what you were trying to accomplish and where the workflow felt unclear or slow.',
      }
    default:
      return null
  }
}
