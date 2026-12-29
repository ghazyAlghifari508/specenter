import { describe, expect, it } from 'vitest'
import { resolveAssistantRequestTarget } from '@/features/project-assistant/domain/request-routing'
import {
  buildSelectionActions,
  generateContextualShortcuts,
} from '@/features/project-assistant/domain/contextual-shortcuts'
import {
  dispatchProjectAssistantRequest,
  type LockedProjectAssistantRequest,
} from '@/features/project-assistant/domain/request-dispatcher'
import {
  applyProjectAssistantProposal,
  discardProjectAssistantProposal,
} from '@/features/project-assistant/domain/proposals'
import { mockAcAssistantService } from '@/services/mock/ac-assistant'
import { mockDesignAssistantService } from '@/services/mock/design-assistant'
import { mockPrdAssistantService } from '@/services/mock/prd-assistant'
import { mockTaskAssistantService } from '@/services/mock/task-assistant'
import { createSourceProjectFixtures } from '@/services/mock/project-fixtures'
import { initializeTaskWorkspace } from '@/features/tasks/domain/task-commands'
import { initializePrdWorkspaceFromProject } from '@/features/prd/domain/document-seed'
import { resolveDesignArtifactScreens } from '@/features/design/domain/artifact-content'
import {
  describeDesignElementTarget,
  findElementByText,
  firstHeadingTarget,
} from '@/features/design/domain/content-editing'
import type { AcceptanceCriterion } from '@/schemas/ac'
import type { ProjectDesignArtifact, DesignScreen } from '@/schemas/design'
import type { ProjectRecord } from '@/schemas/project'

const NOW = '2026-12-17T10:00:00.000Z'
const PROJECT_ID = 'proj_context'
const availableTargets = { prd: true, ac: true, design: true, tasks: true }

function screen(id: string, name: string): DesignScreen {
  return {
    id,
    name,
    featureIds: [],
    acceptanceCriterionIds: [],
    screenType: 'application',
    viewport: { width: 1440, height: 900 },
    html: `<!DOCTYPE html><html><body><main><h1>${name}</h1><p>${name} content</p></main></body></html>`,
    createdAt: NOW,
    updatedAt: NOW,
  }
}

function artifact(): ProjectDesignArtifact {
  return {
    id: 'design_context',
    projectId: PROJECT_ID,
    versionId: 'designver_proj_context_1',
    sourceReferences: {
      specificationVersionId: 'prd_r1',
      acceptanceCriteriaVersionId: 'ac_r1',
      designDirectionId: 'direction_context',
    },
    designDirection: {
      id: 'direction_context',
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
    screens: [screen('screen_catalog', 'Catalog'), screen('screen_checkout', 'Checkout')],
    createdAt: NOW,
    updatedAt: NOW,
  }
}

function criterion(
  id: string,
  title: string,
  featureId: string | null,
  moduleTitle: string,
): AcceptanceCriterion {
  return {
    id,
    displayId: id,
    projectId: PROJECT_ID,
    featureId,
    moduleTitle,
    sourceRequirementIds: [],
    title,
    criterionKind: 'scenario',
    statement: null,
    details: [],
    givenText: 'a precondition',
    whenText: 'an action occurs',
    thenText: 'the expected result is visible',
    additionalConditions: [],
    scenarioType: 'happy-path',
    sourcePrdRevision: null,
    order: 0,
    createdAt: NOW,
    updatedAt: NOW,
  }
}

function contextualProject(overrides: Partial<ProjectRecord> = {}): ProjectRecord {
  const [fixture] = createSourceProjectFixtures('owner_context')
  return {
    ...fixture!,
    id: PROJECT_ID,
    name: 'Shopfront',
    designGenerationResult: artifact(),
    ...overrides,
  }
}

function supportProject(overrides: Partial<ProjectRecord> = {}): ProjectRecord {
  const [fixture] = createSourceProjectFixtures('owner_support')
  const base: ProjectRecord = {
    ...fixture!,
    id: PROJECT_ID,
    name: 'Deskly',
    description: 'Support ticket workspace for customer service teams.',
    featureCanvasState: {
      ...fixture!.featureCanvasState!,
      projectId: PROJECT_ID,
      hierarchyRevision: 'features_support_r1',
      nodes: [
        {
          id: 'root',
          kind: 'project',
          parentId: null,
          title: 'Deskly',
          description: 'Support ticket workspace for customer service teams.',
          priority: null,
          order: 0,
        },
        {
          id: 'mod_support',
          kind: 'module',
          parentId: 'root',
          title: 'Support operations',
          description: '',
          priority: null,
          order: 0,
        },
        {
          id: 'feat_ticket',
          kind: 'feature',
          parentId: 'mod_support',
          title: 'Ticket management',
          description: 'Support agents manage customer tickets.',
          priority: 'must-have',
          order: 0,
        },
        {
          id: 'sub_escalation',
          kind: 'subfeature',
          parentId: 'feat_ticket',
          title: 'Escalation rules',
          description: 'Rules for escalating tickets.',
          priority: 'must-have',
          order: 0,
        },
        {
          id: 'sub_permissions',
          kind: 'subfeature',
          parentId: 'feat_ticket',
          title: 'Agent permissions',
          description: 'What support agents and administrators can do.',
          priority: 'must-have',
          order: 1,
        },
        {
          id: 'sub_lifecycle',
          kind: 'subfeature',
          parentId: 'feat_ticket',
          title: 'Ticket lifecycle',
          description: 'Assignment, priority, and status transitions.',
          priority: 'must-have',
          order: 2,
        },
      ],
      updatedAt: NOW,
    },
    designGenerationResult: {
      ...artifact(),
      id: 'design_support',
      screens: [
        {
          ...screen('screen_ticket_detail', 'Ticket Detail'),
          featureIds: ['feat_ticket'],
        },
        {
          ...screen('screen_ticket_queue', 'Ticket Queue'),
          featureIds: ['feat_ticket'],
        },
      ],
    },
    acWorkspaceState: {
      projectId: PROJECT_ID,
      revision: 'ac_support_r1',
      criteria: [
        criterion('AC-S1', 'Assign tickets to support agents', 'feat_ticket', 'Support operations'),
      ],
      versions: [],
      conversations: [],
      activeConversationId: 'conv_support_ac',
      source: {
        operationId: 'op_support_ac',
        sourcePrdRevision: 'prd_support_r1',
        sourceMeaningfulPrdRevision: 'prd_support_m1',
        sourceFeatureRevision: 'features_support_r1',
        generatedAt: NOW,
      },
      nextDisplayNumber: 2,
    },
    initialPrdHandoff: {
      operationId: 'op_support_prd',
      projectId: PROJECT_ID,
      projectName: 'Deskly',
      hierarchyRevision: 'features_support_r1',
      discoveryRevision: 'disc_support',
      stackRevision: 'stack_support',
      status: 'ready',
      summary: 'Support ticket workspace.',
      sections: [
        {
          id: 'sec_plan_internal',
          heading: 'Plan Internal',
          content: 'Support agents handle customer tickets in shared queues.',
          featureIds: ['feat_ticket', 'sub_escalation', 'sub_permissions', 'sub_lifecycle'],
        },
      ],
      featureTraceability: [],
      generatedAt: NOW,
    },
  }
  const seeded = initializePrdWorkspaceFromProject(base)
  if (!seeded.ok) throw new Error('Expected support Spec seed')
  return { ...base, prdWorkspaceState: seeded.state, ...overrides }
}

describe('Phase 3 assistant request routing', () => {
  it('routes ordinary requests to the active workspace without an @ target', () => {
    expect(
      resolveAssistantRequestTarget({
        instruction: 'Make the catalog layout easier to scan.',
        activeTarget: 'design',
        availableTargets,
      }),
    ).toEqual({ kind: 'target', target: 'design', explicit: false })
    expect(
      resolveAssistantRequestTarget({
        instruction: 'Clarify the requirements for product filtering.',
        activeTarget: 'prd',
        availableTargets,
      }),
    ).toEqual({ kind: 'target', target: 'prd', explicit: false })
    expect(
      resolveAssistantRequestTarget({
        instruction: 'Add the failure scenario when checkout payment is rejected.',
        activeTarget: 'ac',
        availableTargets,
      }),
    ).toEqual({ kind: 'target', target: 'ac', explicit: false })
    expect(
      resolveAssistantRequestTarget({
        instruction: 'Split the checkout integration into smaller implementation tasks.',
        activeTarget: 'tasks',
        availableTargets,
      }),
    ).toEqual({ kind: 'target', target: 'tasks', explicit: false })
  })

  it('redirects explicit cross-artifact revisions and clarifies ambiguous requests', () => {
    expect(
      resolveAssistantRequestTarget({
        instruction: 'Update the checkout design to show the payment status.',
        activeTarget: 'prd',
        availableTargets,
      }),
    ).toEqual({ kind: 'target', target: 'design', explicit: true })

    const ambiguous = resolveAssistantRequestTarget({
      instruction: 'Update the design requirements for checkout.',
      activeTarget: 'prd',
      availableTargets,
    })
    expect(ambiguous.kind).toBe('clarify')

    // An email address never opens an artifact target command.
    expect(
      resolveAssistantRequestTarget({
        instruction: 'Email team@catalog.test about the rollout note.',
        activeTarget: 'prd',
        availableTargets,
      }),
    ).toEqual({ kind: 'target', target: 'prd', explicit: false })
  })
})

describe('Phase 3 contextual shortcuts', () => {
  it('uses actual project screens and features instead of hardcoded product data', () => {
    const project = contextualProject({
      designGenerationResult: artifact(),
      featureCanvasState: {
        ...contextualProject().featureCanvasState!,
        nodes: [
          {
            id: 'root',
            kind: 'project',
            parentId: null,
            title: 'Shopfront',
            description: '',
            priority: 'must-have',
            order: 0,
          },
          {
            id: 'feat_catalog',
            kind: 'feature',
            parentId: 'root',
            title: 'Product catalog',
            description: '',
            priority: 'must-have',
            order: 1,
          },
          {
            id: 'feat_checkout',
            kind: 'feature',
            parentId: 'root',
            title: 'Checkout',
            description: '',
            priority: 'must-have',
            order: 2,
          },
        ],
      },
    })
    const designShortcuts = generateContextualShortcuts({ target: 'design', project })
    expect(designShortcuts.map((shortcut) => shortcut.label)).toEqual([
      'Review Catalog states',
      'Review Checkout states',
    ])
    expect(designShortcuts.map((shortcut) => shortcut.prompt).join(' ')).toContain('Shopfront')
    expect(designShortcuts.map((shortcut) => shortcut.label).join(' ')).not.toMatch(
      /Fintrack|Transactions/,
    )

    // A project without Checkout/Payment screens does not receive those shortcuts.
    const finance = createSourceProjectFixtures('owner_finance')[0]!
    const financeDesign = artifact()
    financeDesign.screens = [
      screen('screen_tx', 'Transactions'),
      screen('screen_budget', 'Budgets'),
    ]
    const financeShortcuts = generateContextualShortcuts({
      target: 'design',
      project: { ...finance, designGenerationResult: financeDesign },
    })
    expect(financeShortcuts.map((shortcut) => shortcut.label).join(' ')).toContain('Transactions')
    expect(financeShortcuts.map((shortcut) => shortcut.label).join(' ')).not.toContain('Checkout')
  })

  it('adapts AC and Build shortcuts to actual criteria and selected tasks', async () => {
    const project = contextualProject({
      acWorkspaceState: {
        projectId: PROJECT_ID,
        revision: 'ac_r1',
        criteria: [
          criterion('AC-1', 'Reject invalid card payment', 'feat_checkout', 'Checkout'),
          criterion('AC-2', 'Show catalog items', 'feat_catalog', 'Catalog'),
        ],
        versions: [],
        conversations: [],
        activeConversationId: 'conv_ac',
        source: {
          operationId: 'op_r1',
          sourcePrdRevision: 'prd_r1',
          sourceMeaningfulPrdRevision: 'prd_m1',
          sourceFeatureRevision: 'features_r1',
          generatedAt: NOW,
        },
        nextDisplayNumber: 3,
      },
      featureCanvasState: {
        ...contextualProject().featureCanvasState!,
        nodes: [
          {
            id: 'root',
            kind: 'project',
            parentId: null,
            title: 'Shopfront',
            description: '',
            priority: 'must-have',
            order: 0,
          },
          {
            id: 'feat_catalog',
            kind: 'feature',
            parentId: 'root',
            title: 'Product catalog',
            description: '',
            priority: 'must-have',
            order: 1,
          },
          {
            id: 'feat_checkout',
            kind: 'feature',
            parentId: 'root',
            title: 'Payment processing',
            description: '',
            priority: 'must-have',
            order: 2,
          },
        ],
      },
    })
    const acShortcuts = generateContextualShortcuts({ target: 'ac', project })
    const allAcShortcuts = acShortcuts
      .map((shortcut) => `${shortcut.label} ${shortcut.prompt}`)
      .join(' ')
    expect(allAcShortcuts).toContain('Payment processing')
    expect(allAcShortcuts).toContain('Reject invalid card payment')
    expect(allAcShortcuts).not.toMatch(/Review testability|Align with Spec|coverage gaps/i)

    const workspace = initializeTaskWorkspace(
      PROJECT_ID,
      {
        operationId: 'op_tasks',
        projectId: PROJECT_ID,
        sourcePrdRevision: 'prd_r1',
        sourceAcRevision: 'ac_r1',
        sourceFeatureRevision: 'features_r1',
        sourceStackRevision: 'stack_r1',
        generatedAt: NOW,
        tasks: [
          {
            id: 'task_payment',
            displayId: 'T-021',
            title: 'Integrate payment provider',
            description: 'Wire payment validation.',
            groupId: 'core',
            featureIds: ['feat_checkout'],
            sourceRequirementIds: [],
            sourceCriterionIds: ['AC-1'],
            prerequisiteTaskIds: [],
            status: 'To do',
          },
        ],
      },
      NOW,
    )
    const withoutSelection = generateContextualShortcuts({
      target: 'tasks',
      project: contextualProject({ taskWorkspaceState: workspace }),
    })
    // Without a selection the plan itself is the context, never "this task".
    expect(withoutSelection.length).toBeGreaterThan(0)
    expect(withoutSelection.map((shortcut) => shortcut.prompt).join(' ')).toContain(
      'Integrate payment provider',
    )
    expect(withoutSelection.map((shortcut) => shortcut.prompt).join(' ')).not.toMatch(
      /selected task|this task/i,
    )

    const withSelection = generateContextualShortcuts({
      target: 'tasks',
      project: contextualProject({ taskWorkspaceState: workspace }),
      selectedContext: {
        target: 'tasks',
        context: { projectId: PROJECT_ID, selectedTaskIds: ['task_payment'] },
      },
    })
    expect(withSelection.map((shortcut) => shortcut.label)).toContain('Split T-021')
    expect(withSelection.find((shortcut) => shortcut.label === 'Split T-021')?.prompt).toContain(
      'Integrate payment provider',
    )

    const selectedAcContext = {
      projectId: PROJECT_ID,
      artifactId: `ac_${PROJECT_ID}`,
      criterionId: 'AC-1',
      moduleTitle: 'Checkout',
      title: 'Reject invalid card payment',
      givenText: 'a precondition',
      whenText: 'an action occurs',
      thenText: 'the expected result is visible',
      additionalConditions: [],
      featureId: 'feat_checkout',
      sourceRequirementIds: [],
      baseRevision: 'ac_r1',
    }
    const selectedShortcuts = generateContextualShortcuts({
      target: 'ac',
      project,
      selectedContext: { target: 'ac', context: selectedAcContext },
    })
    const reviseShortcut = selectedShortcuts.find(
      (shortcut) => shortcut.action.key === 'revise-criterion',
    )!
    const acResponse = await mockAcAssistantService.sendInstruction({
      project,
      workspace: project.acWorkspaceState!,
      projectId: PROJECT_ID,
      artifactId: `ac_${PROJECT_ID}`,
      baseAcRevision: 'ac_r1',
      sourcePrdRevision: 'prd_r1',
      sourceFeatureRevision: 'features_r1',
      instruction: reviseShortcut.prompt,
      selectedContext: selectedAcContext,
      delayMs: 0,
    })
    expect(acResponse.kind).toBe('proposal')
    if (acResponse.kind === 'proposal') {
      expect(acResponse.proposal.changes[0]?.kind).toBe('modify')
      expect(acResponse.proposal.changes[0]?.after?.whenText).toContain('explicitly')
    }
  })

  it('generates feature-specific Spec actions for the actual project and not for other domains', () => {
    const support = supportProject()
    const supportShortcuts = generateContextualShortcuts({ target: 'prd', project: support })
    const supportText = supportShortcuts
      .map((shortcut) => `${shortcut.label} ${shortcut.prompt}`)
      .join(' ')
    expect(supportText).toMatch(/Escalation rules/)
    expect(supportText).toMatch(/Agent permissions/)
    // The Spec never mentions failures, so that review outranks a third feature.
    expect(supportShortcuts.map((shortcut) => shortcut.label)).toContain('Review error handling')
    expect(supportText).toContain('Plan Internal')
    expect(supportText).toContain('Deskly')
    expect(supportShortcuts.at(-1)?.label).toBe('Change technology stack')
    expect(supportText).not.toMatch(
      /Review Overview|Review Product Summary|Find missing requirements|Check scope consistency|Review testability/,
    )
    const supportAcText = generateContextualShortcuts({ target: 'ac', project: support })
      .map((shortcut) => `${shortcut.label} ${shortcut.prompt}`)
      .join(' ')
    expect(supportAcText).toMatch(/Ticket management/i)
    expect(supportAcText).not.toMatch(/Review testability|Align with Spec|coverage gaps/i)
    const supportDesignText = generateContextualShortcuts({ target: 'design', project: support })
      .map((shortcut) => `${shortcut.label} ${shortcut.prompt}`)
      .join(' ')
    expect(supportDesignText).toContain('Ticket Detail')
    expect(supportDesignText).toContain('Ticket Queue')

    const [finance] = createSourceProjectFixtures('owner_finance')
    const financePrd = initializePrdWorkspaceFromProject(finance!)
    if (!financePrd.ok) throw new Error('Expected finance Spec seed')
    const financeProject = { ...finance!, prdWorkspaceState: financePrd.state }
    const financeShortcuts = generateContextualShortcuts({ target: 'prd', project: financeProject })
    const financeText = financeShortcuts
      .map((shortcut) => `${shortcut.label} ${shortcut.prompt}`)
      .join(' ')
    expect(financeText).toContain('Fintrack')
    expect(financeText).not.toMatch(
      /Escalation rules|Agent permissions|Ticket lifecycle|support ticket/i,
    )
    const financeDesign = artifact()
    financeDesign.projectId = finance!.id
    financeDesign.screens = [
      screen('screen_tx', 'Transactions'),
      screen('screen_budget', 'Budgets'),
    ]
    const financeDesignText = generateContextualShortcuts({
      target: 'design',
      project: { ...finance!, designGenerationResult: financeDesign },
    })
      .map((shortcut) => `${shortcut.label} ${shortcut.prompt}`)
      .join(' ')
    expect(financeDesignText).toContain('Transactions')
    expect(financeDesignText).not.toMatch(/Ticket Detail|Ticket Queue|support ticket/i)
  })

  it('prioritizes the selected Spec requirement and keeps internal identity out of prompts', () => {
    const support = supportProject()
    const document = support.prdWorkspaceState!.document
    const selectedText = 'Support agents handle customer tickets in shared queues.'
    const shortcuts = generateContextualShortcuts({
      target: 'prd',
      project: support,
      selectedContext: {
        target: 'prd',
        context: {
          projectId: PROJECT_ID,
          documentId: document.id,
          baseRevision: document.documentRevision,
          blockId: null,
          sectionId: 'sec_plan_internal',
          sectionTitle: 'Plan Internal',
          selectedText,
          contextExcerpt: selectedText,
        },
      },
    })
    expect(shortcuts.length).toBeGreaterThan(0)
    expect(shortcuts[0]?.prompt).toContain(selectedText)
    expect(shortcuts.map((shortcut) => shortcut.prompt).join(' ')).not.toContain(
      'sec_plan_internal',
    )
    expect(shortcuts.map((shortcut) => shortcut.prompt).join(' ')).not.toContain('feat_')
    expect(shortcuts.map((shortcut) => shortcut.label).at(-1)).toBe('Change technology stack')
  })

  it('produces supported element-level Design suggestions and drops deleted entities', () => {
    const designArtifact = artifact()
    const project = contextualProject({ designGenerationResult: designArtifact })
    const resolved = resolveDesignArtifactScreens(designArtifact)[0]!
    const heading = firstHeadingTarget(resolved.html ?? '')!
    const description = describeDesignElementTarget(resolved.html ?? '', heading)
    if (!description.ok) throw new Error('Expected selected element description')
    const selectedContext = {
      target: 'design' as const,
      context: {
        projectId: PROJECT_ID,
        artifactId: designArtifact.id,
        versionId: designArtifact.versionId,
        sourceRevision: designArtifact.versionId,
        screenId: 'screen_catalog',
        screenName: 'Catalog',
        scope: 'element' as const,
        elementId: heading.elementId ?? null,
        elementKind: 'heading',
        elementLabel: 'Catalog',
        elementPath: [...(heading.path ?? [])],
        elementTag: heading.tag,
        elementSignature: heading.signature,
      },
    }
    const shortcuts = generateContextualShortcuts({
      target: 'design',
      project,
      selectedContext,
    })
    expect(shortcuts.map((shortcut) => shortcut.label)).toEqual(['Edit Catalog', 'Remove Catalog'])
    expect(shortcuts.map((shortcut) => shortcut.prompt).join(' ')).toContain('Catalog screen')
    expect(shortcuts.map((shortcut) => shortcut.prompt).join(' ')).not.toContain('de_')

    const withoutCatalog: ProjectDesignArtifact = {
      ...designArtifact,
      screens: designArtifact.screens.filter((item) => item.id !== 'screen_catalog'),
    }
    const afterDelete = generateContextualShortcuts({
      target: 'design',
      project: contextualProject({ designGenerationResult: withoutCatalog }),
      selectedContext,
    })
    expect(afterDelete.map((shortcut) => shortcut.label).join(' ')).not.toContain('Catalog')
  })

  it('removes shortcuts for deleted criteria and tasks', () => {
    const base = contextualProject({
      featureCanvasState: {
        ...contextualProject().featureCanvasState!,
        nodes: [
          {
            id: 'root',
            kind: 'project',
            parentId: null,
            title: 'Shopfront',
            description: '',
            priority: 'must-have',
            order: 0,
          },
          {
            id: 'feat_checkout',
            kind: 'feature',
            parentId: 'root',
            title: 'Payment processing',
            description: '',
            priority: 'must-have',
            order: 1,
          },
        ],
      },
      acWorkspaceState: {
        projectId: PROJECT_ID,
        revision: 'ac_r1',
        criteria: [criterion('AC-1', 'Reject invalid card payment', 'feat_checkout', 'Checkout')],
        versions: [],
        conversations: [],
        activeConversationId: 'conv_ac',
        source: {
          operationId: 'op_r1',
          sourcePrdRevision: 'prd_r1',
          sourceMeaningfulPrdRevision: 'prd_m1',
          sourceFeatureRevision: 'features_r1',
          generatedAt: NOW,
        },
        nextDisplayNumber: 2,
      },
    })
    const acSelection = {
      target: 'ac' as const,
      context: {
        projectId: PROJECT_ID,
        artifactId: `ac_${PROJECT_ID}`,
        criterionId: 'AC-1',
        moduleTitle: 'Checkout',
        title: 'Reject invalid card payment',
        givenText: 'a precondition',
        whenText: 'an action occurs',
        thenText: 'the expected result is visible',
        additionalConditions: [],
        featureId: 'feat_checkout',
        sourceRequirementIds: [],
        baseRevision: 'ac_r1',
      },
    }
    const withCriterion = generateContextualShortcuts({
      target: 'ac',
      project: base,
      selectedContext: acSelection,
    })
    expect(withCriterion.map((shortcut) => shortcut.prompt).join(' ')).toContain('AC-1')
    const deletedCriterion = {
      ...base,
      acWorkspaceState: { ...base.acWorkspaceState!, criteria: [] },
    }
    expect(
      generateContextualShortcuts({
        target: 'ac',
        project: deletedCriterion,
        selectedContext: acSelection,
      })
        .map((shortcut) => `${shortcut.id} ${shortcut.label} ${shortcut.prompt}`)
        .join(' '),
    ).not.toMatch(/AC-1|selected criterion|Reject invalid card payment|Find overlapping/)

    const workspace = initializeTaskWorkspace(
      PROJECT_ID,
      {
        operationId: 'op_tasks_delete',
        projectId: PROJECT_ID,
        sourcePrdRevision: 'prd_r1',
        sourceAcRevision: 'ac_r1',
        sourceFeatureRevision: 'features_r1',
        sourceStackRevision: 'stack_r1',
        generatedAt: NOW,
        tasks: [
          {
            id: 'task_only',
            displayId: 'T-014',
            title: 'Build ticket assignment',
            description: 'Assign tickets to agents.',
            groupId: 'core',
            featureIds: [],
            sourceRequirementIds: [],
            sourceCriterionIds: [],
            prerequisiteTaskIds: [],
            status: 'To do',
          },
        ],
      },
      NOW,
    )
    const taskSelection = {
      target: 'tasks' as const,
      context: { projectId: PROJECT_ID, selectedTaskIds: ['task_only'] },
    }
    expect(
      generateContextualShortcuts({
        target: 'tasks',
        project: contextualProject({ taskWorkspaceState: workspace }),
        selectedContext: taskSelection,
      }).map((shortcut) => shortcut.label),
    ).toEqual(['Split T-014', 'Clarify T-014 checks'])
    const emptyTasks = { ...workspace, tasks: [] }
    expect(
      generateContextualShortcuts({
        target: 'tasks',
        project: contextualProject({ taskWorkspaceState: emptyTasks }),
        selectedContext: taskSelection,
      })
        .map((shortcut) => `${shortcut.id} ${shortcut.label} ${shortcut.prompt}`)
        .join(' '),
    ).not.toMatch(/T-014|Split/)
  })

  it('maps generated Spec and Design shortcuts to supported assistant behavior', async () => {
    const support = supportProject()
    const specShortcuts = generateContextualShortcuts({ target: 'prd', project: support })
    const extendShortcut = specShortcuts.find((item) => item.label === 'Extend Escalation rules')!
    const specResponse = await mockPrdAssistantService.sendInstruction({
      project: support,
      document: support.prdWorkspaceState!.document,
      instruction: extendShortcut.prompt,
      delayMs: 0,
    })
    expect(specResponse.kind).toBe('proposal')
    if (specResponse.kind === 'proposal') {
      expect(JSON.stringify(specResponse.proposal.proposedContent)).toContain('Escalation rules')
      expect(specResponse.proposal.affectedSections.map((section) => section.heading)).toContain(
        '1. Plan Internal',
      )
    }

    const designArtifact = artifact()
    const designProject = contextualProject({ designGenerationResult: designArtifact })
    const designShortcuts = generateContextualShortcuts({
      target: 'design',
      project: designProject,
    })
    const [catalog, checkout] = resolveDesignArtifactScreens(designArtifact)
    const review = designShortcuts.find((item) => item.label === 'Review Catalog states')!
    const send = (instruction: string, element?: ReturnType<typeof firstHeadingTarget>) =>
      mockDesignAssistantService.sendInstruction({
        projectId: PROJECT_ID,
        projectName: 'Shopfront',
        artifactId: designArtifact.id,
        versionId: designArtifact.versionId,
        screenId: 'screen_catalog',
        screenName: 'Catalog',
        scope: element ? 'element' : 'frame',
        screens: [catalog!, checkout!],
        instruction,
        designDirection: designArtifact.designDirection,
        sourceDocument: null,
        criteria: [],
        delayMs: 0,
        ...(element
          ? {
              elementPath: element.path,
              elementTag: element.tag,
              elementSignature: element.signature,
            }
          : {}),
      })
    const reviewed = await send(review.prompt)
    expect(reviewed.kind).toBe('informational')
    expect(reviewed.assistantMessage).toContain('Reviewed Catalog in Shopfront')
    expect(reviewed.limited).toBeFalsy()

    const heading = firstHeadingTarget(catalog!.html ?? '')!
    const remove = generateContextualShortcuts({
      target: 'design',
      project: designProject,
      selectedContext: {
        target: 'design',
        context: {
          projectId: PROJECT_ID,
          artifactId: designArtifact.id,
          versionId: designArtifact.versionId,
          sourceRevision: designArtifact.versionId,
          screenId: 'screen_catalog',
          screenName: 'Catalog',
          scope: 'element',
          elementId: null,
          elementPath: [...(heading.path ?? [])],
          elementTag: heading.tag,
          elementSignature: heading.signature,
          elementLabel: 'Catalog',
        },
      },
    }).find((item) => item.label === 'Remove Catalog')!
    const removed = await send(remove.prompt, heading)
    expect(removed.kind).toBe('proposal')
    expect(removed.proposal?.proposedScreens[0]?.html).not.toContain('<h1>')
    expect(removed.proposal?.proposedScreens[0]?.html).toContain('Catalog content')
  })

  it('keeps the technology stack shortcut honest and routes it to the canonical workflow', async () => {
    const support = supportProject()
    const shortcut = generateContextualShortcuts({ target: 'prd', project: support }).find(
      (item) => item.label === 'Change technology stack',
    )
    expect(shortcut).toBeDefined()
    expect(shortcut?.prompt).toContain('Deskly')
    expect(shortcut?.prompt).toMatch(/Tech Stack/i)
    expect(shortcut?.prompt).not.toMatch(
      /I (?:have )?(?:changed|updated|saved) the (?:technology )?stack/i,
    )
    const response = await mockPrdAssistantService.sendInstruction({
      project: support,
      document: support.prdWorkspaceState!.document,
      instruction: shortcut!.prompt,
      delayMs: 0,
    })
    expect(response.kind).toBe('informational')
    expect(response.assistantMessage).toContain('Tech Stack editor')
    expect(response.assistantMessage).toContain('No technology stack changes were made')
  })

  it('submits a shortcut with its target and matching selected context', () => {
    const project = contextualProject()
    const shortcuts = generateContextualShortcuts({ target: 'design', project })
    const checkoutShortcut = shortcuts.find((shortcut) => shortcut.label.includes('Checkout'))!
    expect(checkoutShortcut.target).toBe('design')
    expect(checkoutShortcut.prompt).toContain('Checkout')
    expect(checkoutShortcut.prompt).toContain('Shopfront')
    expect(checkoutShortcut.prompt).not.toMatch(/Crafting|Bringing your ideas|Unlocking/)
  })
})

describe('shortcut quality', () => {
  const LONG_FEATURE = 'Cross-department inventory reconciliation and approval routing'
  const LONG_IDEA =
    'A planning workspace that lets warehouse managers, finance reviewers and external auditors reconcile inventory counts across every department, resolve differences, and publish an approved monthly statement for the whole company.'

  function renamed(title: string): ProjectRecord {
    const base = supportProject({ description: LONG_IDEA })
    return {
      ...base,
      featureCanvasState: {
        ...base.featureCanvasState!,
        nodes: base.featureCanvasState!.nodes.map((node) =>
          node.kind === 'subfeature' ? { ...node, title: `${title} ${node.order + 1}` } : node,
        ),
      },
      acWorkspaceState: {
        ...base.acWorkspaceState!,
        criteria: [
          criterion('AC-S1', `${title} publishes a statement`, 'feat_ticket', 'Support operations'),
        ],
      },
      designGenerationResult: {
        ...base.designGenerationResult!,
        screens: [screen('screen_long', `${title} overview`)],
      },
    }
  }

  it.each(['prd', 'ac', 'design'] as const)(
    'keeps %s labels short and prompts complete for long project content',
    (target) => {
      const shortcuts = generateContextualShortcuts({ target, project: renamed(LONG_FEATURE) })
      expect(shortcuts.length).toBeGreaterThan(0)
      for (const { label, prompt } of shortcuts) {
        expect(label.length).toBeLessThanOrEqual(32)
        expect(`${label} ${prompt}`).not.toMatch(/…|\.\.\./)
        expect(prompt).toMatch(/[.?]$/)
        expect(prompt.length).toBeGreaterThan(label.length * 2)
      }
      expect(new Set(shortcuts.map(({ label }) => label.toLowerCase())).size).toBe(shortcuts.length)
      expect(new Set(shortcuts.map(({ prompt }) => prompt)).size).toBe(shortcuts.length)
      expect(shortcuts.map(({ prompt }) => prompt).join(' ')).toContain(LONG_FEATURE)
    },
  )

  it('does not stack two verbs when a feature is named after an action', () => {
    const base = supportProject()
    const labels = generateContextualShortcuts({
      target: 'prd',
      project: {
        ...base,
        featureCanvasState: {
          ...base.featureCanvasState!,
          nodes: base.featureCanvasState!.nodes.map((node) =>
            node.id === 'sub_escalation' ? { ...node, title: 'Manage escalations' } : node,
          ),
        },
      },
    }).map(({ label }) => label)
    expect(labels).toContain('Extend Ticket management')
    expect(labels.join(' ')).not.toMatch(/Extend Manage/)
  })

  it.each(['prd', 'ac', 'design', 'tasks'] as const)(
    'suggests project-specific %s next steps while the artifact is still being written',
    (target) => {
      const pending = (project: ProjectRecord): ProjectRecord => ({
        ...project,
        prdWorkspaceState: undefined,
        acWorkspaceState: undefined,
        acceptanceCriteriaGenerationResult: undefined,
        designGenerationResult: undefined,
        taskWorkspaceState: undefined,
        taskGenerationResult: undefined,
      })
      const project = pending(supportProject())
      const shortcuts = generateContextualShortcuts({ target, project })
      const text = shortcuts.map(({ prompt }) => prompt).join(' ')
      expect(shortcuts.length).toBeGreaterThan(1)
      expect(shortcuts.every((shortcut) => shortcut.target === target)).toBe(true)
      expect(text).toContain('Deskly')
      expect(text).toMatch(/Ticket management|Escalation rules/)
      // Nothing is known about the content yet, so nothing may be claimed about it.
      expect(text).not.toMatch(/none yet|do not cover|existing criteria|selected/i)

      const others = (['prd', 'ac', 'design', 'tasks'] as const).filter((item) => item !== target)
      const elsewhere = others.flatMap((item) =>
        generateContextualShortcuts({ target: item, project }).map(({ prompt }) => prompt),
      )
      expect(shortcuts.filter(({ prompt }) => elsewhere.includes(prompt))).toEqual([])

      const withoutScope = generateContextualShortcuts({
        target,
        project: { ...project, featureCanvasState: undefined },
      })
      expect(withoutScope.length).toBeGreaterThan(0)
      expect(withoutScope.map(({ prompt }) => prompt).join(' ')).toContain('Deskly')
    },
  )

  it('does not claim that a Spec in another language lacks what it describes', () => {
    const support = supportProject()
    const state = support.prdWorkspaceState!
    const nodes = support.featureCanvasState!.nodes.map((node) =>
      node.id === 'sub_escalation' ? { ...node, title: 'Kelola eskalasi tiket' } : node,
    )
    const shortcuts = generateContextualShortcuts({
      target: 'prd',
      project: {
        ...support,
        featureCanvasState: { ...support.featureCanvasState!, nodes },
        prdWorkspaceState: {
          ...state,
          document: {
            ...state.document,
            content: {
              type: 'doc',
              content: [
                {
                  type: 'paragraph',
                  content: [
                    {
                      type: 'text',
                      text: 'Jika penyimpanan gagal, tampilkan pesan kesalahan. Hak akses mengikuti peran admin.',
                    },
                  ],
                },
              ],
            },
          },
        },
      },
    })
    const text = shortcuts.map(({ label, prompt }) => `${label} ${prompt}`).join(' ')
    expect(text).not.toMatch(/missing error states/i)
    expect(shortcuts.map(({ label }) => label)).toContain('Review access permissions')
    expect(text).not.toMatch(/Extend Kelola/)
  })

  it('offers complete, specific edits for the current selection only', () => {
    expect(buildSelectionActions(null)).toEqual([])
    const spec = buildSelectionActions({
      target: 'prd',
      context: {
        projectId: PROJECT_ID,
        documentId: 'doc',
        baseRevision: 'r1',
        blockId: null,
        sectionId: 'sec_plan_internal',
        sectionTitle: '1. Plan Internal',
        selectedText: 'Agents handle tickets.',
        contextExcerpt: 'Agents handle tickets.',
      },
    })
    const acs = buildSelectionActions({
      target: 'ac',
      context: {
        projectId: PROJECT_ID,
        artifactId: 'ac_1',
        sourceRequirementIds: [],
        criterionId: 'AC-1',
        featureId: 'feat_ticket',
        moduleTitle: 'Support operations',
        title: 'Assign tickets',
        baseRevision: 'r1',
        givenText: 'g',
        whenText: 'w',
        thenText: 't',
        additionalConditions: [],
      },
    })
    for (const [actions, subject] of [
      [spec, 'Plan Internal'],
      [acs, 'Assign tickets'],
    ] as const) {
      expect(actions.map(({ action }) => action)).toEqual([
        'clarity',
        'concise',
        'expand',
        'rewrite',
      ])
      for (const { prompt } of actions) expect(prompt).toContain(subject)
      expect(new Set(actions.map(({ prompt }) => prompt)).size).toBe(4)
      expect(actions.map(({ prompt }) => prompt).join(' ')).not.toMatch(/Improve|cleanly|better/i)
    }
  })

  it('keeps ids stable when unrelated project data changes', () => {
    const project = supportProject()
    const ids = (value: ProjectRecord) =>
      generateContextualShortcuts({ target: 'prd', project: value }).map(({ id }) => id)
    expect(ids({ ...project, updatedAt: '2027-01-01T00:00:00.000Z' })).toEqual(ids(project))
  })

  it('names the acceptance scenarios a feature is actually missing', () => {
    const base = supportProject()
    const withScenarios = (...types: Array<AcceptanceCriterion['scenarioType']>) =>
      generateContextualShortcuts({
        target: 'ac',
        project: {
          ...base,
          acWorkspaceState: {
            ...base.acWorkspaceState!,
            criteria: types.map((scenarioType, index) => ({
              ...criterion(`AC-${index}`, `Assign ticket ${index}`, 'feat_ticket', 'Support'),
              scenarioType,
            })),
          },
        },
      })
        .map(({ prompt }) => prompt)
        .join(' ')
    expect(withScenarios('happy-path')).toMatch(/invalid input and failure/i)
    expect(withScenarios('happy-path', 'validation', 'error-handling')).not.toMatch(
      /do not cover invalid input/i,
    )
  })

  it('does not present stale selected text or a removed section as the current selection', () => {
    const support = supportProject()
    const document = support.prdWorkspaceState!.document
    const shortcuts = generateContextualShortcuts({
      target: 'prd',
      project: support,
      selectedContext: {
        target: 'prd',
        context: {
          projectId: PROJECT_ID,
          documentId: document.id,
          baseRevision: 'an_older_revision',
          blockId: null,
          sectionId: 'sec_plan_internal',
          sectionTitle: 'Plan Internal',
          selectedText: 'Text that no longer exists.',
          contextExcerpt: 'Text that no longer exists.',
        },
      },
    })
    expect(shortcuts.map(({ prompt }) => prompt).join(' ')).not.toContain('no longer exists')
  })

  it('never exceeds what the assistant accepts, even for a very long selection', () => {
    const support = supportProject()
    const document = support.prdWorkspaceState!.document
    const selectedText = 'Agents must record every handover decision. '.repeat(80).trim()
    const shortcuts = generateContextualShortcuts({
      target: 'prd',
      project: support,
      selectedContext: {
        target: 'prd',
        context: {
          projectId: PROJECT_ID,
          documentId: document.id,
          baseRevision: document.documentRevision,
          blockId: null,
          sectionId: 'sec_plan_internal',
          sectionTitle: 'Plan Internal',
          selectedText,
          contextExcerpt: selectedText,
        },
      },
    })
    expect(shortcuts[0]?.prompt).toMatch(/selected/i)
    expect(Math.max(...shortcuts.map(({ prompt }) => prompt.length))).toBeLessThan(2_000)
  })
})

describe('Phase 3 Design assistant dispatch and proposal handling', () => {
  it('uses the locked design element context and produces a reviewable proposal for that target', async () => {
    const designArtifact = artifact()
    const project = contextualProject({ designGenerationResult: designArtifact })
    const request: LockedProjectAssistantRequest = {
      requestId: 'request_1',
      projectId: PROJECT_ID,
      conversationId: 'conversation_1',
      target: 'design',
      message: 'Change the heading to "Fresh arrivals"',
      baseRevision: designArtifact.versionId,
      conversationHistory: [],
      context: {
        target: 'design',
        context: {
          projectId: PROJECT_ID,
          artifactId: designArtifact.id,
          versionId: designArtifact.versionId,
          sourceRevision: designArtifact.versionId,
          screenId: 'screen_catalog',
          screenName: 'Catalog',
          scope: 'element',
          elementId: null,
          elementKind: 'heading',
          elementLabel: 'Catalog',
          elementPath: [0, 1, 0, 0],
          elementTag: 'h1',
          elementSignature: 'h1|Catalog|',
        },
      },
    }
    const services = {
      prd: mockPrdAssistantService,
      ac: mockAcAssistantService,
      design: mockDesignAssistantService,
      tasks: mockTaskAssistantService,
    }
    // The fixture screen has no html; materialize deterministic HTML through
    // the resolver used by the dispatcher and read its actual heading target.
    const resolved = resolveDesignArtifactScreens(designArtifact)[0]!
    const heading = firstHeadingTarget(resolved.html ?? '')!
    const lockedContext = request.context
    if (!lockedContext || lockedContext.target !== 'design') {
      throw new Error('Expected a locked design context')
    }
    request.context = {
      target: 'design',
      context: {
        ...lockedContext.context,
        elementId: heading.elementId ?? null,
        elementPath: [...(heading.path ?? [])],
        elementTag: heading.tag ?? 'h1',
        elementSignature: heading.signature ?? '',
        elementLabel: 'Catalog',
      },
    }
    const result = await dispatchProjectAssistantRequest(project, request, services)
    expect(result.proposalId).toBeTruthy()
    expect(result.workspaceUpdate?.target).toBe('design')
    if (result.workspaceUpdate?.target !== 'design') return
    const proposal = result.workspaceUpdate.state.proposals?.find(
      (item) => item.id === result.proposalId,
    )
    expect(proposal?.screenId).toBe('screen_catalog')
    expect(proposal?.proposedScreens[0]?.html).toContain('Fresh arrivals')
    expect(proposal?.proposedScreens[0]?.html).not.toContain('<h1>Catalog</h1>')

    // Apply advances only the Design content revision and preserves the other screen.
    const withProposal: ProjectRecord = {
      ...project,
      designGenerationResult: result.workspaceUpdate.state,
    }
    const applied = applyProjectAssistantProposal(withProposal, result.proposalId!)
    expect(applied?.result).toBe('applied')
    expect(applied?.update.target).toBe('design')
    if (applied?.update.target !== 'design') return
    expect(applied.update.state.versionId).toBe('designver_proj_context_2')
    expect(applied.update.state.screens[0]?.html).toContain('Fresh arrivals')
    expect(applied.update.state.screens[1]?.html).toBe(designArtifact.screens[1]?.html)

    // Discarding alone never mutates the canonical Design content.
    const discarded = discardProjectAssistantProposal(withProposal, result.proposalId!)
    expect(discarded?.target).toBe('design')
    if (discarded?.target !== 'design') return
    expect(discarded.state.screens[0]?.html).toBe(designArtifact.screens[0]?.html)
    expect(discarded.state.versionId).toBe(designArtifact.versionId)
    expect(discarded.state.proposals?.find((item) => item.id === result.proposalId)?.status).toBe(
      'discarded',
    )
  })

  it('keeps identically labelled elements distinguishable by their target identity', async () => {
    const html =
      '<!DOCTYPE html><html><body><main><button>Add to cart</button><button>Add to cart</button></main></body></html>'
    const designArtifact = artifact()
    designArtifact.screens[0] = { ...designArtifact.screens[0]!, html }
    // Use the parser path for the second button so only it changes.
    const match = findElementByText(html, 'Add to cart')
    expect(match).not.toBeNull()
    // findElementByText selects the first deepest match; build the second
    // sibling target explicitly by path through the parser's element order.
    const first = match!.target
    const secondPath = [...(first.path ?? [])]
    secondPath[secondPath.length - 1] = (secondPath[secondPath.length - 1] ?? 0) + 1
    const result = await mockDesignAssistantService.sendInstruction({
      projectId: PROJECT_ID,
      projectName: 'Shopfront',
      artifactId: designArtifact.id,
      versionId: designArtifact.versionId,
      screenId: 'screen_catalog',
      screenName: 'Catalog',
      scope: 'element',
      elementId: null,
      elementLabel: 'Add to cart',
      elementPath: secondPath,
      elementTag: 'button',
      elementSignature: 'button|Add to cart|',
      screens: designArtifact.screens,
      instruction: 'Change the button text to "Buy now"',
      designDirection: designArtifact.designDirection,
      sourceDocument: null,
      criteria: [],
      delayMs: 0,
    })
    expect(result.kind).toBe('proposal')
    const proposalHtml = result.proposal?.proposedScreens[0]?.html ?? ''
    expect(proposalHtml).toContain('<button>Add to cart</button>')
    expect(proposalHtml).toMatch(/<button[^>]*>Buy now<\/button>/)
  })
})
