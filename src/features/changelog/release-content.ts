export type ReleaseCategory = 'feature' | 'improvement' | 'bug-fix'
export type ReleaseFilter = 'all' | ReleaseCategory
export type ReleaseArtworkKind = 'feature-canvas' | 'task-canvas' | 'document-diff'

export interface ReleaseEntry {
  id: string
  category: ReleaseCategory
  displayDate: string
  version?: string
  title: string
  description?: string
  highlights?: readonly string[]
  artwork?: ReleaseArtworkKind
  guideSlug?: string
}

export interface ChangelogFilterOption {
  id: ReleaseFilter
  label: string
}

export const CHANGELOG_FILTERS: readonly ChangelogFilterOption[] = [
  { id: 'all', label: 'All' },
  { id: 'feature', label: 'Features' },
  { id: 'improvement', label: 'Improvements' },
  { id: 'bug-fix', label: 'Bug fixes' },
] as const

/**
 * Sample prototype release fixtures from FigCraft `06 · Changelog` (`17468`).
 * Dates ("November 2026", "October 2026") and versions ("Version 0.x.x") are illustrative placeholders only.
 */
export const CHANGELOG_RELEASES: readonly ReleaseEntry[] = [
  {
    id: 'release-feature-canvas',
    category: 'feature',
    displayDate: 'November 2026',
    version: 'Version 0.x.x',
    title: 'A dedicated canvas for your project features',
    description:
      'Feature Canvas presents the generated hierarchy and lets you request AI revisions, review the proposal, and apply or discard changes before generating product requirements.',
    artwork: 'feature-canvas',
    highlights: [
      'Review the feature hierarchy.',
      'Inspect modules, features, and subfeatures.',
      'Request a change with selected feature context.',
      'Review the proposal before applying it.',
    ],
    guideSlug: 'organize-features',
  },
  {
    id: 'release-task-canvas',
    category: 'feature',
    displayDate: 'November 2026',
    version: 'Version 0.x.x',
    title: 'Implementation tasks with dependencies',
    description:
      'Task Canvas presents read-only implementation tasks and prerequisites. Request AI changes and review the proposal before it updates the plan.',
    artwork: 'task-canvas',
    highlights: [
      'Inspect task prerequisites and parallel paths.',
      'Review task identifiers before export.',
    ],
    guideSlug: 'work-with-task-dependencies',
  },
  {
    id: 'release-ai-diff-review',
    category: 'improvement',
    displayDate: 'October 2026',
    version: 'Version 0.x.x',
    title: 'Review changes before updating a document',
    description:
      'Inspect proposed AI-assisted revisions in a clear document diff before applying or discarding changes.',
    artwork: 'document-diff',
  },
  {
    id: 'release-workspace-fixes',
    category: 'bug-fix',
    displayDate: 'October 2026',
    title: 'Workspace interaction improvements',
    highlights: [
      'Improved consistency of AI proposal review controls.',
      'Refined project navigation states.',
      'Addressed minor layout issues.',
    ],
  },
] as const

export function getReleaseCategoryLabel(category: ReleaseCategory): string {
  switch (category) {
    case 'feature':
      return 'Feature'
    case 'improvement':
      return 'Improvement'
    case 'bug-fix':
      return 'Bug fix'
  }
}

export function filterReleases(
  releases: readonly ReleaseEntry[],
  filter: ReleaseFilter,
): readonly ReleaseEntry[] {
  if (filter === 'all') {
    return releases
  }
  return releases.filter((entry) => entry.category === filter)
}
