import { useRef, useState } from 'react'
import { PublicContainer } from '@/components/layout/public/public-container'
import { ContactForm } from '@/features/contact/components/contact-form'
import { SupportOptions } from '@/features/contact/components/support-options'
import {
  INITIAL_CONTACT_VALUES,
  type ContactFormValues,
  type ContactTopic,
} from '@/features/contact/contact-schema'
import type { ContactSubmissionService } from '@/services/mock/contact'

export interface ContactPageProps {
  initialTopic?: ContactTopic | ''
  submitService?: ContactSubmissionService
}

/**
 * Full public Contact Page (`07 · Contact`, Desktop 1120px split / Tablet 688px / Mobile 350px).
 * Coordinates Support Options pre-selection while preserving existing entered form values.
 */
export function ContactPage({ initialTopic = '', submitService }: ContactPageProps) {
  const [values, setValues] = useState<ContactFormValues>(() => ({
    ...INITIAL_CONTACT_VALUES,
    topic: initialTopic,
  }))
  const [prevInitialTopic, setPrevInitialTopic] = useState(initialTopic)
  const formContainerRef = useRef<HTMLElement | null>(null)

  if (initialTopic !== prevInitialTopic) {
    setPrevInitialTopic(initialTopic)
    if (initialTopic) {
      setValues((prev) => ({
        ...prev,
        topic: initialTopic,
      }))
    }
  }

  const handleSelectSupportTopic = (topic: ContactTopic) => {
    setValues((prev) => ({
      ...prev,
      topic,
    }))
    formContainerRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' })
  }

  return (
    <div className="bg-background pt-10 pb-14 sm:pt-12 md:pt-14 md:pb-16 lg:pt-16 lg:pb-20">
      <PublicContainer>
        <div className="w-full">
          <header className="border-b border-border pb-7">
            <h1 className="text-[32px] font-normal leading-[1.15] tracking-[-0.03em] text-foreground md:text-[38px] lg:text-[42px]">
              Contact us
            </h1>
            <p className="mt-2.5 text-[16px] leading-[1.55] text-foreground-secondary md:text-[17px]">
              Get help with Specenter or share your feedback.
            </p>
          </header>

          <div className="mt-8 grid grid-cols-1 gap-10 lg:mt-10 lg:grid-cols-[minmax(0,360px)_minmax(0,640px)] lg:justify-between lg:gap-16">
            <SupportOptions
              onSelectBilling={() => handleSelectSupportTopic('billing')}
              onSelectFeedback={() => handleSelectSupportTopic('feedback')}
            />

            <ContactForm
              formRef={formContainerRef}
              values={values}
              onValuesChange={setValues}
              submitService={submitService}
            />
          </div>
        </div>
      </PublicContainer>
    </div>
  )
}
