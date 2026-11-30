import {
  avatarsEqual,
  normalizeFullName,
  validateFullName,
  type AccountProfile,
  type AvatarReference,
} from '@/schemas/account'

export interface ProfileDraft {
  fullName: string
  avatar: AvatarReference | null
}

export type ResolvedProfileDraft =
  | { ok: true; fullName: string; avatar: AvatarReference | null }
  | { ok: false; error: string }

export function createProfileDraft(profile: AccountProfile): ProfileDraft {
  return { fullName: profile.fullName, avatar: profile.avatar }
}

/**
 * Dirty detection compares the normalized draft against the committed profile.
 * It covers the name and the staged avatar (including intentional removal),
 * and trims only surrounding whitespace so cosmetic edits are not dirty.
 */
export function isProfileDraftDirty(draft: ProfileDraft, profile: AccountProfile): boolean {
  return (
    normalizeFullName(draft.fullName) !== normalizeFullName(profile.fullName) ||
    !avatarsEqual(draft.avatar, profile.avatar)
  )
}

export function resolveProfileDraft(draft: ProfileDraft): ResolvedProfileDraft {
  const validation = validateFullName(draft.fullName)
  if (!validation.ok) {
    return validation
  }
  return { ok: true, fullName: validation.value, avatar: draft.avatar }
}
