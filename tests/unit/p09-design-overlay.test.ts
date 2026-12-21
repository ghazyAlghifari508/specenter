// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import type {
  DesignProposal,
  ProjectDesignArtifact,
  ProjectDesignDirection,
} from '@/schemas/design'
import type { ProjectRecord } from '@/schemas/project'
import {
  applyProjectArtifactOverlay,
  readProjectArtifactOverlay,
  TRANSITIONAL_PROJECT_ARTIFACTS_STORAGE_KEY,
  writeDeferredDesignProposals,
  writeProjectArtifactOverlay,
  isRetiredPlanningOverlayField,
} from '@/services/project-artifacts'

const OWNER_ID = 'owner_p09_overlay'
const PROJECT_ID = 'proj_p09_overlay'
const NOW = '2026-12-21T00:00:00.000Z'

const canonicalDirection: ProjectDesignDirection = {
  id: 'direction_canonical',
  source: 'deterministic-default',
  designSystemPreset: 'web-app-default',
  websiteTemplate: null,
  typography: { primary: 'Inter', fallback: 'system-ui, sans-serif' },
  colorPalette: {
    primary: '#4f46e5',
    background: '#ffffff',
    surface: '#f8fafc',
    onSurface: '#0f172a',
  },
  tokens: {},
  guidelines: [],
}

const legacyDirection: ProjectDesignDirection = {
  ...canonicalDirection,
  id: 'direction_legacy_local',
  designSystemPreset: 'legacy-local',
}

function artifact(direction: ProjectDesignDirection, html: string): ProjectDesignArtifact {
  return {
    id: 'artifact_canonical',
    projectId: PROJECT_ID,
    versionId: 'designver_canonical_2',
    sourceReferences: {
      specificationVersionId: 'spec_rev',
      acceptanceCriteriaVersionId: 'ac_rev',
    },
    designDirection: direction,
    screens: [
      {
        id: 'screen_dashboard',
        name: 'Dashboard',
        featureIds: [],
        acceptanceCriterionIds: [],
        screenType: 'application',
        viewport: { width: 1440, height: 900 },
        html,
        createdAt: NOW,
        updatedAt: NOW,
      },
    ],
    history: [],
    proposals: [],
    createdAt: NOW,
    updatedAt: NOW,
  }
}

function proposal(id: string): DesignProposal {
  return {
    id,
    projectId: PROJECT_ID,
    target: 'design',
    baseVersionId: 'designver_canonical_2',
    screenId: 'screen_dashboard',
    scope: 'frame',
    instruction: 'Tighten the heading',
    assistantSummary: 'Tightened the heading',
    proposedScreens: [
      { id: 'screen_dashboard', html: '<html><body><h1>Proposed</h1></body></html>' },
    ],
    status: 'ready',
    createdAt: NOW,
  }
}

function canonicalProject(withDesign: boolean): ProjectRecord {
  return {
    id: PROJECT_ID,
    ownerId: OWNER_ID,
    name: 'Overlay project',
    description: 'Overlay compatibility',
    lifecycle: 'active',
    planningStage: 'workspace',
    isDraft: false,
    createdAt: NOW,
    updatedAt: NOW,
    archivedAt: null,
    revision: 4,
    mainPreview: { kind: 'prd', documentLabel: 'Spec' },
    acceptancePreview: null,
    taskGraphPreview: null,
    designDirection: canonicalDirection,
    ...(withDesign
      ? {
          designGenerationResult: artifact(
            canonicalDirection,
            '<html><body><h1>Canonical</h1></body></html>',
          ),
          designWriteRevision: 2,
          designLayoutRevision: 1,
        }
      : {}),
  }
}

function seedRawOverlay(entry: Record<string, unknown>): void {
  window.localStorage.setItem(
    TRANSITIONAL_PROJECT_ARTIFACTS_STORAGE_KEY,
    JSON.stringify({ version: 1, owners: { [OWNER_ID]: { [PROJECT_ID]: entry } } }),
  )
}

function rawEntry(): Record<string, unknown> {
  const raw = window.localStorage.getItem(TRANSITIONAL_PROJECT_ARTIFACTS_STORAGE_KEY)
  if (!raw) return {}
  const envelope = JSON.parse(raw) as {
    owners: Record<string, Record<string, Record<string, unknown>>>
  }
  return envelope.owners[OWNER_ID]?.[PROJECT_ID] ?? {}
}

describe('P09 Design overlay compatibility', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it('canonical Design wins over legacy local content and direction', () => {
    seedRawOverlay({
      designGenerationResult: artifact(
        legacyDirection,
        '<html><body><h1>Legacy local</h1></body></html>',
      ),
      designDirection: legacyDirection,
      designProposals: [proposal('prop_deferred')],
    })
    const merged = applyProjectArtifactOverlay(canonicalProject(true))
    expect(merged.designGenerationResult?.screens[0]?.html).toContain('Canonical')
    expect(merged.designGenerationResult?.proposals?.map((item) => item.id)).toEqual([
      'prop_deferred',
    ])
    expect(merged.designDirection?.id).toBe('direction_canonical')
    // Raw legacy data remains on disk for UD06.
    expect(rawEntry().designGenerationResult).toBeDefined()
    expect(rawEntry().designDirection).toBeDefined()
    expect(isRetiredPlanningOverlayField('designGenerationResult')).toBe(true)
    expect(isRetiredPlanningOverlayField('designDirection')).toBe(true)
  })

  it('never falls back to legacy Design when canonical Design is absent', () => {
    seedRawOverlay({
      designGenerationResult: artifact(
        legacyDirection,
        '<html><body><h1>Legacy local</h1></body></html>',
      ),
      designDirection: legacyDirection,
    })
    const merged = applyProjectArtifactOverlay(canonicalProject(false))
    expect(merged.designGenerationResult).toBeUndefined()
    expect(merged.designDirection?.id).toBe('direction_canonical')
  })

  it('keeps deferred proposals across unrelated overlay writes', () => {
    seedRawOverlay({ designProposals: [proposal('prop_keep')] })
    const existing = readProjectArtifactOverlay(OWNER_ID, PROJECT_ID)
    expect(existing?.designProposals?.map((item) => item.id)).toEqual(['prop_keep'])
    writeProjectArtifactOverlay(OWNER_ID, PROJECT_ID, {
      ...existing,
      taskGraphPreview: {
        rootLabel: 'Root',
        leftLabel: 'Left',
        rightLabel: 'Right',
        outcomeLabel: 'Outcome',
      },
    })
    expect(readProjectArtifactOverlay(OWNER_ID, PROJECT_ID)?.designProposals).toHaveLength(1)
  })

  it('writes only proposal metadata and preserves malformed sibling entries', () => {
    seedRawOverlay({ designDirection: legacyDirection })
    window.localStorage.setItem(
      TRANSITIONAL_PROJECT_ARTIFACTS_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        owners: {
          [OWNER_ID]: {
            [PROJECT_ID]: { designDirection: legacyDirection },
            proj_malformed: { taskWorkspaceState: { broken: true } },
          },
        },
      }),
    )
    writeDeferredDesignProposals(OWNER_ID, PROJECT_ID, [proposal('prop_written')])
    const raw = window.localStorage.getItem(TRANSITIONAL_PROJECT_ARTIFACTS_STORAGE_KEY)
    const envelope = JSON.parse(raw!) as {
      owners: Record<string, Record<string, Record<string, unknown>>>
    }
    expect(envelope.owners[OWNER_ID]?.[PROJECT_ID]?.designProposals).toBeDefined()
    expect(envelope.owners[OWNER_ID]?.[PROJECT_ID]?.designDirection).toBeDefined()
    expect(envelope.owners[OWNER_ID]?.proj_malformed).toBeDefined()
  })
})
