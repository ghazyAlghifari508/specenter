import {
  type PrdConversation,
  type PrdDocument,
  type PrdJsonNode,
  type PrdSectionMapping,
  type PrdVersion,
  type ProjectPrdWorkspaceState,
  ProjectPrdWorkspaceStateSchema,
} from '@/schemas/prd'
import type { ProjectRecord } from '@/schemas/project'
import { computeUpstreamContextRevision } from './context-sync'
import {
  computeContentRevision,
  computeMeaningfulRequirementRevision,
  normalizeBlockIdentities,
  reconcileSectionMappings,
} from './document-identity'

function textNode(text: string, bold = false): PrdJsonNode {
  return bold ? { type: 'text', text, marks: [{ type: 'bold' }] } : { type: 'text', text }
}

/** Splits plain text into text nodes while converting **bold** spans. */
function inlineNodes(text: string): PrdJsonNode[] {
  const nodes: PrdJsonNode[] = []
  const pattern = /\*\*([^*]+)\*\*/g
  let lastIndex = 0
  let match: RegExpExecArray | null
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(textNode(text.slice(lastIndex, match.index)))
    }
    nodes.push(textNode(match[1] ?? '', true))
    lastIndex = match.index + match[0].length
  }
  if (lastIndex < text.length) {
    nodes.push(textNode(text.slice(lastIndex)))
  }
  return nodes
}

function paragraph(text: string): PrdJsonNode {
  return {
    type: 'paragraph',
    content: text ? inlineNodes(text) : [],
  }
}

function heading(level: 1 | 2 | 3, text: string, blockId: string): PrdJsonNode {
  return {
    type: 'heading',
    attrs: { level, blockId },
    content: [textNode(text)],
  }
}

function bulletList(items: readonly string[]): PrdJsonNode {
  return {
    type: 'bulletList',
    content: items.map((item) => ({
      type: 'listItem',
      content: [paragraph(item)],
    })),
  }
}

function tableBlock(headers: readonly string[], rows: readonly (readonly string[])[]): PrdJsonNode {
  return {
    type: 'table',
    content: [
      {
        type: 'tableRow',
        content: headers.map((header) => ({
          type: 'tableHeader',
          content: [paragraph(header)],
        })),
      },
      ...rows.map((row) => ({
        type: 'tableRow',
        content: row.map((cell) => ({
          type: 'tableCell',
          content: [paragraph(cell)],
        })),
      })),
    ],
  }
}

function parsePlainBlocksFromMarkdownText(text: string): PrdJsonNode[] {
  const lines = text.split(/\r?\n/)
  const blocks: PrdJsonNode[] = []
  let bulletBuffer: string[] = []

  function flushBullets() {
    if (bulletBuffer.length > 0) {
      blocks.push(bulletList(bulletBuffer))
      bulletBuffer = []
    }
  }

  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (!line) {
      flushBullets()
      continue
    }
    if (line.startsWith('### ')) {
      flushBullets()
      blocks.push({
        type: 'heading',
        attrs: { level: 3 },
        content: [textNode(line.slice(4).trim())],
      })
      continue
    }
    if (line.startsWith('- ') || line.startsWith('* ')) {
      bulletBuffer.push(line.slice(2).trim())
      continue
    }
    flushBullets()
    blocks.push(paragraph(line))
  }
  flushBullets()

  return blocks.length > 0 ? blocks : [paragraph('')]
}

export function buildFintrackSourcePrdContent(): {
  content: PrdJsonNode
  sectionMappings: PrdSectionMapping[]
} {
  const nodes: PrdJsonNode[] = [
    heading(2, '1. Product overview', 'sec_product_overview'),
    paragraph(
      'Fintrack is a personal finance web application that helps individuals and freelancers record income and expenses, manage monthly budgets, and understand their spending patterns. The application provides a private workspace without requiring users to connect bank accounts.',
    ),
    heading(2, '2. Target users', 'sec_target_users'),
    bulletList([
      'Individuals who want to track daily expenses.',
      'Freelancers who need to organize personal income and spending.',
    ]),
    heading(2, '3. Product goals', 'sec_product_goals'),
    bulletList([
      'Simplify transaction recording.',
      'Help users understand monthly spending.',
      'Support practical budget management and clear financial summaries.',
    ]),
    heading(2, '4. Functional requirements', 'sec_functional_requirements'),
    heading(3, '4.1. Account management', 'sec_account_management'),
    paragraph('Users can sign in, manage their profile, and maintain private financial records.'),
    heading(3, '4.2. Transaction management', 'sec_transaction_management'),
    paragraph(
      'Users can record income and expenses, assign transaction categories, and review their transaction history.',
    ),
    heading(3, '4.3. Budget management', 'sec_budget_management'),
    paragraph(
      'Users can configure monthly spending limits across categories and review progress against target budgets.',
    ),
    heading(3, '4.4. Financial reports', 'sec_financial_reports'),
    paragraph(
      'Users can inspect income versus expense summaries, category breakdowns, and export structured CSV reports.',
    ),
    tableBlock(
      ['Module', 'Core Requirement'],
      [
        ['Accounts', 'Sign in, profile management, account settings'],
        ['Transactions', 'Add/edit transaction, categories, history'],
        ['Budgets', 'Monthly budget, spending limits, summary'],
        ['Reports', 'Financial overview, expense reports, CSV export'],
      ],
    ),
    heading(2, '5. Business rules', 'sec_business_rules'),
    bulletList([
      'Transactions must include an amount greater than zero, category, and date.',
      'Monthly budgets evaluate totals within the active calendar month.',
    ]),
    heading(2, '6. Non-functional requirements', 'sec_nfr'),
    bulletList([
      'Responsive editing and dashboard views across desktop, tablet, and mobile viewports.',
      'Reliable local persistence for drafts, revisions, and exports.',
    ]),
    heading(2, '7. Technical stack', 'sec_technical_stack'),
    paragraph(
      'Built with React, TypeScript, Next.js, Node.js, PostgreSQL, Drizzle ORM, and Tailwind CSS.',
    ),
    heading(2, '8. Scope boundaries', 'sec_scope_boundaries'),
    bulletList([
      'Open-banking aggregator integrations are excluded from initial scope.',
      'Multi-currency ledger accounting is deferred to post-MVP milestones.',
    ]),
  ]

  const content = normalizeBlockIdentities({ type: 'doc', content: nodes })
  const sectionMappings: PrdSectionMapping[] = [
    {
      sectionId: 'sec_account_management',
      headingText: '4.1. Account management',
      level: 3,
      sourceFeatureIds: ['feat_sign_in', 'feat_profile', 'feat_account_settings'],
    },
    {
      sectionId: 'sec_transaction_management',
      headingText: '4.2. Transaction management',
      level: 3,
      sourceFeatureIds: ['feat_add_tx', 'feat_categories', 'feat_tx_history'],
    },
    {
      sectionId: 'sec_budget_management',
      headingText: '4.3. Budget management',
      level: 3,
      sourceFeatureIds: ['feat_monthly_budget', 'feat_budget_limits', 'feat_spending_summary'],
    },
    {
      sectionId: 'sec_financial_reports',
      headingText: '4.4. Financial reports',
      level: 3,
      sourceFeatureIds: ['feat_financial_overview', 'feat_expense_reports', 'feat_export_data'],
    },
  ]

  return { content, sectionMappings }
}

function buildContentFromInitialHandoff(project: ProjectRecord): {
  content: PrdJsonNode
  sectionMappings: PrdSectionMapping[]
} {
  if (
    project.id === 'proj_fintrack' &&
    (!project.initialPrdHandoff || project.initialPrdHandoff.sections.length === 0)
  ) {
    return buildFintrackSourcePrdContent()
  }

  const handoff = project.initialPrdHandoff
  if (!handoff) {
    // Fallback for other workspace fixtures (e.g. Campus Hub) without inventing financial copy
    const nodes: PrdJsonNode[] = [
      heading(2, '1. Product overview', 'sec_product_overview'),
      paragraph(
        project.description ||
          `${project.name} workspace specification generated from project planning context.`,
      ),
      heading(2, '2. Core capabilities', 'sec_core_capabilities'),
      ...(project.mainPreview.featureItems && project.mainPreview.featureItems.length > 0
        ? [bulletList(project.mainPreview.featureItems)]
        : [paragraph('Document core requirements and scope boundaries for this workspace.')]),
      heading(2, '3. Business rules & constraints', 'sec_business_rules'),
      paragraph(
        'Prototype-generated baseline: confirm access roles, validation rules, and delivery priorities with stakeholders.',
      ),
      heading(2, '4. Scope boundaries', 'sec_scope_boundaries'),
      paragraph(
        'Features outside the confirmed modules remain excluded until scheduled for subsequent iterations.',
      ),
    ]
    const normalized = normalizeBlockIdentities({ type: 'doc', content: nodes })
    return {
      content: normalized,
      sectionMappings: reconcileSectionMappings(normalized, []),
    }
  }

  // Build authentic structured document from F13 InitialPrdHandoff sections
  const docChildren: PrdJsonNode[] = []
  const rawMappings: PrdSectionMapping[] = []

  handoff.sections.forEach((sec, idx) => {
    const sectionBlockId = sec.id || `sec_init_${idx + 1}`
    const numberedHeading = /^\d+\./.test(sec.heading) ? sec.heading : `${idx + 1}. ${sec.heading}`
    docChildren.push(heading(2, numberedHeading, sectionBlockId))
    rawMappings.push({
      sectionId: sectionBlockId,
      headingText: numberedHeading,
      level: 2,
      sourceFeatureIds: [...sec.featureIds],
    })
    docChildren.push(...parsePlainBlocksFromMarkdownText(sec.content))
  })

  const normalized = normalizeBlockIdentities({ type: 'doc', content: docChildren })
  return {
    content: normalized,
    sectionMappings: reconcileSectionMappings(normalized, rawMappings, handoff.featureTraceability),
  }
}

export type PrdInitResult =
  | { ok: true; state: ProjectPrdWorkspaceState; seededNow: boolean }
  | { ok: false; error: string }

export function initializePrdWorkspaceFromProject(project: ProjectRecord): PrdInitResult {
  if (project.prdWorkspaceState !== undefined && project.prdWorkspaceState !== null) {
    const validated = ProjectPrdWorkspaceStateSchema.safeParse(project.prdWorkspaceState)
    if (!validated.success) {
      return {
        ok: false,
        error: "Couldn't parse saved PRD workspace state. Your project backup remains intact.",
      }
    }
    return { ok: true, state: validated.data, seededNow: false }
  }

  const canSeedFromHandoff = Boolean(project.initialPrdHandoff)
  const isWorkspaceFixture = project.planningStage === 'workspace'

  if (!canSeedFromHandoff && !isWorkspaceFixture) {
    return {
      ok: false,
      error: 'Generate your initial PRD from Feature Canvas before opening the PRD Workspace.',
    }
  }

  const { content, sectionMappings } = buildContentFromInitialHandoff(project)
  const docRevision = computeContentRevision(content)
  const meaningfulRevision = computeMeaningfulRequirementRevision(content)
  const nowIso = project.initialPrdHandoff?.generatedAt ?? new Date().toISOString()
  const documentId = `prd_${project.id}`
  const upstreamContextRev = computeUpstreamContextRevision(project)

  const document: PrdDocument = {
    id: documentId,
    projectId: project.id,
    documentRevision: docRevision,
    meaningfulRevision,
    content,
    sectionMappings,
    sourceDiscoveryRevision: project.initialPrdHandoff?.discoveryRevision ?? 'disc_seed',
    sourceStackRevision: project.initialPrdHandoff?.stackRevision ?? 'stack_seed',
    sourceFeatureRevision: project.initialPrdHandoff?.hierarchyRevision ?? 'feat_seed',
    acknowledgedContextRevision: upstreamContextRev,
    updatedAt: nowIso,
  }

  const initialVersion: PrdVersion = {
    id: `ver_${project.id}_initial`,
    documentId,
    projectId: project.id,
    revision: docRevision,
    meaningfulRevision,
    content,
    sectionMappings,
    source: 'generated',
    title: 'Initial PRD',
    createdAt: nowIso,
  }

  const initialConversation: PrdConversation = {
    id: `conv_${project.id}_default`,
    projectId: project.id,
    title: 'PRD Assistant',
    messages: [],
    proposals: [],
    createdAt: nowIso,
    updatedAt: nowIso,
  }

  return {
    ok: true,
    seededNow: true,
    state: {
      document,
      versions: [initialVersion],
      conversations: [initialConversation],
      activeConversationId: initialConversation.id,
      lastManualCheckpointAt: null,
    },
  }
}
