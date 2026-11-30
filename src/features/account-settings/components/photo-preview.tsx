import { AccountAvatar } from '@/components/shared/account-avatar'
import { Button } from '@/components/ui/button'
import type { ProfilePhotoPreview } from '@/features/account-settings/domain/profile-photo'

interface PhotoPreviewProps {
  preview: ProfilePhotoPreview
  name: string
  disabled?: boolean
  onCancel: () => void
  onApply: () => void
}

/**
 * Preview uses the already-decoded, resized data URL. No object URL is kept,
 * so there is nothing to revoke after cancel, replacement, or unmount.
 */
export function PhotoPreview({
  preview,
  name,
  disabled = false,
  onCancel,
  onApply,
}: PhotoPreviewProps) {
  return (
    <div className="flex w-full max-w-[380px] flex-col gap-3.5 rounded-[10px] border border-border bg-surface p-4 md:p-5">
      <div className="flex items-center gap-4 rounded-[8px] border border-border bg-surface-subtle p-3.5">
        <AccountAvatar name={name} avatar={preview.avatar} size={72} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-medium leading-[17px] text-foreground">
            {preview.fileName}
          </p>
          <p className="text-[12px] leading-4 text-foreground-secondary">Ready to apply</p>
        </div>
      </div>

      <div className="flex items-center justify-end gap-2">
        <Button
          variant="secondary"
          size="sm"
          className="!h-[35px]"
          disabled={disabled}
          onClick={onCancel}
        >
          Cancel
        </Button>
        <Button size="sm" className="!h-[33px]" disabled={disabled} onClick={onApply}>
          Apply photo
        </Button>
      </div>
    </div>
  )
}
