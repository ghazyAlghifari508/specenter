import { User } from 'lucide-react'
import { useState } from 'react'
import { getAccountInitials } from '@/lib/account-identity'
import { cn } from '@/lib/cn'
import type { AvatarReference } from '@/schemas/account'

export interface AccountAvatarProps {
  name: string
  avatar: AvatarReference | null
  size?: number
  shape?: 'circle' | 'rounded'
  bordered?: boolean
  decorative?: boolean
  className?: string
}

/**
 * Single avatar primitive for profile, Dashboard, and workspace surfaces.
 * Falls back to account initials, then a neutral icon, and never re-requests a
 * failed image until the avatar reference itself changes.
 */
export function AccountAvatar({
  name,
  avatar,
  size = 72,
  shape = 'circle',
  bordered = true,
  decorative = false,
  className,
}: AccountAvatarProps) {
  const [failedDataUrl, setFailedDataUrl] = useState<string | null>(null)
  const initials = getAccountInitials(name)
  const showImage = avatar !== null && failedDataUrl !== avatar.dataUrl
  const label = showImage ? `Profile photo for ${name}` : `Avatar for ${name}`

  return (
    <span
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : label}
      aria-hidden={decorative ? 'true' : undefined}
      className={cn(
        'inline-flex shrink-0 items-center justify-center overflow-hidden bg-surface-secondary text-foreground',
        shape === 'circle' ? 'rounded-full' : 'rounded-[7px]',
        bordered && 'border border-border',
        className,
      )}
      style={{ width: size, height: size, fontSize: Math.max(10, Math.round(size * 0.3)) }}
    >
      {showImage ? (
        <img
          src={avatar.dataUrl}
          alt=""
          className="h-full w-full object-cover"
          onError={() => setFailedDataUrl(avatar.dataUrl)}
        />
      ) : initials !== null ? (
        <span aria-hidden="true" className="font-semibold leading-none">
          {initials}
        </span>
      ) : (
        <User
          aria-hidden="true"
          className="text-foreground-secondary"
          style={{ width: Math.round(size * 0.38), height: Math.round(size * 0.38) }}
        />
      )}
    </span>
  )
}
