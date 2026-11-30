import type { AccountProfile, SignInProvider } from '@/schemas/account'
import type { MockSessionUser } from '@/schemas/auth-onboarding'

/**
 * Session records written before F18 carry no provider identifier beyond the
 * mock email. Legacy reads derive a provider username from that email local
 * part rather than inventing a GitHub noreply address.
 */
export function deriveLegacyProviderUsername(
  provider: SignInProvider,
  email: string,
): string | null {
  if (provider !== 'github') {
    return null
  }
  const localPart = email.split('@')[0]?.trim() ?? ''
  return localPart.length > 0 ? localPart : null
}

export function resolveProviderAccountId(user: MockSessionUser): string {
  return user.providerAccountId ?? `${user.provider}:${user.id}`
}

export function resolveProviderUsername(user: MockSessionUser): string | null {
  if (user.providerUsername !== undefined) {
    return user.providerUsername
  }
  return deriveLegacyProviderUsername(user.provider, user.email)
}

export function resolveProviderDisplayIdentifier(user: MockSessionUser): string {
  if (user.provider === 'google') {
    return user.email
  }
  return resolveProviderUsername(user) ?? user.email
}

/** Missing legacy revision marker. Deterministic so query data stays stable. */
export const ACCOUNT_PROFILE_REVISION_FALLBACK = '1970-01-01T00:00:00.000Z'

export function toAccountProfile(user: MockSessionUser): AccountProfile {
  return {
    id: user.id,
    fullName: user.displayName,
    email: user.email,
    avatar: user.avatar ?? null,
    signInProvider: user.provider,
    providerAccountId: resolveProviderAccountId(user),
    providerUsername: resolveProviderUsername(user),
    providerDisplayIdentifier: resolveProviderDisplayIdentifier(user),
    updatedAt: user.profileUpdatedAt ?? ACCOUNT_PROFILE_REVISION_FALLBACK,
    revision: user.profileRevision ?? 0,
  }
}

const MEANINGFUL_CHARACTER = /[\p{L}\p{N}]/u

function firstMeaningfulCharacter(part: string): string | null {
  for (const character of Array.from(part)) {
    if (MEANINGFUL_CHARACTER.test(character)) {
      return character
    }
  }
  return null
}

/**
 * Initials policy: first meaningful character of the leading name component,
 * plus the first meaningful character of the trailing component when the name
 * has more than one component. Unicode code points are never split.
 *
 * Returns null when no usable name character exists so callers can fall back
 * to a neutral icon instead of fabricating identity.
 */
export function getAccountInitials(fullName: string): string | null {
  const parts = fullName
    .normalize('NFC')
    .trim()
    .split(/\s+/u)
    .filter((part) => part.length > 0)

  const meaningfulParts = parts
    .map((part) => firstMeaningfulCharacter(part))
    .filter((character): character is string => character !== null)

  if (meaningfulParts.length === 0) {
    return null
  }

  const first = meaningfulParts[0]
  const last = meaningfulParts[meaningfulParts.length - 1]
  if (first === undefined) {
    return null
  }
  if (last === undefined || meaningfulParts.length === 1) {
    return first.toUpperCase()
  }
  return `${first}${last}`.toUpperCase()
}
