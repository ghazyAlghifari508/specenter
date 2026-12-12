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
 * Derives one structural screen per top-level confirmed feature. Subfeatures
 * belong to their parent feature's screen; acceptance criteria join the
 * screen whose feature subtree contains their `featureId`. No screens are
 * invented beyond the confirmed hierarchy. `html` is omitted (R38.34).
 */
export function buildDesignScreens({
  projectId,
  nodes,
  criteria,
  platform,
  nowIso,
}: {
  projectId: string
  nodes: readonly FeatureHierarchyNode[]
  criteria: readonly AcceptanceCriterion[]
  platform: ConfirmedPlatform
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

  return nodes
    .filter((node) => node.kind === 'feature')
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
    .map((feature, index) => {
      const featureIds = collectDescendantIds(feature.id, childrenByParent)
      const featureIdSet = new Set(featureIds)
      const description = feature.description.trim()
      return {
        id: `screen_${projectId}_${feature.id}`,
        name: feature.title,
        ...(description ? { description } : {}),
        featureIds,
        acceptanceCriterionIds: sortedCriteria
          .filter(
            (criterion) => criterion.featureId !== null && featureIdSet.has(criterion.featureId),
          )
          .map((criterion) => criterion.id),
        screenType: 'application',
        viewport,
        position: { x: (index % 3) * 480, y: Math.floor(index / 3) * 360 },
        createdAt: nowIso,
        updatedAt: nowIso,
      } satisfies DesignScreen
    })
}

export type DesignScreensSource = Pick<ProjectRecord, 'featureCanvasState'>

export function buildDesignScreensFromState({
  projectId,
  featureCanvasState,
  criteria,
  platform,
  nowIso,
}: {
  projectId: string
  featureCanvasState: ProjectFeatureCanvasState | null | undefined
  criteria: readonly AcceptanceCriterion[]
  platform: ConfirmedPlatform
  nowIso: string
}): DesignScreen[] {
  return buildDesignScreens({
    projectId,
    nodes: featureCanvasState?.nodes ?? [],
    criteria,
    platform,
    nowIso,
  })
}
