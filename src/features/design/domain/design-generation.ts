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
import { computeInitialPositions } from './canvas-layout'
import { buildScreenHtml, resolveFrameDisplaySize } from './frame-document'

type DesignDirectionSource = Pick<
  ProjectRecord,
  'id' | 'designDirection' | 'techStackDraft' | 'featureCanvasState'
>

/**
 * Resolves the Design Direction for generation. A recorded project
 * selection wins; otherwise a deterministic default is derived from the
 * confirmed platform. The default is honestly labelled
 * `deterministic-default` — R38.33 has no selection picker and must never
 * claim the default was AI-generated or user-selected.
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
  const presetByPlatform: Record<ConfirmedPlatform, string> = {
    web: 'web-app-default',
    mobile: 'mobile-app-default',
    'cross-platform': 'cross-platform-default',
    unconfirmed: 'app-default',
  }

  return {
    id: `direction_${project.id}_default`,
    source: 'deterministic-default',
    designSystemPreset: presetByPlatform[platform],
    websiteTemplate: null,
    typography:
      platform === 'mobile'
        ? { primary: 'System', fallback: 'sans-serif' }
        : { primary: 'Inter', fallback: 'system-ui, sans-serif' },
    colorPalette: {
      primary: '#2563eb',
      background: '#ffffff',
      surface: '#f8fafc',
      onSurface: '#0f172a',
    },
    tokens: {
      radius: '8px',
      spacing: '16px',
      'font-size-base': '16px',
    },
    guidelines: [
      'Keep the primary action visible on every screen.',
      'Use consistent spacing and alignment across screens.',
      'Label every interactive element clearly.',
    ],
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
 * Derives one screen per top-level confirmed feature. Subfeatures belong
 * to their parent feature's screen; acceptance criteria join the screen
 * whose feature subtree contains their `featureId`. No screens are
 * invented beyond the confirmed hierarchy. Each screen carries its
 * canonical HTML document built deterministically from the Design
 * Direction (R38.34), and an initial position laid out from the real
 * viewport sizes (§11) — never a fixed grid cell.
 */
export function buildDesignScreens({
  projectId,
  nodes,
  criteria,
  platform,
  direction,
  nowIso,
}: {
  projectId: string
  nodes: readonly FeatureHierarchyNode[]
  criteria: readonly AcceptanceCriterion[]
  platform: ConfirmedPlatform
  direction: ProjectDesignDirection
  nowIso: string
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

  const screens = nodes
    .filter((node) => node.kind === 'feature')
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
    .map((feature) => {
      const featureIds = collectDescendantIds(feature.id, childrenByParent)
      const featureIdSet = new Set(featureIds)
      const description = feature.description.trim()
      const screenCriteria = sortedCriteria.filter(
        (criterion) => criterion.featureId !== null && featureIdSet.has(criterion.featureId),
      )
      const base: DesignScreen = {
        id: `screen_${projectId}_${feature.id}`,
        name: feature.title,
        ...(description ? { description } : {}),
        featureIds,
        acceptanceCriterionIds: screenCriteria.map((criterion) => criterion.id),
        screenType: 'application',
        viewport,
        createdAt: nowIso,
        updatedAt: nowIso,
      }
      const featureTitles = featureIds.map((id) => titleByNodeId.get(id) ?? feature.title)
      return {
        ...base,
        html: buildScreenHtml({
          screen: base,
          direction,
          featureTitles,
          criteriaTitles: screenCriteria.map((criterion) => criterion.title),
        }),
      } satisfies DesignScreen
    })

  const positions = computeInitialPositions(
    screens.map((screen) => {
      const displaySize = resolveFrameDisplaySize(screen, screen.html ?? '')
      return { id: screen.id, width: displaySize.width, height: displaySize.height }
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
}: {
  projectId: string
  featureCanvasState: ProjectFeatureCanvasState | null | undefined
  criteria: readonly AcceptanceCriterion[]
  platform: ConfirmedPlatform
  direction: ProjectDesignDirection
  nowIso: string
}): DesignScreen[] {
  return buildDesignScreens({
    projectId,
    nodes: featureCanvasState?.nodes ?? [],
    criteria,
    platform,
    direction,
    nowIso,
  })
}
