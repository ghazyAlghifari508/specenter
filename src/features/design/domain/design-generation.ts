import type {
  FeatureHierarchyNode,
  ProjectFeatureCanvasState,
} from '@/features/feature-canvas/domain/hierarchy-schema'
import {
  resolveConfirmedCapabilities,
  type ConfirmedPlatform,
} from '@/features/tech-stack/domain/stack-capabilities'
import type { AcceptanceCriterion } from '@/schemas/ac'
import type { DesignScreen, ProjectDesignDirection } from '@/schemas/design'
import type { ProjectRecord } from '@/schemas/project'
import type { SavedWireframeScreen } from '@/features/wireframe/domain/wireframe-source'
import { computeInitialPositions } from './canvas-layout'
import { buildScreenHtml, resolveFrameDisplaySize } from './frame-document'
import { buildScreenNavigation } from './prototype-navigation'

type DesignDirectionSource = Pick<
  ProjectRecord,
  'id' | 'designDirection' | 'techStackDraft' | 'featureCanvasState'
>

/**
 * Resolves the Design Direction for generation. A recorded project
 * selection wins; otherwise a deterministic automatic direction is
 * derived from the detected project domain (commerce, booking,
 * editorial, finance) and the confirmed platform — never one
 * universal blue-and-white fallback for every project (§6). The
 * automatic direction is honestly labelled `deterministic-default`;
 * this prototype must never claim it was AI-generated or
 * user-selected.
 */
export function resolveDesignDirection(project: DesignDirectionSource): ProjectDesignDirection {
  const recorded = project.designDirection
  if (recorded) {
    return {
      ...recorded,
      typography: { ...recorded.typography },
      colorPalette: { ...recorded.colorPalette },
      tokens: { ...recorded.tokens },
      guidelines: [...recorded.guidelines],
    }
  }

  const platform = resolveConfirmedCapabilities(project).platform
  const haystack = (project.featureCanvasState?.nodes ?? [])
    .map((node) => `${node.title} ${node.description}`)
    .join(' ')
    .toLowerCase()
  const guidelines = [
    'Keep the primary action visible on every screen.',
    'Use consistent spacing and alignment across screens.',
    'Label every interactive element clearly.',
  ]
  type AutomaticPreset = {
    presetId: string
    typography: ProjectDesignDirection['typography']
    colorPalette: ProjectDesignDirection['colorPalette']
    tokens: ProjectDesignDirection['tokens']
    presetGuidelines: string[]
  }
  const commercePreset: AutomaticPreset = {
    presetId: 'commerce-warm',
    typography: { primary: 'Georgia', fallback: 'serif' },
    colorPalette: {
      primary: '#c2410c',
      background: '#fff9f2',
      surface: '#ffffff',
      onSurface: '#292524',
    },
    tokens: { radius: '12px', spacing: '18px', 'font-size-base': '16px' },
    presetGuidelines: [
      'Lead with the products: large imagery and clear prices.',
      'Keep Add-to-cart reachable on every product card.',
      'Use the warm accent for calls to action, not decoration.',
    ],
  }
  const bookingPreset: AutomaticPreset = {
    presetId: 'booking-calm',
    typography: { primary: 'Inter', fallback: 'system-ui, sans-serif' },
    colorPalette: {
      primary: '#0f766e',
      background: '#f6fbf9',
      surface: '#ffffff',
      onSurface: '#17302b',
    },
    tokens: { radius: '14px', spacing: '18px', 'font-size-base': '16px' },
    presetGuidelines: [
      'Make the next available time obvious.',
      'Echo the chosen service, date, and time before confirming.',
      'Keep scheduling controls large enough for touch.',
    ],
  }
  const editorialPreset: AutomaticPreset = {
    presetId: 'editorial',
    typography: { primary: 'Georgia', fallback: 'serif' },
    colorPalette: {
      primary: '#1c1917',
      background: '#faf8f5',
      surface: '#ffffff',
      onSurface: '#1c1917',
    },
    tokens: { radius: '4px', spacing: '20px', 'font-size-base': '17px' },
    presetGuidelines: [
      'Let typography and imagery carry the layout.',
      'Use generous whitespace around featured work.',
      'Keep chrome quiet so content leads.',
    ],
  }
  const financePreset: AutomaticPreset = {
    presetId: 'finance-steady',
    typography: { primary: 'Inter', fallback: 'system-ui, sans-serif' },
    colorPalette: {
      primary: '#047857',
      background: '#f7f9fb',
      surface: '#ffffff',
      onSurface: '#0f172a',
    },
    tokens: { radius: '8px', spacing: '16px', 'font-size-base': '16px' },
    presetGuidelines: [
      'Numbers must align in stable columns.',
      'Status must never be conveyed by color alone.',
      'Keep destructive actions visually distinct.',
    ],
  }
  const domainPresets: readonly { pattern: RegExp; preset: AutomaticPreset }[] = [
    {
      pattern: /\b(shop|store|commerce|marketplace|retail|boutique|catalog)\b/,
      preset: commercePreset,
    },
    {
      pattern: /\b(book|booking|appointment|salon|clinic|reservation|schedule)\b/,
      preset: bookingPreset,
    },
    {
      pattern: /\b(portfolio|gallery|photograph\w*|blog|magazine|editorial)\b/,
      preset: editorialPreset,
    },
    {
      pattern: /\b(finance|fintech|bank\w*|invest\w*|wallet|budget\w*|expense|invoice)\b/,
      preset: financePreset,
    },
  ]
  const platformPresets: Record<ConfirmedPlatform, AutomaticPreset> = {
    web: {
      presetId: 'web-app-default',
      typography: { primary: 'Inter', fallback: 'system-ui, sans-serif' },
      colorPalette: {
        primary: '#4f46e5',
        background: '#ffffff',
        surface: '#f8fafc',
        onSurface: '#0f172a',
      },
      tokens: { radius: '10px', spacing: '16px', 'font-size-base': '16px' },
      presetGuidelines: guidelines,
    },
    mobile: {
      presetId: 'mobile-app-default',
      typography: { primary: 'System', fallback: 'sans-serif' },
      colorPalette: {
        primary: '#0284c7',
        background: '#ffffff',
        surface: '#f0f9ff',
        onSurface: '#0c2436',
      },
      tokens: { radius: '14px', spacing: '16px', 'font-size-base': '16px' },
      presetGuidelines: guidelines,
    },
    'cross-platform': {
      presetId: 'cross-platform-default',
      typography: { primary: 'Inter', fallback: 'system-ui, sans-serif' },
      colorPalette: {
        primary: '#7c3aed',
        background: '#ffffff',
        surface: '#faf5ff',
        onSurface: '#241536',
      },
      tokens: { radius: '12px', spacing: '16px', 'font-size-base': '16px' },
      presetGuidelines: guidelines,
    },
    unconfirmed: {
      presetId: 'app-default',
      typography: { primary: 'Inter', fallback: 'system-ui, sans-serif' },
      colorPalette: {
        primary: '#0f766e',
        background: '#ffffff',
        surface: '#f6fbf9',
        onSurface: '#16302b',
      },
      tokens: { radius: '8px', spacing: '16px', 'font-size-base': '16px' },
      presetGuidelines: guidelines,
    },
  }
  const automatic =
    domainPresets.find((entry) => entry.pattern.test(haystack))?.preset ?? platformPresets[platform]
  return {
    id: `direction_${project.id}_default`,
    source: 'deterministic-default',
    designSystemPreset: automatic.presetId,
    websiteTemplate: null,
    typography: { ...automatic.typography },
    colorPalette: { ...automatic.colorPalette },
    tokens: { ...automatic.tokens },
    guidelines: [...automatic.presetGuidelines],
  }
}

function collectDescendantIds(
  featureId: string,
  childrenByParent: ReadonlyMap<string, readonly FeatureHierarchyNode[]>,
): string[] {
  const ids = [featureId]
  for (const child of childrenByParent.get(featureId) ?? []) {
    ids.push(...collectDescendantIds(child.id, childrenByParent))
  }
  return ids
}

/**
 * Journey clustering (R38.36.1 §4): sibling top-level features that
 * belong to one user journey share ONE screen instead of becoming
 * near-identical pages — account-access features (Sign in, Register)
 * form the auth screen; booking creation + availability form the
 * booking screen; catalog + product browse/detail form the catalog
 * screen. Management surfaces (product management, my bookings,
 * checkout, order status) are different jobs and intentionally keep
 * their own screens. The primary (earliest-order) feature keeps the
 * screen identity, so task design references (matched via
 * `featureIds`) and frame positions keyed by screen id stay stable.
 */
type JourneyFamily = 'auth' | 'booking' | 'catalog'

function journeyFamily(
  feature: FeatureHierarchyNode,
  subtreeTitles: readonly string[],
): JourneyFamily | null {
  const title = feature.title.toLowerCase()
  const childTitles = subtreeTitles.join(' ').toLowerCase()
  if (/\b(sign[\s-]?in|log[\s-]?in|sign[\s-]?up|register|auth\w*|password|forgot)\b/.test(title)) {
    return 'auth'
  }
  if (
    /\b(account|access)\b/.test(title) &&
    /\b(sign|log|register|auth|password)\b/.test(childTitles)
  ) {
    return 'auth'
  }
  const isManagementJob = /\b(manag\w*|admin\w*|inventory|my\s|view|history|list|existing)\b/.test(
    title,
  )
  if (
    !isManagementJob &&
    /\b(book|booking|appointment|reservation|reserve|schedule|availability|slots?)\b/.test(title)
  ) {
    return 'booking'
  }
  if (
    !/\b(manag\w*|admin\w*|inventory|edit)\b/.test(title) &&
    /\b(catalog|shop|store|storefront|browse|marketplace|products?)\b/.test(title)
  ) {
    return 'catalog'
  }
  return null
}

/**
 * Derives screens from the confirmed hierarchy by user journey (§4):
 * clustered journey features share one screen; every other top-level
 * feature keeps its own. Subfeatures belong to their parent feature's
 * screen; acceptance criteria join the screen whose feature subtree
 * contains their `featureId`. No screens are invented beyond the
 * confirmed hierarchy. Each screen carries its canonical HTML
 * document built deterministically from the Design Direction
 * (R38.34/R38.36.1), and an initial position laid out from the real
 * viewport sizes (§11) — never a fixed grid cell.
 */
export function buildDesignScreens({
  projectId,
  nodes,
  criteria,
  platform,
  direction,
  nowIso,
  brandName,
  savedScreens = [],
}: {
  projectId: string
  nodes: readonly FeatureHierarchyNode[]
  criteria: readonly AcceptanceCriterion[]
  platform: ConfirmedPlatform
  direction: ProjectDesignDirection
  nowIso: string
  brandName?: string
  savedScreens?: readonly SavedWireframeScreen[]
}): DesignScreen[] {
  const childrenByParent = new Map<string, FeatureHierarchyNode[]>()
  for (const node of nodes) {
    if (!node.parentId) continue
    const siblings = childrenByParent.get(node.parentId) ?? []
    siblings.push(node)
    childrenByParent.set(node.parentId, siblings)
  }

  const viewport =
    platform === 'mobile' ? { width: 390, height: 844 } : { width: 1440, height: 900 }
  const sortedCriteria = [...criteria].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))

  const titleByNodeId = new Map(nodes.map((node) => [node.id, node.title]))
  const features = nodes
    .filter((node) => node.kind === 'feature')
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
  const rootTitle = nodes.find((node) => node.kind === 'project')?.title
  const resolvedBrand = brandName?.trim() || rootTitle?.trim() || undefined

  interface ScreenPlan {
    primary: FeatureHierarchyNode | null
    members: FeatureHierarchyNode[]
    savedScreen?: SavedWireframeScreen
    savedFeatureIds?: readonly string[]
  }
  const plans: ScreenPlan[] = []
  const familyPlanIndex = new Map<JourneyFamily, number>()
  const coveredFeatureIds = new Set<string>()

  // Saved Wireframe screens own the confirmed screen/section structure when
  // present, so Design consumes that structure without requiring a Sitemap.
  for (const savedScreen of savedScreens) {
    if (!savedScreen.name.trim()) continue
    const linkedIds = new Set<string>([
      ...savedScreen.linkedFeatureIds,
      ...savedScreen.sections.flatMap((section) => section.linkedFeatureIds),
    ])
    const available = features.filter((feature) => !coveredFeatureIds.has(feature.id))
    const matched = available.filter((feature) =>
      collectDescendantIds(feature.id, childrenByParent).some((id) => linkedIds.has(id)),
    )
    if (matched.length > 0) {
      for (const feature of matched) {
        for (const id of collectDescendantIds(feature.id, childrenByParent)) {
          coveredFeatureIds.add(id)
        }
        coveredFeatureIds.add(feature.id)
      }
      plans.push({
        primary: matched[0] ?? null,
        members: matched,
        savedScreen,
      })
      continue
    }
    // A saved screen with no current confirmed feature link still preserves its
    // identity and section structure without inventing unconfirmed features.
    plans.push({
      primary: null,
      members: [],
      savedScreen,
      savedFeatureIds: Array.from(linkedIds),
    })
  }

  const remainingFeatures = features.filter((feature) => !coveredFeatureIds.has(feature.id))
  for (const feature of remainingFeatures) {
    const subtreeIds = collectDescendantIds(feature.id, childrenByParent)
    const subtreeTitles = subtreeIds.map((id) => titleByNodeId.get(id) ?? feature.title)
    const family = journeyFamily(feature, subtreeTitles)
    if (family) {
      const existingIndex = familyPlanIndex.get(family)
      if (existingIndex !== undefined) {
        plans[existingIndex]!.members.push(feature)
        continue
      }
      familyPlanIndex.set(family, plans.length)
    }
    plans.push({ primary: feature, members: [feature] })
  }

  const plannedScreens = plans.map((plan) => {
    const saved = plan.savedScreen
    const featureIds =
      plan.members.length > 0
        ? [
            ...new Set(
              plan.members.flatMap((member) => collectDescendantIds(member.id, childrenByParent)),
            ),
          ]
        : [...(plan.savedFeatureIds ?? [])]
    const featureIdSet = new Set(featureIds)
    const description =
      saved?.description.trim() ||
      '' ||
      plan.members.map((member) => member.description.trim()).find(Boolean) ||
      ''
    const screenCriteria = sortedCriteria.filter(
      (criterion) => criterion.featureId !== null && featureIdSet.has(criterion.featureId),
    )
    const primary = plan.primary ?? plan.members[0] ?? null
    const fallbackName = saved?.name.trim() || primary?.title || 'Screen'
    const base: DesignScreen = {
      id: `screen_${projectId}_${primary?.id ?? saved?.pageId ?? plans.indexOf(plan)}`,
      name: saved?.name.trim() || primary?.title || 'Screen',
      ...(description ? { description } : {}),
      featureIds,
      acceptanceCriterionIds: screenCriteria.map((criterion) => criterion.id),
      screenType: 'application',
      viewport,
      createdAt: nowIso,
      updatedAt: nowIso,
    }
    const featureTitles =
      featureIds.length > 0
        ? featureIds.map((id) => titleByNodeId.get(id) ?? fallbackName)
        : [fallbackName]
    const savedSections = (saved?.sections ?? [])
      .filter((section) => section.title.trim().length > 0)
      .map((section) => ({
        title: section.title.trim(),
        ...(section.description.trim() ? { description: section.description.trim() } : {}),
      }))
    const sections =
      savedSections.length > 0
        ? savedSections
        : plan.members.flatMap((member) =>
            (childrenByParent.get(member.id) ?? []).map((child) => ({
              title: child.title,
              ...(child.description.trim() ? { description: child.description.trim() } : {}),
            })),
          )
    return {
      base,
      featureTitles,
      criteriaTitles: screenCriteria.map((criterion) => criterion.title),
      sections,
    }
  })

  // Stage 2: all destination identities exist before any HTML is built.
  const navigation = buildScreenNavigation(plannedScreens.map((plan) => plan.base))
  const screens = plannedScreens.map(({ base, featureTitles, criteriaTitles, sections }) => ({
    ...base,
    html: buildScreenHtml({
      screen: base,
      direction,
      featureTitles,
      criteriaTitles,
      navigation,
      ...(resolvedBrand ? { brandName: resolvedBrand } : {}),
      ...(sections.length > 0 ? { sections } : {}),
    }),
  })) satisfies DesignScreen[]

  const displaySizeById = new Map(
    screens.map((screen) => [screen.id, resolveFrameDisplaySize(screen, screen.html ?? '')]),
  )
  const positions = computeInitialPositions(
    screens.map((screen) => {
      const displaySize = displaySizeById.get(screen.id) ?? screen.viewport
      return {
        id: screen.id,
        width: displaySize.width,
        height: displaySize.height,
        groupKey: screen.name,
      }
    }),
  )
  return screens.map((screen) => ({
    ...screen,
    position: positions.get(screen.id) ?? { x: 0, y: 0 },
  }))
}

export type DesignScreensSource = Pick<ProjectRecord, 'featureCanvasState'>

export function buildDesignScreensFromState({
  projectId,
  featureCanvasState,
  criteria,
  platform,
  direction,
  nowIso,
  brandName,
  savedScreens,
}: {
  projectId: string
  featureCanvasState: ProjectFeatureCanvasState | null | undefined
  criteria: readonly AcceptanceCriterion[]
  platform: ConfirmedPlatform
  direction: ProjectDesignDirection
  nowIso: string
  brandName?: string
  savedScreens?: readonly SavedWireframeScreen[]
}): DesignScreen[] {
  return buildDesignScreens({
    projectId,
    nodes: featureCanvasState?.nodes ?? [],
    criteria,
    platform,
    direction,
    nowIso,
    brandName,
    savedScreens,
  })
}
