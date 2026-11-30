import { AlertCircle } from 'lucide-react'
import { useId, useRef, type ChangeEvent } from 'react'
import { AccountAvatar } from '@/components/shared/account-avatar'
import { PROFILE_PHOTO_ACCEPT } from '@/features/account-settings/domain/profile-photo'
import type { ProfileFormController } from '@/features/account-settings/hooks/use-profile-form'
import { PhotoPreview } from './photo-preview'

interface ProfilePhotoControlProps {
  name: string
  form: ProfileFormController
}

export function ProfilePhotoControl({ name, form }: ProfilePhotoControlProps) {
  const inputRef = useRef<HTMLInputElement | null>(null)
  const hintId = useId()

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file) {
      void form.handlePhotoFile(file)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3.5 md:gap-4 lg:gap-[18px]">
        <AccountAvatar name={name} avatar={form.avatar} size={72} />

        <div className="flex min-w-0 flex-col gap-1.5">
          <div className="flex flex-col items-start gap-2 md:flex-row md:flex-wrap md:items-center">
            <input
              ref={inputRef}
              type="file"
              accept={PROFILE_PHOTO_ACCEPT}
              className="sr-only"
              tabIndex={-1}
              aria-label="Choose profile photo"
              disabled={form.isSaving}
              aria-describedby={hintId}
              onChange={handleFileChange}
            />
            <button
              type="button"
              aria-describedby={hintId}
              aria-busy={form.isPhotoPreparing || undefined}
              disabled={form.isPhotoPreparing || form.isSaving}
              onClick={() => inputRef.current?.click()}
              className="inline-flex h-[35px] items-center justify-center rounded-[8px] border border-border-strong bg-surface px-3.5 text-[13px] font-medium text-foreground transition-colors hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:pointer-events-none disabled:opacity-50"
            >
              Change photo
            </button>

            {form.avatar !== null ? (
              <button
                type="button"
                disabled={form.isSaving}
                onClick={form.removePhoto}
                className="inline-flex h-[33px] items-center justify-center rounded-[8px] px-3.5 text-[13px] font-medium text-foreground-secondary transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                Remove
              </button>
            ) : null}
          </div>

          <p id={hintId} className="text-[12px] leading-4 text-foreground-muted">
            {form.photoFailure ? 'Previous photo kept' : 'JPG, PNG or WebP'}
          </p>
        </div>
      </div>

      {form.photoErrorMessage ? (
        <div
          role="alert"
          className="flex w-full max-w-[348px] items-start gap-2 rounded-[8px] border border-border bg-surface px-3 py-2.5 text-[12px] leading-[18px] text-danger-text"
        >
          <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          <span>{form.photoErrorMessage}</span>
        </div>
      ) : null}

      {form.preview ? (
        <PhotoPreview
          preview={form.preview}
          name={name}
          disabled={form.isSaving}
          onCancel={form.cancelPreview}
          onApply={form.applyPhoto}
        />
      ) : null}
    </div>
  )
}
