import type { ArticleContentStatus } from '@/features/help/content/article-catalog'

export type ArticleIllustrationKey = 'ph-01' | 'ph-02' | 'ph-03'

export interface ArticleSectionBlock {
  id: string
  heading: string
  tocLabel: string
  paragraphs?: readonly string[]
  bullets?: readonly string[]
  orderedItems?: readonly string[]
  illustration?: ArticleIllustrationKey
  callout?: string
}

export interface HelpArticleDocument {
  id: string
  status: ArticleContentStatus
  sections: readonly ArticleSectionBlock[]
}

const CREATE_FIRST_PROJECT_DOC: HelpArticleDocument = {
  id: 'create-your-first-project',
  status: 'source-backed',
  sections: [
    {
      id: 'describe-your-app-idea',
      heading: '1. Describe your app idea',
      tocLabel: 'Describe your app idea',
      paragraphs: [
        'Start a new project by describing the application you want to build in plain language. For example, for a personal finance app called Fintrack, include:',
      ],
      bullets: [
        'Application purpose — what problem the software solves',
        'Intended users — who will use the application',
        'Main functionality — core workflows such as expense tracking or budgeting',
        'Relevant product context — constraints or scope boundaries',
      ],
      illustration: 'ph-01',
    },
    {
      id: 'answer-discovery-questions',
      heading: '2. Answer discovery questions',
      tocLabel: 'Answer discovery questions',
      paragraphs: [
        'Specenter asks a short set of non-technical discovery questions to clarify your product purpose, target audience, main functionality, product requirements, and project scope before any specifications are generated.',
      ],
    },
    {
      id: 'choose-your-tech-stack',
      heading: '3. Choose your tech stack',
      tocLabel: 'Choose your tech stack',
      paragraphs: [
        'Select the technologies you plan to build with, or review the stack recommendations suggested from your project requirements. You can adjust your choices before moving to feature planning.',
      ],
    },
    {
      id: 'review-the-feature-canvas',
      heading: '4. Review the Feature Canvas',
      tocLabel: 'Review the Feature Canvas',
      paragraphs: [
        'Specenter organizes your application into a hierarchical tree of modules, features, and subfeatures. In the Fintrack example, Accounts, Expenses, and Budgets each break down into concrete user actions.',
      ],
      illustration: 'ph-02',
      callout: 'Review your Feature Canvas before generating the PRD.',
    },
    {
      id: 'generate-your-planning-artifacts',
      heading: '5. Generate your planning artifacts',
      tocLabel: 'Generate planning artifacts',
      paragraphs: [
        'Once the Feature Canvas looks right, generate the remaining planning documents and export them as structured Markdown context for your AI coding tools:',
      ],
      orderedItems: [
        'Product Requirements Document — scope, user flows, and functional details.',
        'Acceptance Criteria — Given, When, Then scenarios linked to each feature.',
        'Implementation tasks — ordered tasks with dependencies in the Task Canvas.',
      ],
      illustration: 'ph-03',
    },
  ],
}

const PROVISIONAL_DOCUMENTS: Record<string, HelpArticleDocument> = {
  'how-the-planning-workflow-works': {
    id: 'how-the-planning-workflow-works',
    status: 'provisional',
    sections: [
      {
        id: 'overview-of-the-five-steps',
        heading: '1. Five structured planning steps',
        tocLabel: 'Five structured planning steps',
        paragraphs: [
          'Specenter is designed for greenfield software projects and transforms an initial idea into repository-ready planning documents in five steps:',
        ],
        orderedItems: [
          'Describe the idea in plain language.',
          'Answer a short set of discovery questions.',
          'Confirm or adjust the project technology stack.',
          'Review and organize modules on the Feature Canvas.',
          'Generate prd.md, acceptance-criteria.md, and ordered implementation tasks.',
        ],
      },
      {
        id: 'before-you-export',
        heading: '2. Iterative review and handoff',
        tocLabel: 'Iterative review and handoff',
        paragraphs: [
          'Each artifact remains editable after generation. You can update fields manually without consuming AI usage, request an AI-assisted revision with a diff preview, and export plain Markdown files for external coding tools.',
        ],
      },
    ],
  },
  'answer-discovery-questions': {
    id: 'answer-discovery-questions',
    status: 'provisional',
    sections: [
      {
        id: 'purpose-of-discovery',
        heading: '1. Clarify product boundaries early',
        tocLabel: 'Clarify product boundaries',
        paragraphs: [
          'Discovery turns an open-ended sentence into explicit boundaries before any documents are written. Specenter focuses on intended users, primary workflows, and initial release scope.',
        ],
      },
    ],
  },
  'choose-your-project-tech-stack': {
    id: 'choose-your-project-tech-stack',
    status: 'provisional',
    sections: [
      {
        id: 'picking-or-adjusting-stack',
        heading: '1. Specify or adjust technologies',
        tocLabel: 'Specify or adjust technologies',
        paragraphs: [
          'During discovery, you can enter the stack you intend to ship (for web applications, mobile apps, or backend APIs) or review Specenter’s suggested stack and modify choices before generating your Feature Canvas.',
        ],
      },
    ],
  },
  'organize-features': {
    id: 'organize-features',
    status: 'provisional',
    sections: [
      {
        id: 'module-and-feature-hierarchy',
        heading: '1. Modules, features, and subfeatures',
        tocLabel: 'Modules and features',
        paragraphs: [
          'The Feature Canvas structures your product as a tree from root application to modules, features, and concrete subfeatures so requirements and acceptance criteria trace back clearly.',
        ],
      },
    ],
  },
  'understand-your-prd': {
    id: 'understand-your-prd',
    status: 'provisional',
    sections: [
      {
        id: 'prd-structure',
        heading: '1. Sections inside prd.md',
        tocLabel: 'Sections inside prd.md',
        paragraphs: [
          'Your generated PRD captures Overview, Product scope, Open questions, and Success metrics so contributors and coding agents share the same product specification.',
        ],
      },
    ],
  },
  'write-acceptance-criteria': {
    id: 'write-acceptance-criteria',
    status: 'provisional',
    sections: [
      {
        id: 'given-when-then',
        heading: '1. Positive and negative Given / When / Then scenarios',
        tocLabel: 'Given / When / Then scenarios',
        paragraphs: [
          'Acceptance criteria describe verifiable system behaviors in Given / When / Then format across both positive paths and edge or failure cases, linked directly to features.',
        ],
      },
    ],
  },
  'work-with-task-dependencies': {
    id: 'work-with-task-dependencies',
    status: 'provisional',
    sections: [
      {
        id: 'dependency-order',
        heading: '1. Sequence implementation tasks clearly',
        tocLabel: 'Sequence implementation tasks',
        paragraphs: [
          'The Task Canvas arranges implementation tasks in dependency order so prerequisite schema and foundation work happens before dependent UI or business logic.',
        ],
      },
    ],
  },
  'export-your-plan': {
    id: 'export-your-plan',
    status: 'provisional',
    sections: [
      {
        id: 'markdown-deliverables',
        heading: '1. Plain Markdown files for any coding agent',
        tocLabel: 'Plain Markdown files',
        paragraphs: [
          'Specenter exports plain Markdown artifacts—prd.md, acceptance-criteria.md, and an ordered tasks/ directory—that can be placed into your repository for Claude Code, OpenAI Codex, Cursor, Google Antigravity, OpenCode, or GitHub Copilot.',
        ],
        callout: 'Document exports do not consume monthly AI usage.',
      },
    ],
  },
  'edit-specifications': {
    id: 'edit-specifications',
    status: 'provisional',
    sections: [
      {
        id: 'direct-editing-policy',
        heading: '1. Manual editing without AI usage',
        tocLabel: 'Manual editing without AI usage',
        paragraphs: [
          'You can modify any Feature Canvas node, PRD section, acceptance criterion, or task manually. Manual editing, browsing artifacts, and exporting Markdown never consume your AI usage allowance.',
        ],
      },
    ],
  },
  'revise-requirements-with-ai': {
    id: 'revise-requirements-with-ai',
    status: 'provisional',
    sections: [
      {
        id: 'diff-before-applying',
        heading: '1. Review changes as a diff first',
        tocLabel: 'Review changes as a diff',
        paragraphs: [
          'Describe the adjustment you want in plain language and inspect proposed additions and removals before accepting or discarding them. Accepted revisions create a new recorded version.',
        ],
      },
    ],
  },
  'review-document-versions': {
    id: 'review-document-versions',
    status: 'provisional',
    sections: [
      {
        id: 'version-snapshots',
        heading: '1. Track and restore revisions',
        tocLabel: 'Track and restore revisions',
        paragraphs: [
          'Accepted changes record version history snapshots so you can inspect earlier states of a plan or roll back when scope changes.',
        ],
      },
    ],
  },
  'how-ai-usage-works': {
    id: 'how-ai-usage-works',
    status: 'provisional',
    sections: [
      {
        id: 'monthly-ai-usage-allowances',
        heading: '1. Plans and monthly AI usage allowances',
        tocLabel: 'Monthly AI usage allowances',
        paragraphs: [
          'Specenter plans (Free, Pro, and Max) each include a monthly AI usage allowance that renews on a monthly schedule. Unused monthly allowances do not roll over to the next cycle—even when billed yearly.',
        ],
      },
      {
        id: 'what-consumes-ai-usage',
        heading: '2. Actions that use vs. do not use AI usage',
        tocLabel: 'What consumes AI usage',
        paragraphs: [
          'AI-powered operations count against your available balance, while ordinary workspace reading and editing remain free of usage deduction:',
        ],
        bullets: [
          'Uses AI usage: feature & specification generation, implementation task generation, and AI-assisted revisions.',
          'No AI usage: viewing artifacts, manual editing, manual task updates, and Markdown exports.',
        ],
      },
      {
        id: 'extra-ai-usage-rules',
        heading: '3. Extra AI usage purchases (Pro & Max)',
        tocLabel: 'Extra AI usage rules',
        paragraphs: [
          'Active Pro and Max subscribers can purchase optional one-time extra AI usage separately from their subscription. Available monthly allowance is always consumed first before any extra usage balance is used. Extra usage has no automatic top-up and no automatic renewal.',
        ],
      },
    ],
  },
}

const UNAVAILABLE_SECTION_BY_ID: Record<string, HelpArticleDocument> = {
  'manage-your-subscription': {
    id: 'manage-your-subscription',
    status: 'unavailable',
    sections: [
      {
        id: 'subscription-status',
        heading: 'Subscription documentation pending',
        tocLabel: 'Subscription status',
        paragraphs: [
          'Detailed step-by-step guides for Plan & Billing settings will be published when subscription checkout and billing management controls are finalized. You can inspect current plan tiers and placeholder terms on the Pricing page.',
        ],
      },
    ],
  },
  'get-help-with-billing': {
    id: 'get-help-with-billing',
    status: 'unavailable',
    sections: [
      {
        id: 'billing-support-status',
        heading: 'Billing help documentation pending',
        tocLabel: 'Billing help status',
        paragraphs: [
          'Final payment methods, cancellation settlement terms, and billing support guides are not finalized yet. Reach out via the Contact page for billing questions.',
        ],
      },
    ],
  },
  'manage-your-saved-projects': {
    id: 'manage-your-saved-projects',
    status: 'unavailable',
    sections: [
      {
        id: 'project-library-status',
        heading: 'Project library guide pending',
        tocLabel: 'Project library guide',
        paragraphs: [
          'Full workspace project management instructions are not published yet while the authenticated dashboard screens are in development.',
        ],
      },
    ],
  },
  'get-help-with-account-access': {
    id: 'get-help-with-account-access',
    status: 'unavailable',
    sections: [
      {
        id: 'account-access-status',
        heading: 'Account access guide pending',
        tocLabel: 'Account access guide',
        paragraphs: [
          'Detailed account recovery and access troubleshooting instructions will be added once the authentication workspace is finalized. Use the Contact page if you need direct assistance.',
        ],
      },
    ],
  },
  'archive-a-project': {
    id: 'archive-a-project',
    status: 'unavailable',
    sections: [
      {
        id: 'archive-project-status',
        heading: 'Archiving guide pending',
        tocLabel: 'Archiving guide pending',
        paragraphs: [
          'Documentation for archiving and restoring projects in your workspace will be published alongside the workspace library features.',
        ],
      },
    ],
  },
}

export function getHelpArticleDocument(articleId: string): HelpArticleDocument {
  if (articleId === CREATE_FIRST_PROJECT_DOC.id) {
    return CREATE_FIRST_PROJECT_DOC
  }
  if (articleId in PROVISIONAL_DOCUMENTS) {
    return PROVISIONAL_DOCUMENTS[articleId]!
  }
  if (articleId in UNAVAILABLE_SECTION_BY_ID) {
    return UNAVAILABLE_SECTION_BY_ID[articleId]!
  }
  return {
    id: articleId,
    status: 'unavailable',
    sections: [
      {
        id: 'content-unavailable',
        heading: 'Documentation unavailable',
        tocLabel: 'Documentation unavailable',
        paragraphs: ['This guide is not yet available in the current prototype.'],
      },
    ],
  }
}
