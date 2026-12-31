import type { ProjectDesignDirection } from '@/schemas/design'

/**
 * Human-facing names for recorded design-system presets. Internal preset ids
 * (e.g. `web-app-default`) are never rendered to users (R38.35.2 §1).
 */
const PRESET_DISPLAY_NAMES: Record<string, string> = {
  'web-app-default': 'Web App',
  'mobile-app-default': 'Mobile App',
  'cross-platform-default': 'Cross-Platform',
  'app-default': 'App',
  'commerce-warm': 'Commerce',
  'booking-calm': 'Booking',
  editorial: 'Editorial',
  'finance-steady': 'Finance',
}

function humanizeIdentifier(identifier: string): string {
  const words = identifier
    .replace(/[-_]+/g, ' ')
    .split(' ')
    .map((word) => word.trim())
    .filter((word) => word.length > 0 && word.toLowerCase() !== 'default')
  if (words.length === 0) return 'Design system'
  return words.map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(' ')
}

function designSystemDisplayName(presetId: string): string {
  return PRESET_DISPLAY_NAMES[presetId] ?? humanizeIdentifier(presetId)
}

/**
 * User-facing source presentation for the recorded direction (§9/§10):
 * never misrepresent an automatically resolved direction as a selected
 * preset, and never render internal preset/template ids raw.
 */
export function designSystemSourcePresentation(direction: ProjectDesignDirection): {
  name: string
  caption: string
} {
  if (direction.websiteTemplate) {
    return { name: humanizeIdentifier(direction.websiteTemplate), caption: 'Website reference' }
  }
  if (direction.source === 'deterministic-default') {
    return { name: 'Automatic', caption: 'Project visual direction' }
  }
  return { name: designSystemDisplayName(direction.designSystemPreset), caption: 'Design system' }
}
