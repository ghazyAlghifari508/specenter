import type { ConfirmedDiscoveryContext, DiscoveryDraft } from '@/schemas/discovery'
import type { ProjectPlatform } from '@/schemas/project'
import type { ProjectTechStackDraft } from '@/schemas/tech-stack'

/**
 * Strong platform signals used only for legacy rows persisted before
 * `projects.platform` existed. A responsive/mobile-first website is a Web
 * project, so ambiguous phrasing is never treated as native mobile intent.
 */
const MOBILE_APP_SIGNAL =
  /\b(native mobile|mobile application|mobile app|android app|ios app|iphone app|ipad app|smartphone app|app store|play store|react native|expo app|swiftui|jetpack compose)\b/i
const MOBILE_OS_SIGNAL = /\b(android|ios|iphone|ipad|smartphone)\b/i
const WEB_APP_SIGNAL =
  /\b(web application|web app|web platform|browser-based|browser based|responsive web|website|web portal|web dashboard|saas dashboard)\b/i

export interface LegacyProjectPlatformInput {
  name?: string
  description?: string
  confirmedDiscovery?: ConfirmedDiscoveryContext | null
  discoveryDraft?: DiscoveryDraft | null
  techStackDraft?: ProjectTechStackDraft | null
}

/**
 * Resolves the platform of a legacy project that predates the explicit
 * `platform` column. Explicit stored tech-stack choices win, then the project
 * idea/Discovery text, and only an evidence-free legacy project falls back to
 * the Web default. An existing mobile project is never silently reinterpreted
 * as Web.
 */
export function resolveLegacyProjectPlatform(input: LegacyProjectPlatformInput): ProjectPlatform {
  const draft = input.techStackDraft
  if (draft) {
    const selectedCategories = new Set(
      draft.selections
        .filter((selection) => selection.technologyId !== null)
        .map((selection) => selection.categoryId),
    )
    if (selectedCategories.has('mobile-framework')) {
      return 'mobile'
    }
    if (selectedCategories.has('frontend') || selectedCategories.has('framework')) {
      return 'web'
    }
  }

  const text = [
    input.name ?? '',
    input.description ?? '',
    input.confirmedDiscovery?.projectName ?? '',
    input.confirmedDiscovery?.ideaText ?? '',
    input.confirmedDiscovery?.analysisSummary ?? '',
    ...(input.confirmedDiscovery?.items.map((item) => item.displayValue) ?? []),
    input.discoveryDraft?.ideaText ?? '',
    input.discoveryDraft?.analysisSummary ?? '',
  ]
    .join(' ')
    .trim()

  if (MOBILE_APP_SIGNAL.test(text)) {
    return 'mobile'
  }
  if (WEB_APP_SIGNAL.test(text)) {
    return 'web'
  }
  if (MOBILE_OS_SIGNAL.test(text)) {
    return 'mobile'
  }
  return 'web'
}
