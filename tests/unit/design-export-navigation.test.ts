import { describe, expect, it } from 'vitest'
import { buildDesignScreenFiles } from '@/features/project-export/domain/design-export'
import type { ProjectDesignArtifact } from '@/schemas/design'

const NOW = '2026-12-12T10:00:00.000Z'
const artifact: ProjectDesignArtifact = {
  id: 'design_export_nav',
  projectId: 'proj_export_nav',
  versionId: 'design_export_nav_v1',
  sourceReferences: {
    specificationVersionId: 'prd_1',
    acceptanceCriteriaVersionId: 'ac_1',
    designDirectionId: 'direction_export_nav',
  },
  designDirection: {
    id: 'direction_export_nav',
    source: 'deterministic-default',
    designSystemPreset: 'web-app-default',
    websiteTemplate: null,
    typography: { primary: 'Inter', fallback: 'system-ui, sans-serif' },
    colorPalette: {
      primary: '#2563eb',
      background: '#ffffff',
      surface: '#f8fafc',
      onSurface: '#0f172a',
    },
    tokens: {},
    guidelines: [],
  },
  screens: [
    {
      id: 'screen_overview',
      name: 'Overview',
      featureIds: [],
      acceptanceCriterionIds: [],
      screenType: 'application',
      viewport: { width: 1440, height: 900 },
      createdAt: NOW,
      updatedAt: NOW,
    },
    {
      id: 'screen_budget',
      name: 'Monthly budget',
      featureIds: [],
      acceptanceCriterionIds: [],
      screenType: 'application',
      viewport: { width: 1440, height: 900 },
      createdAt: NOW,
      updatedAt: NOW,
    },
  ],
  createdAt: NOW,
  updatedAt: NOW,
}

describe('design export navigation (R38.43)', () => {
  it('maps canonical screen targets to relative exported filenames', () => {
    const files = buildDesignScreenFiles(artifact)
    const overview = files.find((file) => file.screen.id === 'screen_overview')!
    const budget = files.find((file) => file.screen.id === 'screen_budget')!
    expect(overview.html).toContain(
      'href="monthly-budget.html" data-prototype-target="screen_budget"',
    )
    expect(overview.html).toContain('href="#" data-prototype-target="screen_overview"')
    expect(budget.html).toContain('href="overview.html" data-prototype-target="screen_overview"')
    expect(overview.html).not.toContain('specenter:prototype:navigate')
    expect(overview.html).not.toContain('Content-Security-Policy')
    expect(overview.html).not.toContain('sessionId')
  })
})
