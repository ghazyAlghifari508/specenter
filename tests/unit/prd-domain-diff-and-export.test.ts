// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { computePrdDiff } from '@/features/prd/diff/document-diff'
import { detectUpstreamContextDrift } from '@/features/prd/domain/context-sync'
import {
  computeContentRevision,
  computeMeaningfulRequirementRevision,
  extractTocHeadings,
  normalizeBlockIdentities,
} from '@/features/prd/domain/document-identity'
import {
  buildFintrackSourcePrdContent,
  initializePrdWorkspaceFromProject,
} from '@/features/prd/domain/document-seed'
import { restorePrdVersion } from '@/features/prd/domain/revision-snapshot'
import {
  createSafePrdFilename,
  isSafeLinkUrl,
  serializePrdJsonToMarkdown,
} from '@/features/prd/editor/editor-extensions'
import type { PrdJsonNode } from '@/schemas/prd'
import type { ProjectRecord } from '@/schemas/project'

function createBaseProject(overrides?: Partial<ProjectRecord>): ProjectRecord {
  return {
    id: 'proj_lms_prd',
    ownerId: 'user_demo',
    name: 'CourseForge LMS',
    description: 'Cohort learning platform',
    lifecycle: 'active',
    planningStage: 'workspace',
    isDraft: true,
    createdAt: '2026-04-01T10:00:00.000Z',
    updatedAt: '2026-04-01T10:00:00.000Z',
    archivedAt: null,
    mainPreview: { kind: 'prd', documentLabel: 'Spec' },
    acceptancePreview: null,
    taskGraphPreview: null,
    initialPrdHandoff: {
      operationId: 'op_1',
      projectId: 'proj_lms_prd',
      projectName: 'CourseForge LMS',
      hierarchyRevision: 'h_rev_1',
      discoveryRevision: 'd_rev_1',
      stackRevision: 's_rev_1',
      status: 'ready',
      summary: 'CourseForge LMS PRD',
      sections: [
        {
          id: 'sec_overview',
          heading: 'Overview',
          content: 'Cohort LMS platform with live workshops.',
          featureIds: [],
        },
        {
          id: 'sec_modules',
          heading: 'Core Modules',
          content: '- Lesson player\n- Auto-graded quizzes',
          featureIds: ['feat_lessons'],
        },
      ],
      featureTraceability: [
        {
          featureId: 'feat_lessons',
          moduleId: 'mod_1',
          title: 'Lesson player',
          priority: 'must-have',
        },
      ],
      generatedAt: '2026-04-01T10:05:00.000Z',
    },
    ...overrides,
  }
}

describe('F14 PRD Domain, Diff Engine & Markdown Export', () => {
  it('initializes from F13 handoff once, prioritizes saved PRD state, and recovers on corrupt data', () => {
    const project = createBaseProject()
    const first = initializePrdWorkspaceFromProject(project)
    expect(first.ok).toBe(true)
    if (!first.ok) return

    expect(first.seededNow).toBe(true)
    expect(first.state.versions).toHaveLength(1)
    expect(first.state.versions[0]?.source).toBe('generated')
    expect(extractTocHeadings(first.state.document.content).map((h) => h.text)).toEqual([
      '1. Overview',
      '2. Core Modules',
    ])

    // Existing saved PRD takes precedence over initial seed
    const editedContent = normalizeBlockIdentities({
      type: 'doc',
      content: [
        {
          type: 'heading',
          attrs: { level: 2, blockId: 'sec_custom' },
          content: [{ type: 'text', text: '1. Custom Saved Heading' }],
        },
      ],
    })
    const savedState = {
      ...first.state,
      document: {
        ...first.state.document,
        content: editedContent,
        documentRevision: computeContentRevision(editedContent),
      },
    }
    const resumed = initializePrdWorkspaceFromProject(
      createBaseProject({ prdWorkspaceState: savedState }),
    )
    expect(resumed.ok).toBe(true)
    if (!resumed.ok) return
    expect(resumed.seededNow).toBe(false)
    expect(extractTocHeadings(resumed.state.document.content)[0]?.text).toBe(
      '1. Custom Saved Heading',
    )

    // Corrupt persisted state returns recoverable error without overwriting
    const corrupt = initializePrdWorkspaceFromProject(
      createBaseProject({
        prdWorkspaceState: { invalid: true } as unknown as ProjectRecord['prdWorkspaceState'],
      }),
    )
    expect(corrupt.ok).toBe(false)
  })

  it('deduplicates block IDs, distinguishes meaningful vs bold-only edits, and detects rich diffs', () => {
    const docWithDuplicateId: PrdJsonNode = {
      type: 'doc',
      content: [
        {
          type: 'heading',
          attrs: { level: 2, blockId: 'sec_dup' },
          content: [{ type: 'text', text: '1. Overview' }],
        },
        {
          type: 'paragraph',
          attrs: { blockId: 'sec_dup' },
          content: [{ type: 'text', text: 'First paragraph.' }],
        },
      ],
    }

    const normalized = normalizeBlockIdentities(docWithDuplicateId)
    expect(normalized.content?.[0]?.attrs?.blockId).toBe('sec_dup')
    expect(normalized.content?.[1]?.attrs?.blockId).not.toBe('sec_dup')

    // Bold-only change updates documentRevision but keeps meaningfulRevision stable
    const boldVersion: PrdJsonNode = {
      type: 'doc',
      content: [
        normalized.content![0]!,
        {
          type: 'paragraph',
          attrs: { blockId: normalized.content![1]!.attrs!.blockId ?? 'sec_duplicate' },
          content: [{ type: 'text', text: 'First paragraph.', marks: [{ type: 'bold' }] }],
        },
      ],
    }
    expect(computeContentRevision(normalized)).not.toBe(computeContentRevision(boldVersion))
    expect(computeMeaningfulRequirementRevision(normalized)).toBe(
      computeMeaningfulRequirementRevision(boldVersion),
    )

    // Diff engine catches formatting differences and real text changes
    const diff = computePrdDiff(normalized, boldVersion)
    expect(diff.hasChanges).toBe(true)
    expect(diff.modifiedSectionsCount).toBe(1)
  })

  it('shows actual line changes inside code blocks and table rows', () => {
    const heading: PrdJsonNode = {
      type: 'heading',
      attrs: { level: 2, blockId: 'sec_details' },
      content: [{ type: 'text', text: '1. Details' }],
    }
    const before: PrdJsonNode = {
      type: 'doc',
      content: [
        heading,
        {
          type: 'codeBlock',
          attrs: { blockId: 'code_example' },
          content: [{ type: 'text', text: "const status = 'draft'\nreturn status" }],
        },
        {
          type: 'table',
          attrs: { blockId: 'status_table' },
          content: [
            {
              type: 'tableRow',
              content: [
                { type: 'tableHeader', content: [{ type: 'text', text: 'Name' }] },
                { type: 'tableHeader', content: [{ type: 'text', text: 'Status' }] },
              ],
            },
            {
              type: 'tableRow',
              content: [
                { type: 'tableCell', content: [{ type: 'text', text: 'Invoice' }] },
                { type: 'tableCell', content: [{ type: 'text', text: 'Draft' }] },
              ],
            },
          ],
        },
      ],
    }
    const after: PrdJsonNode = {
      type: 'doc',
      content: [
        heading,
        {
          type: 'codeBlock',
          attrs: { blockId: 'code_example' },
          content: [{ type: 'text', text: "const status = 'ready'\nreturn status" }],
        },
        {
          type: 'table',
          attrs: { blockId: 'status_table' },
          content: [
            {
              type: 'tableRow',
              content: [
                { type: 'tableHeader', content: [{ type: 'text', text: 'Name' }] },
                { type: 'tableHeader', content: [{ type: 'text', text: 'Status' }] },
              ],
            },
            {
              type: 'tableRow',
              content: [
                { type: 'tableCell', content: [{ type: 'text', text: 'Invoice' }] },
                { type: 'tableCell', content: [{ type: 'text', text: 'Approved' }] },
              ],
            },
          ],
        },
      ],
    }

    const diff = computePrdDiff(before, after)
    const changes = diff.sections.flatMap((section) => section.changes)

    expect(diff.hasChanges).toBe(true)
    expect(changes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: 'removed', lines: ["const status = 'draft'"] }),
        expect.objectContaining({ kind: 'added', lines: ["const status = 'ready'"] }),
        expect.objectContaining({ kind: 'removed', lines: ['| Invoice | Draft |'] }),
        expect.objectContaining({ kind: 'added', lines: ['| Invoice | Approved |'] }),
      ]),
    )
    expect(computePrdDiff(before, before)).toMatchObject({ hasChanges: false, changedSections: [] })
  })

  it('restores canonical PRD content as a new revision and archives the previous current content', () => {
    const initialized = initializePrdWorkspaceFromProject(createBaseProject())
    expect(initialized.ok).toBe(true)
    if (!initialized.ok) return
    const targetVersion = initialized.state.versions[0]!
    const currentContent = normalizeBlockIdentities({
      type: 'doc',
      content: [
        {
          type: 'heading',
          attrs: { level: 2, blockId: 'sec_current' },
          content: [{ type: 'text', text: '1. Current requirements' }],
        },
        {
          type: 'paragraph',
          attrs: { blockId: 'current_requirement' },
          content: [{ type: 'text', text: 'The current document has newer requirements.' }],
        },
      ],
    })
    const currentState = {
      ...initialized.state,
      document: {
        ...initialized.state.document,
        content: currentContent,
        documentRevision: computeContentRevision(currentContent),
        meaningfulRevision: computeMeaningfulRequirementRevision(currentContent),
      },
    }

    const restored = restorePrdVersion(
      currentState,
      targetVersion,
      createBaseProject().initialPrdHandoff!.featureTraceability,
      '2026-11-29T11:00:00.000Z',
    )

    expect(restored?.document.id).toBe(currentState.document.id)
    expect(restored?.document.content).toEqual(normalizeBlockIdentities(targetVersion.content))
    expect(restored?.versions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          revision: currentState.document.documentRevision,
          content: currentContent,
        }),
        expect.objectContaining({
          source: 'restored',
          restoredFromVersionId: targetVersion.id,
          content: normalizeBlockIdentities(targetVersion.content),
        }),
      ]),
    )
    expect(restored?.conversations[0]?.id).toBe(currentState.conversations[0]?.id)
  })

  it('serializes Fintrack PRD including tables and links to Markdown safely', async () => {
    const { content } = buildFintrackSourcePrdContent()
    const markdown = await serializePrdJsonToMarkdown(content)

    expect(markdown).toContain('## 1. Product overview')
    expect(markdown).toContain('### 4.2. Transaction management')
    expect(markdown).toMatch(/\|\s*Module\s*\|\s*Core Requirement\s*\|/)
    expect(markdown).toMatch(
      /\|\s*Accounts\s*\|\s*Sign in, profile management, account settings\s*\|/,
    )

    expect(createSafePrdFilename('Fintrack Pro!')).toBe('fintrack-pro-spec.md')
    expect(isSafeLinkUrl('https://specenter.dev/docs')).toBe(true)
    expect(isSafeLinkUrl('javascript:alert(1)')).toBe(false)
  })

  it('keeps Mermaid and folder trees as whitespace-preserving code blocks through the Markdown path', async () => {
    const project = createBaseProject({
      initialPrdHandoff: {
        ...createBaseProject().initialPrdHandoff!,
        sections: [
          {
            id: 'sec_architecture',
            heading: '6. Architecture & Tech Stack',
            content: [
              '### 6.1 High-Level Architecture',
              '',
              '```mermaid',
              'flowchart LR',
              '  user --> client',
              '```',
              '',
              '### 6.3 Folder Structure',
              '',
              '```text',
              'src/',
              '├── app/',
              '└── features/',
              '    └── transactions/',
              '```',
            ].join('\n'),
            featureIds: [],
          },
        ],
      },
    })
    const initialized = initializePrdWorkspaceFromProject(project)
    expect(initialized.ok).toBe(true)
    if (!initialized.ok) return

    const blocks = initialized.state.document.content.content ?? []
    const codeBlocks = blocks.filter((node) => node.type === 'codeBlock')
    expect(codeBlocks).toHaveLength(2)
    expect(codeBlocks[0]?.attrs?.language).toBe('mermaid')
    expect(codeBlocks[0]?.content?.map((node) => node.text ?? '').join('')).toBe(
      'flowchart LR\n  user --> client',
    )
    expect(codeBlocks[1]?.content?.map((node) => node.text ?? '').join('')).toBe(
      'src/\n├── app/\n└── features/\n    └── transactions/',
    )

    const markdown = await serializePrdJsonToMarkdown(initialized.state.document.content)
    expect(markdown.match(/```mermaid/g)).toHaveLength(1)
    expect(markdown).toContain('  user --> client')
    expect(markdown).toContain('    └── transactions/')
  })

  it('ignores non-material canvas position changes when detecting upstream context drift', () => {
    const project = createBaseProject({
      featureCanvasState: {
        projectId: 'proj_lms_prd',
        hierarchyRevision: 'h_rev_1',
        discoveryRevision: 'd_rev_1',
        stackRevision: 's_rev_1',
        nodes: [
          {
            id: 'root_1',
            kind: 'project',
            parentId: null,
            title: 'CourseForge LMS',
            description: '',
            priority: null,
            order: 0,
          },
        ],
        positions: { root_1: { x: 400, y: 200 } },
        hasInitialLayout: true,
        collapsedIds: [],
        scopeExclusions: [],
        updatedAt: '2026-04-01T10:10:00.000Z',
      },
    })

    const init = initializePrdWorkspaceFromProject(project)
    expect(init.ok).toBe(true)
    if (!init.ok) return

    const driftInitial = detectUpstreamContextDrift(project, init.state.document)
    expect(driftInitial.changed).toBe(false)

    // Changing only canvas node positions does NOT trigger upstream drift
    const movedProject: ProjectRecord = {
      ...project,
      featureCanvasState: {
        ...project.featureCanvasState!,
        positions: { root_1: { x: 900, y: 600 } },
      },
    }
    expect(detectUpstreamContextDrift(movedProject, init.state.document).changed).toBe(false)
  })
})
