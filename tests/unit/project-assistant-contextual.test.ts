import { describe, expect, it } from 'vitest'
import { resolveAssistantRequestTarget } from '@/features/project-assistant/domain/request-routing'
import { generateContextualShortcuts } from '@/features/project-assistant/domain/contextual-shortcuts'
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
import { resolveDesignArtifactScreens } from '@/features/design/domain/artifact-content'
import { findElementByText, firstHeadingTarget } from '@/features/design/domain/content-editing'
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
    expect(designShortcuts.map((shortcut) => shortcut.label)).toEqual(
      expect.arrayContaining(['Review Catalog layout', 'Review Checkout flow']),
    )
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

  it('adapts AC and Build shortcuts to actual criteria and selected tasks', () => {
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
    expect(acShortcuts.map((shortcut) => shortcut.label)).toContain('Check payment failures')
    expect(
      acShortcuts.find((shortcut) => shortcut.label === 'Check payment failures')?.prompt,
    ).toContain('Payment processing')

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
    expect(withoutSelection.map((shortcut) => shortcut.label)).not.toContain('Split T-021')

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
