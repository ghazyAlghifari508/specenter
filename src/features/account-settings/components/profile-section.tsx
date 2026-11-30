import { AlertCircle } from 'lucide-react'
import type { FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import type { ProfileFormController } from '@/features/account-settings/hooks/use-profile-form'
import type { AccountProfile } from '@/schemas/account'
import { ProfilePhotoControl } from './profile-photo-control'

const FIELD_WIDTH = 'w-full max-w-full md:max-w-[480px] lg:max-w-[460px]'

interface ProfileSectionProps {
  profile: AccountProfile
  form: ProfileFormController
}

export function ProfileSection({ profile, form }: ProfileSectionProps) {
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void form.save()
  }

  return (
    <section aria-labelledby="profile-heading" className="flex flex-col gap-4 md:gap-[18px]">
      <p className="sr-only" role="status" aria-live="polite">
        {form.statusMessage}
      </p>

      <h2
        id="profile-heading"
        className="text-[15px] font-semibold leading-5 text-foreground md:text-[16px] md:leading-[21px] lg:text-[17px] lg:leading-[22px]"
      >
        Profile
      </h2>

      <ProfilePhotoControl name={profile.fullName} form={form} />

      <form
        onSubmit={handleSubmit}
        noValidate
        aria-busy={form.isSaving || undefined}
        className="flex flex-col gap-4 md:gap-[18px]"
      >
        <Field label="Full name" error={form.nameError} className={FIELD_WIDTH}>
          <Input
            ref={form.nameInputRef}
            value={form.fullName}
            onChange={(event) => form.setFullName(event.target.value)}
            autoComplete="name"
            aria-required="true"
            spellCheck={false}
            disabled={form.isSaving}
            className="!h-[40px]"
          />
        </Field>

        <Field
          label="Email address"
          description="Managed by your sign-in provider."
          className={FIELD_WIDTH}
        >
          <Input
            value={profile.email}
            readOnly
            aria-readonly="true"
            autoComplete="email"
            className="!h-[40px] bg-surface-subtle text-foreground-secondary"
          />
        </Field>

        <div className="flex flex-col gap-2">
          <div>
            <Button
              type="submit"
              size="sm"
              className="!h-[33px] px-3.5 text-[13px]"
              disabled={!form.canSave}
              aria-busy={form.isSaving || undefined}
            >
              {form.isSaving ? 'Saving...' : 'Save changes'}
            </Button>
          </div>

          {form.saveError ? (
            <p
              role="alert"
              className="flex items-center gap-1.5 text-[12px] leading-[18px] text-danger-text"
            >
              <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
              <span>{form.saveError}</span>
            </p>
          ) : null}
        </div>
      </form>
    </section>
  )
}
