import { useEffect, useId, useRef, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { AlertCircle, Check, Loader2 } from 'lucide-react'
import { getButtonClassName } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import {
  CONTACT_TOPICS,
  getTopicHelperGuidance,
  INITIAL_CONTACT_VALUES,
  validateContactField,
  validateContactForm,
  type ContactFieldErrors,
  type ContactFieldName,
  type ContactFormValues,
  type ContactTopic,
} from '@/features/contact/contact-schema'
import type { ContactSubmissionFailureReason, ContactSubmissionService } from '@/services/contact'
import { serverContactSubmissionService } from '@/services/contact-client'

type SubmissionLifecycle =
  | { status: 'idle' }
  | { status: 'submitting'; requestId: number }
  | { status: 'error'; message: string }
  | { status: 'success' }

export interface ContactFormProps {
  values: ContactFormValues
  onValuesChange: React.Dispatch<React.SetStateAction<ContactFormValues>>
  submitService?: ContactSubmissionService
  formRef?: React.RefObject<HTMLElement | null>
}

/**
 * Contact message form (`CT04 — Contact Form` & FigCraft validation / loading / error / success states).
 * Preserves user values across topic switches, validation failures, and submission errors.
 */
/**
 * Maps the server result union to honest user-facing copy. Only a delivered
 * message reaches the success state; unconfigured delivery is never shown as
 * sent.
 */
function contactErrorMessage(reason: ContactSubmissionFailureReason): string {
  switch (reason) {
    case 'invalid':
      return 'Please check the form and try again.'
    case 'rate-limited':
      return 'Too many messages were sent recently. Please wait a few minutes and try again.'
    case 'unavailable':
      return "Message delivery isn't available right now. Please try again later."
    case 'submission-failed':
      return "Your message couldn't be sent. Please try again."
  }
}

export function ContactForm({
  values,
  onValuesChange,
  submitService = serverContactSubmissionService,
  formRef,
}: ContactFormProps) {
  const headingId = useId()
  const [errors, setErrors] = useState<ContactFieldErrors>({})
  const [hasSubmittedOnce, setHasSubmittedOnce] = useState(false)
  const [lifecycle, setLifecycle] = useState<SubmissionLifecycle>({ status: 'idle' })

  const activeRequestIdRef = useRef(0)
  const isMountedRef = useRef(true)

  const nameInputRef = useRef<HTMLInputElement | null>(null)
  const emailInputRef = useRef<HTMLInputElement | null>(null)
  const subjectInputRef = useRef<HTMLInputElement | null>(null)
  const messageTextareaRef = useRef<HTMLTextAreaElement | null>(null)
  const topicContainerRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
    }
  }, [])

  const isSubmitting = lifecycle.status === 'submitting'
  const helperGuidance = getTopicHelperGuidance(values.topic)

  const updateField = <K extends ContactFieldName>(field: K, nextValue: ContactFormValues[K]) => {
    const updated = { ...values, [field]: nextValue }
    onValuesChange(updated)
    if (hasSubmittedOnce) {
      const nextFieldError = validateContactField(field, updated)
      setErrors((prevErrors) => ({
        ...prevErrors,
        [field]: nextFieldError,
      }))
    }
  }

  const focusFirstInvalidField = (nextErrors: ContactFieldErrors) => {
    if (nextErrors.name) {
      nameInputRef.current?.focus()
    } else if (nextErrors.email) {
      emailInputRef.current?.focus()
    } else if (nextErrors.topic) {
      const trigger = topicContainerRef.current?.querySelector('button')
      trigger?.focus()
    } else if (nextErrors.subject) {
      subjectInputRef.current?.focus()
    } else if (nextErrors.message) {
      messageTextareaRef.current?.focus()
    }
  }

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    if (isSubmitting) {
      return
    }

    setHasSubmittedOnce(true)
    const validation = validateContactForm(values)
    setErrors(validation.errors)

    if (!validation.success) {
      focusFirstInvalidField(validation.errors)
      return
    }

    const requestId = activeRequestIdRef.current + 1
    activeRequestIdRef.current = requestId
    setLifecycle({ status: 'submitting', requestId })

    try {
      const result = await submitService({
        name: values.name.trim(),
        email: values.email.trim(),
        topic: values.topic as ContactTopic,
        subject: values.subject.trim(),
        message: values.message.trim(),
      })

      if (!isMountedRef.current || activeRequestIdRef.current !== requestId) {
        return
      }

      if (result.ok) {
        setErrors({})
        setLifecycle({ status: 'success' })
      } else {
        setLifecycle({
          status: 'error',
          message: contactErrorMessage(result.reason),
        })
      }
    } catch {
      if (!isMountedRef.current || activeRequestIdRef.current !== requestId) {
        return
      }
      setLifecycle({
        status: 'error',
        message: "Your message couldn't be sent. Please try again.",
      })
    }
  }

  const handleSendAnother = () => {
    activeRequestIdRef.current += 1
    onValuesChange({ ...INITIAL_CONTACT_VALUES })
    setErrors({})
    setHasSubmittedOnce(false)
    setLifecycle({ status: 'idle' })
  }

  if (lifecycle.status === 'success') {
    return (
      <section
        ref={formRef}
        aria-live="polite"
        data-testid="contact-success-state"
        className="flex min-h-[311px] flex-col items-center justify-center rounded-[12px] border border-border bg-surface p-8 text-center"
      >
        <span
          aria-hidden="true"
          className="inline-flex size-10 items-center justify-center rounded-full bg-[var(--diff-add-bg)] text-[var(--diff-add-text)]"
        >
          <Check className="size-5 stroke-[2.25]" />
        </span>

        <h2 className="mt-4 text-[24px] font-normal leading-[1.3] tracking-[-0.02em] text-foreground">
          Message sent
        </h2>
        <p className="mt-1.5 text-[15px] text-foreground-secondary">
          Thank you for getting in touch.
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-4">
          <Link to="/help" className={getButtonClassName({ variant: 'secondary', size: 'md' })}>
            Back to help center
          </Link>
          <button
            type="button"
            onClick={handleSendAnother}
            className="cursor-pointer text-[14px] font-medium text-accent-text transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] dark:text-accent-text"
          >
            Send another message
          </button>
        </div>
      </section>
    )
  }

  return (
    <section
      ref={formRef}
      aria-labelledby={headingId}
      className="rounded-[12px] border border-border bg-surface p-6 sm:p-8"
    >
      <h2
        id={headingId}
        className="text-[20px] font-normal leading-[1.3] tracking-[-0.015em] text-foreground"
      >
        Send a message
      </h2>

      {lifecycle.status === 'error' ? (
        <div
          role="alert"
          data-testid="contact-submission-error"
          className="mt-4 flex items-center gap-2.5 rounded-[8px] border border-border bg-surface-subtle px-4 py-3 text-[14px] text-danger-text bg-surface-subtle"
        >
          <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
          <span>{lifecycle.message}</span>
        </div>
      ) : null}

      <form onSubmit={(e) => void handleSubmit(e)} noValidate className="mt-5 space-y-4">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Field label="Name" error={errors.name}>
            <Input
              ref={nameInputRef}
              name="name"
              placeholder="Your name"
              value={values.name}
              disabled={isSubmitting}
              onChange={(event) => updateField('name', event.target.value)}
            />
          </Field>

          <Field label="Email address" error={errors.email}>
            <Input
              ref={emailInputRef}
              name="email"
              type="email"
              placeholder="you@example.com"
              value={values.email}
              disabled={isSubmitting}
              onChange={(event) => updateField('email', event.target.value)}
            />
          </Field>
        </div>

        <div ref={topicContainerRef}>
          <Field label="Topic" error={errors.topic}>
            <Select
              name="topic"
              placeholder="Select a topic"
              options={CONTACT_TOPICS}
              value={values.topic || null}
              disabled={isSubmitting}
              onValueChange={(nextTopic) =>
                updateField('topic', (nextTopic as ContactTopic | null) ?? '')
              }
            />
          </Field>
        </div>

        {helperGuidance ? (
          <div
            data-testid="contact-topic-guidance"
            className="rounded-[8px] border border-border bg-surface-subtle p-3.5 text-[13px] bg-surface-subtle"
          >
            <p className="font-medium text-foreground">{helperGuidance.title}</p>
            {helperGuidance.kind === 'bullets' ? (
              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-foreground-secondary">
                {helperGuidance.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 leading-[1.5] text-foreground-secondary">{helperGuidance.text}</p>
            )}
          </div>
        ) : null}

        <Field label="Subject" error={errors.subject}>
          <Input
            ref={subjectInputRef}
            name="subject"
            placeholder="What do you need help with?"
            value={values.subject}
            disabled={isSubmitting}
            onChange={(event) => updateField('subject', event.target.value)}
          />
        </Field>

        <Field label="Message" error={errors.message}>
          <Textarea
            ref={messageTextareaRef}
            name="message"
            rows={5}
            placeholder="Describe your question or issue..."
            value={values.message}
            disabled={isSubmitting}
            onChange={(event) => updateField('message', event.target.value)}
          />
        </Field>

        <div className="pt-1 flex justify-end">
          {isSubmitting ? (
            <button
              type="submit"
              disabled
              aria-busy="true"
              className="inline-flex h-[40px] cursor-not-allowed items-center justify-center gap-2 rounded-[6px] bg-accent-subtle px-5 text-[14px] font-medium text-accent-foreground bg-accent-subtle dark:text-accent-text"
            >
              <Loader2
                className="size-4 animate-spin motion-reduce:animate-none"
                aria-hidden="true"
              />
              <span>Sending...</span>
            </button>
          ) : (
            <button
              type="submit"
              className={getButtonClassName({ variant: 'primary', size: 'md' })}
            >
              Send message
            </button>
          )}
        </div>
      </form>
    </section>
  )
}
