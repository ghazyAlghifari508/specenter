// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import {
  AdminAiOperationsSearchSchema,
  AdminSubscriptionsSearchSchema,
  AdminSystemHealthSearchSchema,
  AdminTransactionsSearchSchema,
  createDefaultAdminAuditFilter,
  parseAdminSearch,
} from '@/features/admin/domain/admin-schema'
import { createAdminDataset } from '@/features/admin/fixtures/admin-fixtures'
import { selectAttentionSummary } from '@/features/admin/overview/overview-selectors'
import {
  BILLING_DEMO_NOW,
  createBillingFixture,
  createFreeBillingRecord,
} from '@/features/billing/domain/billing-fixtures'
import { createCheckoutIntent } from '@/features/billing/domain/checkout-intent'
import { findPayment } from '@/features/billing/domain/payment-selectors'
import { allocateUsage, computeUsageNumbers } from '@/features/billing/domain/usage-policy'
import {
  computeHierarchyRevision,
  type FeatureHierarchyNode,
} from '@/features/feature-canvas/domain/hierarchy-schema'
import {
  clearPendingIdeaDraft,
  readPendingIdeaDraft,
  resolvePendingIdeaDestination,
  savePendingIdeaDraft,
  savePendingIdeaPlatform,
} from '@/lib/pending-idea'
import {
  readSelectedPlanDraft,
  saveSelectedPlanDraft,
} from '@/features/pricing/lib/plan-selection-handoff'
import { initializePrdWorkspaceFromProject } from '@/features/prd/domain/document-seed'
import {
  buildExportManifest,
  getExportArtifactInventory,
} from '@/features/project-export/domain/export-snapshot'
import { buildImplementationPrompt } from '@/features/project-handoff/domain/implementation-prompt'
import type { ConfirmedDiscoveryContext, DiscoveryDraft } from '@/schemas/discovery'
import type { ProjectRecord } from '@/schemas/project'
import type { TaskProgressEvent, TaskSeed } from '@/schemas/task'
import { computeDiscoveryRevision } from '@/schemas/tech-stack'
import {
  acknowledgeTaskReview,
  addDependency,
  addTask,
  applyCliProgressEvent,
  initializeTaskWorkspace,
  markRequirementsChanged,
  setTaskStatus,
} from '@/features/tasks/domain/task-commands'
import { buildF17HandoffModel } from '@/features/tasks/domain/f17-handoff'
import { getStatusCounts } from '@/features/tasks/domain/implementation-progress'
import { useTaskWorkspaceStore } from '@/features/tasks/store/task-workspace-store'
import { BillingUsageError, type BillingService } from '@/services/billing'
import { createMockAdminService } from '@/services/mock/admin'
import {
  createEmptyAdminState,
  createInMemoryAdminStorage,
  readStoredAccountRestriction,
  writeAdminState,
} from '@/services/mock/admin-store'
import { createMockBillingService } from '@/services/mock/billing'
import {
  clearBillingStoreForTests,
  readBillingRecord,
  writeBillingRecord,
} from '@/services/mock/billing-store'
import {
  clearMockProjectLibrary,
  createMockProjectService,
  MOCK_PROJECTS_STORAGE_KEY,
  seedMockProjectLibrary,
} from '@/services/mock/projects'
import {
  THEME_STORAGE_KEY,
  readStoredThemePreference,
  writeStoredThemePreference,
} from '@/lib/theme'
import {
  clearLegacyMockSessionStorage,
  LEGACY_MOCK_SESSION_STORAGE_KEY,
} from '@/lib/legacy-storage'
import { resolvePostAuthDestination } from '@/schemas/auth-onboarding'
import { useSessionStore } from '@/stores/session'

const USER = {
  id: 'mock-user-google-01',
  displayName: 'Jordan Lee',
  email: 'jordan.lee@example.com',
  provider: 'google' as const,
  avatar: null,
  providerAccountId: 'google-mock-user-google-01',
  providerUsername: null,
}
const OTHER = {
  id: 'mock-user-github-01',
  displayName: 'Alex Rivera',
  email: 'alex.rivera@example.com',
  provider: 'github' as const,
  avatar: null,
  providerAccountId: 'github-mock-user-github-01',
  providerUsername: 'alex.rivera',
}
const ADMIN = USER.id
const FIXED_NOW = new Date(BILLING_DEMO_NOW)
const ISO_NOW = '2026-11-30T12:00:00.000Z'

const dataset = createAdminDataset()

function signIn(user: typeof USER | typeof OTHER = USER) {
  useSessionStore.getState().signInForTests({ ...user }, { onboardingStatus: 'completed' })
}

function billingService(): BillingService {
  return createMockBillingService({ clock: () => FIXED_NOW, delayMs: 0 })
}

function baseProject(overrides: Partial<ProjectRecord> = {}): ProjectRecord {
  return {
    id: 'proj_f25',
    ownerId: USER.id,
    name: 'Budgetly',
    description: 'Prototype project',
    lifecycle: 'active',
    planningStage: 'workspace',
    isDraft: false,
    createdAt: ISO_NOW,
    updatedAt: ISO_NOW,
    archivedAt: null,
    mainPreview: { kind: 'prd', documentLabel: 'PRD' },
    acceptancePreview: null,
    taskGraphPreview: null,
    ...overrides,
  }
}

const discoveryDraft: DiscoveryDraft = {
  ideaText: 'A budgeting app for freelancers',
  categoryKey: 'finance-fintrack',
  inferredName: 'Budgetly',
  analysisSummary: 'Freelancer budgeting',
  currentQuestionIndex: 0,
  viewMode: 'questions',
  questions: [
    {
      id: 'dq1',
      code: 'DQ01',
      sectionTitle: 'Scope',
      prompt: 'What should it do first?',
      helperText: '',
      type: 'single-choice',
      presentation: 'rows',
      required: true,
      allowOther: false,
      allowAddFeature: false,
      allowNotSureYet: false,
      allowNothingElse: false,
      options: [{ id: 'opt1', label: 'Track expenses' }],
    },
  ],
  answers: {},
  updatedAt: ISO_NOW,
}

const confirmedDiscovery: ConfirmedDiscoveryContext = {
  projectId: 'proj_f25',
  projectName: 'Budgetly',
  ideaText: 'A budgeting app for freelancers',
  categoryKey: 'finance-fintrack',
  analysisSummary: 'Freelancer budgeting',
  confirmedAt: ISO_NOW,
  items: [
    {
      questionId: 'dq1',
      code: 'DQ01',
      sectionTitle: 'Scope',
      prompt: 'What should it do first?',
      displayValue: 'Track expenses',
      rawAnswer: {
        questionId: 'dq1',
        selectedIds: ['opt1'],
        otherSelected: false,
        otherText: '',
        customItems: [],
        freeText: '',
        uncertain: false,
        optionalDeclined: false,
      },
    },
  ],
}

const taskSeeds: TaskSeed[] = [
  {
    id: 'task_01',
    displayId: 'T-001',
    title: 'Scaffold the workspace',
    description: 'Create the project skeleton.',
    groupId: 'foundation',
    featureIds: ['feat_scope'],
    sourceRequirementIds: ['req_scope'],
    sourceCriterionIds: ['AC-01'],
    prerequisiteTaskIds: [],
    status: 'To do',
  },
  {
    id: 'task_02',
    displayId: 'T-002',
    title: 'Build the expense table',
    description: 'List and filter expenses.',
    groupId: 'core',
    featureIds: ['feat_expenses'],
    sourceRequirementIds: ['req_scope'],
    sourceCriterionIds: ['AC-02'],
    prerequisiteTaskIds: ['task_01'],
    status: 'To do',
  },
]

function taskWorkspace() {
  return initializeTaskWorkspace(
    'proj_f25',
    {
      operationId: 'op_tasks_1',
      projectId: 'proj_f25',
      sourcePrdRevision: 'prd_r1',
      sourceAcRevision: 'ac_r1',
      sourceFeatureRevision: 'feat_r1',
      sourceStackRevision: 'stack_r1',
      generatedAt: ISO_NOW,
      tasks: taskSeeds,
    },
    ISO_NOW,
  )
}

beforeEach(() => {
  window.localStorage.clear()
  window.sessionStorage.clear()
  clearBillingStoreForTests()
  clearMockProjectLibrary()
  useSessionStore.getState().resetForTests()
  signIn(USER)
})

describe('F25 group A — entry and identity', () => {
  it('carries a landing idea through authentication/onboarding and clears it only on explicit planning', () => {
    expect(savePendingIdeaDraft('   ') ?? null).toBeNull()
    const saved = savePendingIdeaDraft('  Budget app for freelancers  ')
    expect(saved?.idea).toBe('Budget app for freelancers')
    expect(readPendingIdeaDraft()?.idea).toBe('Budget app for freelancers')

    expect(resolvePostAuthDestination('not-started', '/app')).toBe('/onboarding?redirect=%2Fapp')
    expect(resolvePostAuthDestination('completed', '/app')).toBe('/app')
    expect(resolvePostAuthDestination('completed', 'https://evil.example/steal')).toBe('/app')

    expect(readPendingIdeaDraft()?.idea).toBe('Budget app for freelancers')
    clearPendingIdeaDraft()
    expect(readPendingIdeaDraft()).toBeNull()
  })

  it('persists a platform-only composer selection without treating it as a submitted idea', () => {
    expect(savePendingIdeaPlatform('mobile', '')).toMatchObject({ idea: '', platform: 'mobile' })
    expect(readPendingIdeaDraft()).toMatchObject({ idea: '', platform: 'mobile' })
    expect(resolvePendingIdeaDestination(null)).toBeNull()
    clearPendingIdeaDraft()
    expect(readPendingIdeaDraft()).toBeNull()
  })

  it('creates one project draft for repeated Start planning submissions', async () => {
    seedMockProjectLibrary({ ownerId: USER.id, projects: [] })
    const projects = createMockProjectService()

    const first = await projects.createDraftProject({
      ownerId: USER.id,
      name: 'Budgetly',
      description: 'A budgeting app for freelancers',
      discoveryDraft,
    })
    const second = await projects.createDraftProject({
      ownerId: USER.id,
      projectId: first.id,
      name: 'Budgetly',
      description: 'A budgeting app for freelancers',
      discoveryDraft,
    })

    expect(second.id).toBe(first.id)
    expect(await projects.listProjects({ ownerId: USER.id })).toHaveLength(1)
  })

  it('keeps pricing intent provisional and does not activate entitlement', async () => {
    saveSelectedPlanDraft('pro', 'monthly', 'pricing-cards')
    expect(readSelectedPlanDraft()).toMatchObject({ planId: 'pro', billingPeriod: 'monthly' })

    const billing = await billingService().getBilling({ accountId: USER.id })
    expect(billing.subscription.planId).toBe('free')
    expect(billing.subscription.status).toBe('free')
  })

  it('accepts identity only from a server-resolved snapshot and drops it on sign-out', () => {
    useSessionStore.getState().resetForTests()
    // Nothing in browser storage can authenticate the store; it waits for the
    // server snapshot and stays anonymous until then.
    expect(useSessionStore.getState().status).toBe('initializing')
    expect(useSessionStore.getState().user).toBeNull()

    useSessionStore.getState().applySnapshot({
      user: {
        ...USER,
        profileUpdatedAt: '2024-01-01T00:00:00.000Z',
        profileRevision: 0,
        isAdmin: false,
      },
      onboardingStatus: 'completed',
      committedPreferences: null,
    })
    expect(useSessionStore.getState().status).toBe('authenticated')
    expect(useSessionStore.getState().user?.id).toBe(USER.id)

    useSessionStore.getState().clearSession()
    expect(useSessionStore.getState().status).toBe('unauthenticated')
    expect(useSessionStore.getState().user).toBeNull()
  })

  it('keeps administrative privilege out of client session state', () => {
    // The access decision belongs to the server (exercised through the real
    // boundary in admin-ui tests). The client store can only mirror the
    // server-resolved flag, and an admin-sounding display name grants nothing.
    signIn(USER)
    expect(useSessionStore.getState().user?.isAdmin).toBe(false)

    useSessionStore.getState().signInForTests({ ...OTHER, displayName: 'Platform Admin' })
    expect(useSessionStore.getState().user?.isAdmin).toBe(false)

    useSessionStore.getState().applySnapshot({
      user: {
        ...USER,
        profileUpdatedAt: '2024-01-01T00:00:00.000Z',
        profileRevision: 0,
        isAdmin: true,
      },
      onboardingStatus: 'completed',
      committedPreferences: null,
    })
    expect(useSessionStore.getState().user?.isAdmin).toBe(true)

    useSessionStore.getState().clearSession()
    expect(useSessionStore.getState().user).toBeNull()
  })

  it('resolves active and expired synthetic restrictions for the user application gate', () => {
    const storage = createInMemoryAdminStorage()
    const state = createEmptyAdminState()
    state.restrictions[OTHER.id] = {
      accountId: OTHER.id,
      kind: 'suspended',
      reason: 'Prototype suspension',
      endsAt: '2026-12-05T00:00:00.000Z',
      createdAt: ISO_NOW,
      createdBy: ADMIN,
    }
    writeAdminState(state, storage)

    expect(readStoredAccountRestriction(OTHER.id, storage, '2026-11-30T00:00:00.000Z')?.kind).toBe(
      'suspended',
    )
    expect(readStoredAccountRestriction(OTHER.id, storage, '2026-12-06T00:00:00.000Z')).toBeNull()
    expect(readStoredAccountRestriction(USER.id, storage, ISO_NOW)).toBeNull()
  })
})

describe('F25 group B — planning pipeline', () => {
  it('seeds the PRD once and never regenerates it when the project resumes', () => {
    const project = baseProject()
    const seeded = initializePrdWorkspaceFromProject(project)
    expect(seeded.ok).toBe(true)
    if (!seeded.ok) return
    expect(seeded.seededNow).toBe(true)

    const resumed = initializePrdWorkspaceFromProject({
      ...project,
      prdWorkspaceState: seeded.state,
    })
    expect(resumed.ok).toBe(true)
    if (!resumed.ok) return
    expect(resumed.seededNow).toBe(false)
    expect(resumed.state.document.documentRevision).toBe(seeded.state.document.documentRevision)
  })

  it('derives the discovery revision from committed answers, not from timestamps', () => {
    const revision = computeDiscoveryRevision(confirmedDiscovery)
    expect(
      computeDiscoveryRevision({ ...confirmedDiscovery, confirmedAt: '2030-01-01T00:00:00.000Z' }),
    ).toBe(revision)

    const revised = {
      ...confirmedDiscovery,
      items: confirmedDiscovery.items.map((item) => ({
        ...item,
        displayValue: `${item.displayValue} and reports`,
      })),
    }
    expect(computeDiscoveryRevision(revised)).not.toBe(revision)
  })

  it('keeps one project identity when later stages commit artifacts', async () => {
    seedMockProjectLibrary({ ownerId: USER.id, projects: [] })
    const projects = createMockProjectService()
    const created = await projects.createDraftProject({
      ownerId: USER.id,
      name: 'Budgetly',
      description: 'A budgeting app for freelancers',
      discoveryDraft,
    })

    const saved = await projects.saveDiscoveryDraft({
      ownerId: USER.id,
      projectId: created.id,
      discoveryDraft,
    })
    expect(saved.id).toBe(created.id)
    // An equivalent autosave does not advance the meaningful source revision.
    expect(saved.discoveryWriteRevision).toBe(0)

    const completed = await projects.completeDiscovery({
      ownerId: USER.id,
      projectId: created.id,
      draft: discoveryDraft,
    })
    expect(completed.id).toBe(created.id)
    expect(completed.planningStage).toBe('tech-stack')
    expect(completed.confirmedDiscovery?.projectId).toBe(created.id)
    expect(completed.confirmedDiscovery?.items.some((item) => item.questionId === 'dq1')).toBe(true)

    const all = await projects.listProjects({ ownerId: USER.id })
    expect(all.map((project) => project.id)).toEqual([created.id])
  })
})

describe('F25 group C — artifact lifecycle', () => {
  it('changes the hierarchy revision for semantic edits but not for layout-only state', () => {
    const nodes: FeatureHierarchyNode[] = [
      {
        id: 'root',
        kind: 'project',
        parentId: null,
        title: 'Budgetly',
        description: '',
        priority: null,
        order: 0,
      },
      {
        id: 'mod',
        kind: 'module',
        parentId: 'root',
        title: 'Expenses',
        description: '',
        priority: 'must-have',
        order: 1,
      },
    ]
    const revision = computeHierarchyRevision(nodes)

    const layoutAnnotated = nodes.map((node) => ({
      ...node,
      position: { x: 120, y: 40 },
    })) as FeatureHierarchyNode[]
    expect(computeHierarchyRevision(layoutAnnotated)).toBe(revision)

    const renamed = nodes.map((node) =>
      node.id === 'mod' ? { ...node, title: 'Expense tracking' } : node,
    )
    expect(computeHierarchyRevision(renamed)).not.toBe(revision)
  })

  it('marks review without erasing completed execution status', () => {
    let state = taskWorkspace()
    const done = setTaskStatus(state, 'task_01', 'Done', {}, ISO_NOW)
    expect(done.changed).toBe(true)
    state = done.state
    expect(state.tasks.find((task) => task.id === 'task_01')?.status).toBe('Done')

    const reviewed = markRequirementsChanged(state, ['req_scope'], ISO_NOW)
    expect(reviewed.changed).toBe(true)
    const reviewedTask = reviewed.state.tasks.find((task) => task.id === 'task_01')
    expect(reviewedTask?.status).toBe('Done')
    expect(reviewedTask?.reviewState.required).toBe(true)

    const acknowledged = acknowledgeTaskReview(reviewed.state, 'task_01', ISO_NOW)
    const acknowledgedTask = acknowledged.state.tasks.find((task) => task.id === 'task_01')
    expect(acknowledgedTask?.status).toBe('Done')
    expect(acknowledgedTask?.reviewState.required).toBe(false)
  })
})

describe('F25 group D — task workspace and handoff', () => {
  it('shares one task collection across Canvas, List, and Kanban projections', () => {
    const state = taskWorkspace()
    const updated = setTaskStatus(state, 'task_01', 'In progress', {}, ISO_NOW).state
    const counts = getStatusCounts(updated.tasks)

    expect(updated.tasks).toHaveLength(2)
    expect(counts['In progress']).toBe(1)
    expect(counts['To do']).toBe(1)
    expect(updated.tasks.filter((task) => task.status === 'In progress')).toHaveLength(1)
  })

  it('adds tasks once and rejects cyclic dependencies', () => {
    const state = taskWorkspace()
    const added = addTask(
      state,
      {
        title: 'Add CSV export',
        description: 'Export expenses as CSV.',
        groupId: 'core',
        featureIds: ['feat_expenses'],
        sourceRequirementIds: ['req_scope'],
        sourceCriterionIds: [],
        prerequisiteTaskIds: [],
        implementationScope: [],
        verificationRequirements: [],
      },
      ISO_NOW,
    )
    expect(added.changed).toBe(true)
    const newTask = added.state.tasks.find((task) => task.title === 'Add CSV export')
    expect(newTask).toBeDefined()
    if (!newTask) return

    const chained = addDependency(added.state, newTask.id, 'task_01', ISO_NOW)
    expect(chained.changed).toBe(true)
    const cyclic = addDependency(chained.state, 'task_01', newTask.id, ISO_NOW)
    expect(cyclic.changed).toBe(false)
    expect(cyclic.error).toBeTruthy()
    expect(
      cyclic.state.tasks.find((task) => task.id === 'task_01')?.prerequisiteTaskIds,
    ).not.toContain(newTask.id)
  })

  it('applies only current CLI progress events once', () => {
    const state = taskWorkspace()
    const event: TaskProgressEvent = {
      eventId: 'evt-1',
      projectId: 'proj_f25',
      taskId: 'task_01',
      status: 'In progress',
      source: 'cli',
      occurredAt: ISO_NOW,
      sequence: 1,
    }
    const applied = applyCliProgressEvent(state, event, ISO_NOW)
    expect(applied.changed).toBe(true)
    expect(applied.state.tasks.find((task) => task.id === 'task_01')?.status).toBe('In progress')

    expect(applyCliProgressEvent(applied.state, event, ISO_NOW).changed).toBe(false)
    expect(
      applyCliProgressEvent(applied.state, { ...event, eventId: 'evt-2' }, ISO_NOW).changed,
    ).toBe(false)
    expect(
      applyCliProgressEvent(
        applied.state,
        { ...event, eventId: 'evt-3', projectId: 'proj_other', sequence: 2 },
        ISO_NOW,
      ).changed,
    ).toBe(false)
  })

  it('surfaces the dependency warning through the task store instead of a silent error', () => {
    useTaskWorkspaceStore.getState().resetTaskStore()
    useTaskWorkspaceStore.getState().initializeProjectTasks('proj_f25', taskWorkspace())

    const changed = useTaskWorkspaceStore
      .getState()
      .runCommand('Change status', (current) =>
        setTaskStatus(current, 'task_02', 'Done', {}, ISO_NOW),
      )
    expect(changed).toBe(false)
    expect(useTaskWorkspaceStore.getState().pendingWarning?.taskId).toBe('task_02')
    expect(useTaskWorkspaceStore.getState().errorMessage).toBeNull()

    useTaskWorkspaceStore.getState().acknowledgeWarning()
    const task = useTaskWorkspaceStore
      .getState()
      .workspace?.tasks.find((item) => item.id === 'task_02')
    expect(task?.status).toBe('Done')
    expect(task?.reviewState.required).toBe(true)
    expect(useTaskWorkspaceStore.getState().pendingWarning).toBeNull()
    useTaskWorkspaceStore.getState().resetTaskStore()
  })

  it('derives implementation handoff from the current task plan', () => {
    const project = baseProject({ name: 'Budgetly' })
    const state = taskWorkspace()
    const model = buildF17HandoffModel(project, state)

    expect(model.project.id).toBe(project.id)
    expect(model.tasks.map((task) => task.id)).toContain('task_01')
    expect(model.sourceRevisions.plan).toBe(state.planRevision)
    expect(model.readiness).toBeDefined()

    const prompt = buildImplementationPrompt({ projectName: project.name, projectId: project.id })
    expect(prompt).toContain('Budgetly')
    expect(prompt).not.toContain('Fintrack')
  })

  it('does not export ungenerated artifacts or fabricate placeholder content', () => {
    const inventory = getExportArtifactInventory(baseProject())
    expect(inventory.map((artifact) => artifact.kind)).toEqual(['prd', 'ac', 'design', 'tasks'])
    expect(inventory.every((artifact) => artifact.available === false)).toBe(true)
    expect(inventory.every((artifact) => Boolean(artifact.reason))).toBe(true)

    const manifest = buildExportManifest(baseProject(), ['prd', 'ac', 'tasks'], 'markdown')
    expect(manifest.selectedArtifacts).toEqual([])
    expect(manifest.files).toEqual([])
    expect(manifest.fileCount).toBe(0)
  })
})

describe('F25 group E — billing', () => {
  it('consumes the monthly allowance before eligible extra usage', () => {
    expect(
      allocateUsage({
        requested: 30,
        monthlyRemaining: 20,
        extraRemaining: 50,
        extraEligible: true,
      }),
    ).toEqual({
      allowed: true,
      monthlyAllocation: 20,
      extraAllocation: 10,
      monthlyRemainingAfter: 0,
      extraRemainingAfter: 40,
    })
    expect(
      allocateUsage({
        requested: 30,
        monthlyRemaining: 20,
        extraRemaining: 50,
        extraEligible: false,
      }),
    ).toEqual({ allowed: false, reason: 'insufficient-usage' })
  })

  it('shares one account allowance across features and ignores duplicate operation ids', async () => {
    const record = createBillingFixture(USER.id, 'pro-active')
    expect(writeBillingRecord(record)).toBe(true)
    const billing = billingService()

    const first = await billing.commitUsage({
      accountId: USER.id,
      operationId: 'op_feature_canvas',
      amount: 5,
      expectedUsageRevision: record.usage.revision,
    })
    const second = await billing.commitUsage({
      accountId: USER.id,
      operationId: 'op_prd_assistant',
      amount: 3,
      expectedUsageRevision: first.billing.usage.revision,
    })

    expect(second.billing.usage.monthlyUsed).toBe(record.usage.monthlyUsed + 8)
    expect(readBillingRecord(USER.id)?.usage.monthlyUsed).toBe(second.billing.usage.monthlyUsed)

    const duplicate = await billing.commitUsage({
      accountId: USER.id,
      operationId: 'op_prd_assistant',
      amount: 3,
      expectedUsageRevision: second.billing.usage.revision,
    })
    expect(duplicate.duplicate).toBe(true)
    expect(readBillingRecord(USER.id)?.usage.monthlyUsed).toBe(second.billing.usage.monthlyUsed)
  })

  it('rejects an unsupported request without partially consuming usage', async () => {
    const record = createBillingFixture(USER.id, 'pro-active')
    expect(writeBillingRecord(record)).toBe(true)
    const billing = billingService()

    await expect(
      billing.commitUsage({
        accountId: USER.id,
        operationId: 'op_too_large',
        amount: 1_000_000,
        expectedUsageRevision: record.usage.revision,
      }),
    ).rejects.toBeInstanceOf(BillingUsageError)

    const stored = readBillingRecord(USER.id)
    expect(stored?.usage.monthlyUsed).toBe(record.usage.monthlyUsed)
    expect(stored?.usage.revision).toBe(record.usage.revision)
    expect(stored?.usage.consumedOperationIds).toEqual([])
  })

  it('keeps payment confirmation and entitlement activation separate', async () => {
    const record = createFreeBillingRecord(USER.id)
    expect(writeBillingRecord(record)).toBe(true)
    const billing = billingService()
    const intent = createCheckoutIntent({
      billing: record,
      request: {
        accountId: USER.id,
        purpose: 'subscribe',
        targetPlanId: 'pro',
        billingInterval: 'monthly',
        expectedSubscriptionRevision: record.subscription.revision,
      },
    })

    const created = await billing.createCheckoutPayment({ accountId: USER.id, intent })
    expect(created.payment.status).toBe('pending')
    expect(created.billing.subscription.planId).toBe('free')

    const confirmed = await billing.checkPaymentStatus({
      accountId: USER.id,
      paymentId: created.payment.id,
    })
    expect(findPayment(confirmed, created.payment.id)?.status).toBe('confirmed')
    expect(findPayment(confirmed, created.payment.id)?.fulfillmentStatus).toBe('pending')
    expect(confirmed.subscription.planId).toBe('free')

    const fulfilled = await billing.fulfillPayment({
      accountId: USER.id,
      paymentId: created.payment.id,
    })
    expect(fulfilled.subscription.planId).toBe('pro')
    expect(findPayment(fulfilled, created.payment.id)?.fulfillmentStatus).toBe('applied')

    const repeated = await billing.fulfillPayment({
      accountId: USER.id,
      paymentId: created.payment.id,
    })
    expect(repeated.subscription.revision).toBe(fulfilled.subscription.revision)
    expect(repeated.transactions.filter((item) => item.status === 'paid')).toHaveLength(1)
  })

  it('grants extra usage once without changing the subscription plan', async () => {
    const record = createBillingFixture(USER.id, 'pro-active')
    expect(writeBillingRecord(record)).toBe(true)
    const billing = billingService()
    const intent = createCheckoutIntent({
      billing: record,
      request: {
        accountId: USER.id,
        purpose: 'extra-usage',
        packageId: 'extra-usage-100',
        expectedSubscriptionRevision: record.subscription.revision,
      },
    })

    const created = await billing.createCheckoutPayment({ accountId: USER.id, intent })
    await billing.checkPaymentStatus({ accountId: USER.id, paymentId: created.payment.id })
    const fulfilled = await billing.fulfillPayment({
      accountId: USER.id,
      paymentId: created.payment.id,
    })
    expect(fulfilled.subscription.planId).toBe('pro')
    expect(fulfilled.usage.extraGranted).toBe(record.usage.extraGranted + 100)

    const repeated = await billing.fulfillPayment({
      accountId: USER.id,
      paymentId: created.payment.id,
    })
    expect(repeated.usage.extraGranted).toBe(record.usage.extraGranted + 100)
  })

  it('does not present an unavailable balance as zero', () => {
    const record = createBillingFixture(USER.id, 'pro-usage-unavailable')
    expect(record.usage.status).toBe('unavailable')
    expect(computeUsageNumbers(record.usage)).toBeNull()
  })
})

describe('F25 group F — administrative integration', () => {
  it('validates every Overview drill-down filter intent', () => {
    expect(parseAdminSearch(AdminTransactionsSearchSchema, { status: 'pending' }).status).toBe(
      'pending',
    )
    expect(parseAdminSearch(AdminAiOperationsSearchSchema, { status: 'failed' }).status).toBe(
      'failed',
    )
    expect(parseAdminSearch(AdminSystemHealthSearchSchema, { issue: 'cli-sync' }).issue).toBe(
      'cli-sync',
    )
    expect(parseAdminSearch(AdminSubscriptionsSearchSchema, { filter: 'ending' }).filter).toBe(
      'ending',
    )
  })

  it('counts only unresolved failed generations in the attention summary', () => {
    const attention = selectAttentionSummary(dataset, dataset.fixtureNow)
    const failed = dataset.aiOperations.filter(
      (operation) => operation.status === 'failed' && !operation.failureResolved,
    ).length

    expect(attention.failedGenerations).toBe(failed)
    expect(attention.pendingPayments).toBe(
      dataset.transactions.filter((transaction) => transaction.status === 'pending').length,
    )
    expect(attention.cliSyncFailures).toBe(
      dataset.cliSyncIssues.filter((issue) => issue.state === 'unresolved').length,
    )
  })

  it('projects administrative actions to Audit Logs with the Account History event id', async () => {
    const admin = createMockAdminService({
      dataset,
      delayMs: 0,
      storage: createInMemoryAdminStorage(),
    })
    const suspended = await admin.suspendAccount({
      adminAccountId: ADMIN,
      input: { accountId: OTHER.id, durationDays: 7, reason: 'Prototype policy check' },
    })
    const event = suspended.events[0]
    expect(event?.type).toBe('suspended')

    const audit = await admin.listAuditEntries({
      adminAccountId: ADMIN,
      filter: createDefaultAdminAuditFilter(),
      cursor: null,
      pageSize: 100,
    })
    const shared = audit.rows.find((row) => row.id === event?.id)
    expect(shared).toBeDefined()
    expect(shared?.action).toBe('Account suspended')

    const repeated = await admin.listAuditEntries({
      adminAccountId: ADMIN,
      filter: createDefaultAdminAuditFilter(),
      cursor: null,
      pageSize: 100,
    })
    expect(repeated.rows.map((row) => row.id)).toEqual(audit.rows.map((row) => row.id))
  })

  it('retries activation from the original purchase without creating another payment', async () => {
    const admin = createMockAdminService({
      dataset,
      delayMs: 0,
      storage: createInMemoryAdminStorage(),
    })
    const unapplied = dataset.transactions.find(
      (transaction) => transaction.status === 'paid' && transaction.fulfillmentStatus !== 'applied',
    )
    expect(unapplied).toBeDefined()
    if (!unapplied) return

    const before = await admin.listTransactions({
      adminAccountId: ADMIN,
      filter: {
        search: '',
        status: null,
        kind: null,
        dateRange: 'any',
        sort: 'newest',
      },
      page: 1,
      pageSize: 100,
    })
    const retried = await admin.retryActivation({
      adminAccountId: ADMIN,
      transactionId: unapplied.id,
    })
    expect(retried.transaction.fulfillmentStatus).toBe('applied')
    expect(retried.transaction.amount).toEqual(unapplied.amount)

    const after = await admin.listTransactions({
      adminAccountId: ADMIN,
      filter: {
        search: '',
        status: null,
        kind: null,
        dateRange: 'any',
        sort: 'newest',
      },
      page: 1,
      pageSize: 100,
    })
    expect(after.rows).toHaveLength(before.rows.length)
  })

  it('keeps administrative mutations isolated from ordinary project records', async () => {
    seedMockProjectLibrary({ ownerId: USER.id, projects: [] })
    const projects = createMockProjectService()
    const created = await projects.createDraftProject({
      ownerId: USER.id,
      name: 'Budgetly',
      description: 'A budgeting app for freelancers',
      discoveryDraft,
    })
    const before = window.localStorage.getItem(MOCK_PROJECTS_STORAGE_KEY)

    const admin = createMockAdminService({ dataset, delayMs: 0 })
    await admin.suspendAccount({
      adminAccountId: ADMIN,
      input: { accountId: OTHER.id, durationDays: 3, reason: 'Isolation check' },
    })

    expect(window.localStorage.getItem(MOCK_PROJECTS_STORAGE_KEY)).toBe(before)
    expect((await projects.listProjects({ ownerId: USER.id })).map((item) => item.id)).toEqual([
      created.id,
    ])
  })
})

describe('F25 group G — persistence and recovery', () => {
  it('seeds deterministic fixtures without duplicating them on repeated reads', async () => {
    const projects = createMockProjectService()
    const first = await projects.listProjects({ ownerId: USER.id })
    const second = await projects.listProjects({ ownerId: USER.id })
    expect(first.length).toBeGreaterThan(0)
    expect(second.map((item) => item.id)).toEqual(first.map((item) => item.id))
  })

  it('scopes project libraries to their owning account', async () => {
    seedMockProjectLibrary({ ownerId: USER.id, projects: [] })
    seedMockProjectLibrary({ ownerId: OTHER.id, projects: [] })
    const projects = createMockProjectService()

    const mine = await projects.createDraftProject({
      ownerId: USER.id,
      name: 'Budgetly',
      description: 'A budgeting app for freelancers',
      discoveryDraft,
    })
    const theirs = await projects.createDraftProject({
      ownerId: OTHER.id,
      name: 'Learntrack',
      description: 'A learning tracker',
      discoveryDraft,
    })

    expect((await projects.listProjects({ ownerId: USER.id })).map((item) => item.id)).toEqual([
      mine.id,
    ])
    expect((await projects.listProjects({ ownerId: OTHER.id })).map((item) => item.id)).toEqual([
      theirs.id,
    ])
  })

  it('never treats an obsolete mock session blob as identity', () => {
    window.localStorage.setItem(LEGACY_MOCK_SESSION_STORAGE_KEY, '{not-json')
    useSessionStore.getState().resetForTests()
    useSessionStore.getState().applySnapshot(null)

    expect(useSessionStore.getState().status).toBe('unauthenticated')
    expect(useSessionStore.getState().user).toBeNull()

    clearLegacyMockSessionStorage()
    expect(window.localStorage.getItem(LEGACY_MOCK_SESSION_STORAGE_KEY)).toBeNull()
  })

  it('changes appearance without touching session or project state', async () => {
    seedMockProjectLibrary({ ownerId: USER.id, projects: [] })
    const projects = createMockProjectService()
    const created = await projects.createDraftProject({
      ownerId: USER.id,
      name: 'Budgetly',
      description: 'A budgeting app for freelancers',
      discoveryDraft,
    })
    const sessionBefore = JSON.stringify(useSessionStore.getState().user)
    const projectsBefore = window.localStorage.getItem(MOCK_PROJECTS_STORAGE_KEY)

    writeStoredThemePreference('dark')
    expect(readStoredThemePreference()).toBe('dark')
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')
    expect(JSON.stringify(useSessionStore.getState().user)).toBe(sessionBefore)
    expect(window.localStorage.getItem(MOCK_PROJECTS_STORAGE_KEY)).toBe(projectsBefore)
    expect((await projects.listProjects({ ownerId: USER.id })).map((item) => item.id)).toEqual([
      created.id,
    ])
  })
})
