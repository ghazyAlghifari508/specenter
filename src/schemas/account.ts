import { z } from 'zod'

/**
 * Account profile contract shared by the mock session, Settings, and every
 * surface that renders the signed-in account.
 *
 * The stable account id is the only ownership key. Display fields may change
 * without altering identity, provider association, or project ownership.
 */

export const AvatarMimeTypeSchema = z.enum(['image/jpeg', 'image/png', 'image/webp'])
export type AvatarMimeType = z.infer<typeof AvatarMimeTypeSchema>

/**
 * Bounded local avatar representation. Temporary object URLs are never
 * persisted; only decoded, resized `data:` image payloads are stored.
 *
 * 1,500,000 characters of base64 is roughly 1.1 MB of binary image data, which
 * keeps the synchronous prototype session store comfortably below browser
 * quota while remaining far larger than the 72px rendered avatar.
 */
export const MAX_AVATAR_DATA_URL_LENGTH = 1_500_000
export const MAX_AVATAR_EDGE = 256
export const MAX_AVATAR_BYTES = 1_200_000

export const AvatarReferenceSchema = z.object({
  kind: z.literal('local-image'),
  dataUrl: z
    .string()
    .min(32)
    .max(MAX_AVATAR_DATA_URL_LENGTH)
    .regex(/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/),
  mimeType: AvatarMimeTypeSchema,
  width: z.number().int().min(1).max(2048),
  height: z.number().int().min(1).max(2048),
  byteSize: z.number().int().min(0).max(MAX_AVATAR_BYTES),
})
export type AvatarReference = z.infer<typeof AvatarReferenceSchema>

/** Technical layout/storage limit, not a FigCraft requirement. */
export const ACCOUNT_FULL_NAME_MAX_LENGTH = 80

function hasControlCharacters(value: string): boolean {
  for (const character of value) {
    const codePoint = character.codePointAt(0) ?? 0
    if (codePoint < 32 || codePoint === 127) {
      return true
    }
  }
  return false
}

export type FullNameValidation = { ok: true; value: string } | { ok: false; error: string }

/**
 * Normalize an editable display name without changing its meaning.
 * Only Unicode NFC composition and surrounding whitespace are adjusted.
 */
export function normalizeFullName(raw: string): string {
  return raw.normalize('NFC').trim()
}

export function validateFullName(raw: string): FullNameValidation {
  const value = normalizeFullName(raw)
  if (value.length === 0) {
    return { ok: false, error: 'Enter your name.' }
  }
  if (hasControlCharacters(value)) {
    return { ok: false, error: 'Enter your name.' }
  }
  if (Array.from(value).length > ACCOUNT_FULL_NAME_MAX_LENGTH) {
    return {
      ok: false,
      error: `Use ${ACCOUNT_FULL_NAME_MAX_LENGTH} characters or fewer.`,
    }
  }
  return { ok: true, value }
}

export const SignInProviderSchema = z.enum(['google', 'github'])
export type SignInProvider = z.infer<typeof SignInProviderSchema>

export interface AccountProfile {
  id: string
  fullName: string
  email: string
  avatar: AvatarReference | null
  signInProvider: SignInProvider
  providerAccountId: string
  providerUsername: string | null
  providerDisplayIdentifier: string
  updatedAt: string
  revision: number
}

export function avatarsEqual(left: AvatarReference | null, right: AvatarReference | null): boolean {
  if (left === null || right === null) {
    return left === right
  }
  return left.dataUrl === right.dataUrl && left.mimeType === right.mimeType
}

export function isValidAvatarReference(value: unknown): value is AvatarReference {
  return AvatarReferenceSchema.safeParse(value).success
}
