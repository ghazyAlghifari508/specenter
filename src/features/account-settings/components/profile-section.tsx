import { AlertCircle } from 'lucide-react'
import { useId, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Separator } from '@/components/ui/separator'
import type { ProfileFormController } from '@/features/account-settings/hooks/use-profile-form'
import type { AccountProfile } from '@/schemas/account'
import { AccountSettingRow } from './account-setting-row'
import { ProfilePhotoControl } from './profile-photo-control'

interface ProfileSectionProps {
  profile: AccountProfile
  form: ProfileFormController
}

export function ProfileSection({ profile, form }: ProfileSectionProps) {
  const nameHintId = useId()
  const photoHintId = useId()

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void form.save()
  }

  return (
    <section aria-labelledby="profile-heading" className="flex flex-col gap-5">
      <p className="sr-only" role="status" aria-live="polite">
        {form.statusMessage}
      </p>

      <h2 id="profile-heading" className="text-[16px] font-semibold leading-[22px] text-foreground">
        Profile
      </h2>

      <AccountSettingRow
        label="Profile photo"
        description={<span id={photoHintId}>JPG, PNG or WebP.</span>}
      >
        <ProfilePhotoControl name={profile.fullName} form={form} hintId={photoHintId} />
      </AccountSettingRow>

      <Separator className="bg-border-subtle" />

      <form
        onSubmit={handleSubmit}
        noValidate
        aria-busy={form.isSaving || undefined}
        className="flex flex-col gap-3"
      >
        <AccountSettingRow
          label={<label htmlFor="account-full-name">Full name</label>}
          description={<span id={nameHintId}>Your name across Specenter.</span>}
        >
          <div className="flex flex-col gap-3">
            <Input
              id="account-full-name"
              ref={form.nameInputRef}
              value={form.fullName}
              onChange={(event) => form.setFullName(event.target.value)}
              autoComplete="name"
              aria-required="true"
              aria-describedby={nameHintId}
              spellCheck={false}
              disabled={form.isSaving}
              className="!h-9"
            />

            {form.nameError ? (
              <p
                role="alert"
                className="flex items-center gap-1.5 text-[12px] leading-[18px] text-danger-text"
              >
                <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
                <span>{form.nameError}</span>
              </p>
            ) : null}

            <div className="flex justify-end">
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
        </AccountSettingRow>
      </form>
    </section>
  )
}
