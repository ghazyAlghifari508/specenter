import { z } from 'zod'
import { AvatarReferenceSchema } from './account'

export const AuthProviderSchema = z.enum(['google', 'github'])
export type AuthProvider = z.infer<typeof AuthProviderSchema>

export const AuthOutcomeSchema = z.enum([
  'success',
  'authentication-error',
  'network-error',
  'account-conflict',
])
export type AuthOutcome = z.infer<typeof AuthOutcomeSchema>

export const OnboardingStepSchema = z.union([z.literal(1), z.literal(2), z.literal(3)])
export type OnboardingStep = z.infer<typeof OnboardingStepSchema>

export const RoleOptionSchema = z.enum([
  'vibe-coder',
  'software-developer',
  'founder-indie-hacker',
  'student',
  'product-designer',
  'product-manager',
  'other',
])
export type RoleOption = z.infer<typeof RoleOptionSchema>

export const ExperienceLevelSchema = z.enum([
  'just-getting-started',
  'basic-understanding',
  'intermediate',
  'experienced',
])
export type ExperienceLevel = z.infer<typeof ExperienceLevelSchema>

export const CodingToolSchema = z.enum([
  'claude-code',
  'codex',
  'cursor',
  'google-antigravity',
  'opencode',
  'github-copilot',
  'other',
  'none-yet',
])
export type CodingTool = z.infer<typeof CodingToolSchema>

export const PlanningHabitSchema = z.enum([
  'start-coding-directly',
  'write-prompts-or-notes',
  'create-structured-specifications',
  'use-ai-to-generate-a-plan',
  'other',
])
export type PlanningHabit = z.infer<typeof PlanningHabitSchema>

export const SoftwareTypeSchema = z.enum([
  'web-applications',
  'mobile-applications',
  'saas-products',
  'backend-apis',
  'internal-tools',
  'personal-projects',
  'other',
])
export type SoftwareType = z.infer<typeof SoftwareTypeSchema>

export const PlanningGoalSchema = z.enum([
  'define-project-requirements',
  'organize-features',
  'choose-technologies',
  'prepare-coding-agent-instructions',
  'plan-implementation-tasks',
])
export type PlanningGoal = z.infer<typeof PlanningGoalSchema>

export const OnboardingPreferencesSchema = z.object({
  role: RoleOptionSchema.nullable().default(null),
  experienceLevel: ExperienceLevelSchema.nullable().default(null),
  codingTools: z.array(CodingToolSchema).default([]),
  planningHabit: PlanningHabitSchema.nullable().default(null),
  softwareTypes: z.array(SoftwareTypeSchema).default([]),
  planningGoals: z.array(PlanningGoalSchema).default([]),
})
export type OnboardingPreferences = z.infer<typeof OnboardingPreferencesSchema>

export const DEFAULT_ONBOARDING_PREFERENCES: OnboardingPreferences = {
  role: null,
  experienceLevel: null,
  codingTools: [],
  planningHabit: null,
  softwareTypes: [],
  planningGoals: [],
}

function uniqueItems<T extends string>(items: readonly T[]): T[] {
  return Array.from(new Set(items))
}

/**
 * Canonical normalization of onboarding preferences: dedupes multi-select
 * values and keeps `none-yet` mutually exclusive with specific coding tools.
 */
export function normalizeOnboardingPreferences(
  preferences: OnboardingPreferences,
): OnboardingPreferences {
  const dedupedTools = uniqueItems(preferences.codingTools)
  let normalizedTools: CodingTool[] = dedupedTools
  if (dedupedTools.includes('none-yet') && dedupedTools.length > 1) {
    normalizedTools =
      preferences.codingTools[preferences.codingTools.length - 1] === 'none-yet'
        ? ['none-yet']
        : dedupedTools.filter((item) => item !== 'none-yet')
  }

  return {
    role: preferences.role ?? null,
    experienceLevel: preferences.experienceLevel ?? null,
    codingTools: normalizedTools,
    planningHabit: preferences.planningHabit ?? null,
    softwareTypes: uniqueItems(preferences.softwareTypes),
    planningGoals: uniqueItems(preferences.planningGoals),
  }
}

/**
 * Destination after a completed sign-in flow. Completed/skipped accounts go to
 * the intended (sanitized) destination or the workspace; everyone else goes to
 * onboarding with the destination preserved.
 */
export function resolvePostAuthDestination(
  onboardingStatus: OnboardingStatus,
  intendedRedirect?: string | null,
): string {
  const safeRedirect = sanitizeInternalRedirect(intendedRedirect)
  if (onboardingStatus === 'completed' || onboardingStatus === 'skipped') {
    return safeRedirect ?? '/app'
  }
  if (safeRedirect) {
    return `/onboarding?redirect=${encodeURIComponent(safeRedirect)}`
  }
  return '/onboarding'
}

/**
 * Server-validated session identity.
 *
 * `id` is the application account id (the ownership key used by projects and
 * other domains). It is resolved on the server from the authenticated Better
 * Auth user; the browser never supplies it. `isAdmin` is likewise derived from
 * server-owned account state and is never editable from the client.
 */
export const SessionUserSchema = z.object({
  id: z.string().min(1),
  displayName: z.string().min(1),
  email: z.string().email(),
  provider: AuthProviderSchema,
  avatar: AvatarReferenceSchema.nullable(),
  providerAccountId: z.string().min(1),
  providerUsername: z.string().min(1).nullable(),
  profileUpdatedAt: z.string(),
  profileRevision: z.number().int().min(0),
  isAdmin: z.boolean(),
})
export type SessionUser = z.infer<typeof SessionUserSchema>

export const OnboardingStatusSchema = z.enum(['not-started', 'in-progress', 'completed', 'skipped'])
export type OnboardingStatus = z.infer<typeof OnboardingStatusSchema>

/**
 * Client-safe snapshot of the authoritative server session. Hydrated from the
 * server on every document load; it carries no tokens or authentication
 * internals and grants nothing on its own.
 */
export const SessionSnapshotSchema = z.object({
  user: SessionUserSchema,
  onboardingStatus: OnboardingStatusSchema,
  committedPreferences: OnboardingPreferencesSchema.nullable(),
})
export type SessionSnapshot = z.infer<typeof SessionSnapshotSchema>

const DISALLOWED_REDIRECT_PREFIXES = ['/login', '/register', '/onboarding']

function hasControlCharacters(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index)
    if (code < 32 || code === 127) {
      return true
    }
  }
  return false
}

export function sanitizeInternalRedirect(raw?: string | null): string | null {
  if (typeof raw !== 'string') {
    return null
  }

  const trimmed = raw.trim()
  if (
    trimmed.length === 0 ||
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.startsWith('/\\') ||
    hasControlCharacters(trimmed)
  ) {
    return null
  }

  try {
    const parsed = new URL(trimmed, 'https://specenter.local')
    if (parsed.origin !== 'https://specenter.local') {
      return null
    }
    if (
      DISALLOWED_REDIRECT_PREFIXES.some(
        (prefix) => parsed.pathname === prefix || parsed.pathname.startsWith(`${prefix}/`),
      )
    ) {
      return null
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`
  } catch {
    return null
  }
}

export function parseOnboardingStepParam(raw: unknown): OnboardingStep | undefined {
  if (raw === 1 || raw === '1') return 1
  if (raw === 2 || raw === '2') return 2
  if (raw === 3 || raw === '3') return 3
  return undefined
}
