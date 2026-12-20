import type { SessionUser } from '@/schemas/auth-onboarding'

/**
 * Account display initials for avatar UI, preserving Unicode safety.
 *
 * Returns null when no usable name character exists so callers fall back to a
 * neutral icon instead of rendering an empty avatar.
 */
export function getAccountInitials(name: string): string | null {
  const components = name.trim().split(/\s+/).filter(Boolean)
  if (components.length === 0) {
    return null
  }
  if (components.length === 1) {
    return Array.from(components[0] ?? '')[0]?.toUpperCase() ?? ''
  }
  const first = Array.from(components[0] ?? '')[0] ?? ''
  const last = Array.from(components[components.length - 1] ?? '')[0] ?? ''
  return `${first}${last}`.toUpperCase()
}

/** Identity reference shown in account surfaces for a signed-in user. */
export function toAccountIdentity(user: SessionUser | null): {
  id: string
  displayName: string
  email: string
  avatar: SessionUser['avatar']
} | null {
  if (!user) {
    return null
  }
  return {
    id: user.id,
    displayName: user.displayName,
    email: user.email,
    avatar: user.avatar ?? null,
  }
}
