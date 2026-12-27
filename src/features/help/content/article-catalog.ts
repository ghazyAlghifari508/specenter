export type HelpTopicId =
  | 'getting-started'
  | 'project-planning'
  | 'specifications-tasks'
  | 'editing-revisions'
  | 'billing-usage'
  | 'account-workspace'

export type HelpTopicIconKey =
  | 'book-open'
  | 'workflow'
  | 'file-text'
  | 'pencil'
  | 'credit-card'
  | 'user-round'

export type ArticleContentStatus = 'source-backed' | 'provisional' | 'unavailable'

export interface HelpTopic {
  id: HelpTopicId
  title: string
  description: string
  icon: HelpTopicIconKey
}

export interface HelpArticleSummary {
  id: string
  slug: string
  aliases?: readonly string[]
  topicId: HelpTopicId
  title: string
  featuredTitle?: string
  description: string
  keywords: readonly string[]
  contentStatus: ArticleContentStatus
}

export const HELP_TOPICS: readonly HelpTopic[] = [
  {
    id: 'getting-started',
    title: 'Getting started',
    description: 'Create your first project and learn the planning workflow.',
    icon: 'book-open',
  },
  {
    id: 'project-planning',
    title: 'Project planning',
    description: 'Discovery questions, technology choices, and feature planning.',
    icon: 'workflow',
  },
  {
    id: 'specifications-tasks',
    title: 'Specifications & tasks',
    description: 'Work with your Spec, acceptance criteria, and implementation tasks.',
    icon: 'file-text',
  },
  {
    id: 'editing-revisions',
    title: 'Editing & revisions',
    description: 'Request AI revisions, review proposals, and manage versions.',
    icon: 'pencil',
  },
  {
    id: 'billing-usage',
    title: 'Billing & usage',
    description: 'Find information about plans, AI usage, and payments.',
    icon: 'credit-card',
  },
  {
    id: 'account-workspace',
    title: 'Account & workspace',
    description: 'Manage your account, saved projects, and workspace preferences.',
    icon: 'user-round',
  },
] as const

export const HELP_ARTICLES: readonly HelpArticleSummary[] = [
  // Getting started (2)
  {
    id: 'create-your-first-project',
    slug: 'create-your-first-project',
    aliases: ['getting-started'],
    topicId: 'getting-started',
    title: 'Create your first project',
    description: 'Learn how to turn an app idea into a structured software plan using Specenter.',
    keywords: [
      'first project',
      'fintrack',
      'new project',
      'composer',
      'getting started',
      'onboarding',
    ],
    contentStatus: 'source-backed',
  },
  {
    id: 'how-the-planning-workflow-works',
    slug: 'how-the-planning-workflow-works',
    topicId: 'getting-started',
    title: 'How the planning workflow works',
    description:
      'Understand how Specenter turns an idea into planning documents and where each artifact fits.',
    keywords: ['workflow', 'planning', 'process', 'overview', 'greenfield'],
    contentStatus: 'provisional',
  },

  // Project planning (3)
  {
    id: 'answer-discovery-questions',
    slug: 'answer-discovery-questions',
    topicId: 'project-planning',
    title: 'Answer discovery questions',
    description: 'Clarify audience, scope boundaries, and product goals before generating specs.',
    keywords: ['discovery', 'questions', 'clarify', 'scope'],
    contentStatus: 'provisional',
  },
  {
    id: 'choose-your-project-tech-stack',
    slug: 'choose-your-project-tech-stack',
    topicId: 'project-planning',
    title: 'Choose your project tech stack',
    description: 'Select frameworks, runtimes, and storage targets for web, mobile, or API builds.',
    keywords: ['tech stack', 'technologies', 'framework', 'web', 'mobile', 'backend'],
    contentStatus: 'provisional',
  },
  {
    id: 'organize-features',
    slug: 'organize-features',
    topicId: 'project-planning',
    title: 'Organize features',
    featuredTitle: 'Organize features in the Feature Canvas',
    description: 'Inspect and refine modules, features, and subfeatures on the Feature Canvas.',
    keywords: ['feature canvas', 'modules', 'hierarchy', 'tree', 'features'],
    contentStatus: 'provisional',
  },

  // Specifications & tasks (4)
  {
    id: 'understand-your-prd',
    slug: 'understand-your-prd',
    topicId: 'specifications-tasks',
    title: 'Understand your Spec',
    description: 'Learn how your Spec is organized and review requirements before implementation.',
    keywords: [
      'spec',
      'prd',
      'product specification',
      'product requirements document',
      'requirements',
      'scope',
      'structure',
    ],
    contentStatus: 'provisional',
  },
  {
    id: 'write-acceptance-criteria',
    slug: 'write-acceptance-criteria',
    topicId: 'specifications-tasks',
    title: 'Write acceptance criteria',
    description: 'Define positive and negative Given / When / Then criteria linked to features.',
    keywords: ['acceptance criteria', 'given when then', 'positive', 'negative'],
    contentStatus: 'provisional',
  },
  {
    id: 'work-with-task-dependencies',
    slug: 'work-with-task-dependencies',
    topicId: 'specifications-tasks',
    title: 'Work with task dependencies',
    description: 'Order implementation tasks and verify dependency links on the Task Canvas.',
    keywords: ['task canvas', 'dependencies', 'implementation tasks', 'task order'],
    contentStatus: 'provisional',
  },
  {
    id: 'export-your-plan',
    slug: 'export-your-plan',
    topicId: 'specifications-tasks',
    title: 'Export your plan',
    featuredTitle: 'Export your plan to AI coding tools',
    description:
      'Export plain Markdown files on all plans; implement with AI Agent on Pro and Max.',
    keywords: [
      'export',
      'markdown',
      'coding agents',
      'claude code',
      'codex',
      'cursor',
      'antigravity',
      'opencode',
      'copilot',
    ],
    contentStatus: 'provisional',
  },
  {
    id: 'connect-your-coding-agent',
    slug: 'connect-your-coding-agent',
    topicId: 'specifications-tasks',
    title: 'Connect your coding agent',
    description: 'Authorize the Specenter CLI, bind a repository, and keep task progress in sync.',
    keywords: ['cli', 'coding agent', 'implement with ai', 'handoff', 'login', 'agent api'],
    contentStatus: 'provisional',
  },

  // Editing & revisions (3)
  {
    id: 'edit-specifications',
    slug: 'edit-specifications',
    topicId: 'editing-revisions',
    title: 'Revise planning artifacts with AI',
    description: 'Request an AI update, review the proposal, then apply or discard it.',
    keywords: ['read-only artifacts', 'AI revision', 'proposal', 'apply', 'discard'],
    contentStatus: 'provisional',
  },
  {
    id: 'revise-requirements-with-ai',
    slug: 'revise-requirements-with-ai',
    topicId: 'editing-revisions',
    title: 'Revise requirements with AI',
    description:
      'Request targeted plan updates in plain language and review line diffs before applying.',
    keywords: ['ai revision', 'diff', 'apply changes', 'discard', 'revise'],
    contentStatus: 'provisional',
  },
  {
    id: 'review-document-versions',
    slug: 'review-document-versions',
    topicId: 'editing-revisions',
    title: 'Review document versions',
    description:
      'Compare historical revisions created after accepted updates and restore prior states.',
    keywords: ['version history', 'versions', 'rollback', 'restore', 'compare'],
    contentStatus: 'provisional',
  },

  // Billing & usage (3)
  {
    id: 'how-ai-usage-works',
    slug: 'how-ai-usage-works',
    topicId: 'billing-usage',
    title: 'How AI credits work',
    description:
      'Understand monthly credit allowances, what consumes credits, and what happens when you run out.',
    keywords: [
      'ai credits',
      'credits',
      'allowance',
      'monthly',
      'rollover',
      'no ai credits',
      'starter',
      'free',
      'pro',
      'max',
    ],
    contentStatus: 'provisional',
  },
  {
    id: 'manage-your-subscription',
    slug: 'manage-your-subscription',
    topicId: 'billing-usage',
    title: 'Manage your subscription',
    description:
      'Compare the four plans, their prices, billing cycles, and upgrade considerations.',
    keywords: ['subscription', 'plan', 'starter', 'free', 'pro', 'max', 'billing', 'upgrade'],
    contentStatus: 'provisional',
  },
  {
    id: 'get-help-with-billing',
    slug: 'get-help-with-billing',
    topicId: 'billing-usage',
    title: 'Get help with billing',
    description: 'How to contact support about billing and what information to include.',
    keywords: ['billing help', 'payment', 'support', 'contact', 'invoice'],
    contentStatus: 'provisional',
  },

  // Account & workspace (3)
  {
    id: 'manage-your-saved-projects',
    slug: 'manage-your-saved-projects',
    topicId: 'account-workspace',
    title: 'Manage your saved projects',
    description: 'Use the Project Library to find, organize, and manage your projects.',
    keywords: ['saved projects', 'project library', 'workspace', 'archive', 'organize'],
    contentStatus: 'provisional',
  },
  {
    id: 'get-help-with-account-access',
    slug: 'get-help-with-account-access',
    topicId: 'account-workspace',
    title: 'Get help with account access',
    description: 'Supported sign-in methods and troubleshooting tips for account access.',
    keywords: ['account access', 'login', 'google', 'github', 'sign in'],
    contentStatus: 'provisional',
  },
  {
    id: 'archive-a-project',
    slug: 'archive-a-project',
    topicId: 'account-workspace',
    title: 'Archive a project',
    description: 'Archive projects to declutter your library and restore them later.',
    keywords: ['archive', 'restore', 'project', 'workspace', 'cleanup'],
    contentStatus: 'provisional',
  },
] as const

export const FEATURED_GUIDE_SLUGS = [
  'create-your-first-project',
  'revise-requirements-with-ai',
  'organize-features',
  'how-ai-usage-works',
  'export-your-plan',
  'work-with-task-dependencies',
] as const

const TOPIC_MAP: Record<HelpTopicId, HelpTopic> = HELP_TOPICS.reduce(
  (acc, topic) => {
    acc[topic.id] = topic
    return acc
  },
  {} as Record<HelpTopicId, HelpTopic>,
)

export function getHelpTopicById(topicId: HelpTopicId): HelpTopic {
  return TOPIC_MAP[topicId]
}

export function getArticlesByTopic(topicId: HelpTopicId): readonly HelpArticleSummary[] {
  return HELP_ARTICLES.filter((article) => article.topicId === topicId)
}

export function getTopicArticleCount(topicId: HelpTopicId): number {
  return getArticlesByTopic(topicId).length
}

export function findHelpArticleBySlug(slug: string): HelpArticleSummary | null {
  const normalized = slug.trim().toLowerCase()
  if (!normalized) {
    return null
  }
  return (
    HELP_ARTICLES.find(
      (article) =>
        article.slug === normalized ||
        (article.aliases !== undefined && article.aliases.includes(normalized)),
    ) ?? null
  )
}

export function getFeaturedArticles(): readonly HelpArticleSummary[] {
  return FEATURED_GUIDE_SLUGS.map((slug) => findHelpArticleBySlug(slug)).filter(
    (item): item is HelpArticleSummary => item !== null,
  )
}

export function getNextArticle(articleId: string): HelpArticleSummary | null {
  const index = HELP_ARTICLES.findIndex((article) => article.id === articleId)
  if (index === -1 || index >= HELP_ARTICLES.length - 1) {
    return null
  }
  return HELP_ARTICLES[index + 1] ?? null
}

export function getPreviousArticle(articleId: string): HelpArticleSummary | null {
  const index = HELP_ARTICLES.findIndex((article) => article.id === articleId)
  if (index <= 0) {
    return null
  }
  return HELP_ARTICLES[index - 1] ?? null
}

export function normalizeSearchQuery(rawQuery: string): string {
  return rawQuery.trim().toLowerCase().replace(/\s+/g, ' ')
}

/**
 * Deterministic case-insensitive substring search across the local article catalog.
 * Always deduplicates entries by canonical article ID.
 */
export function searchHelpArticles(rawQuery: string): readonly HelpArticleSummary[] {
  const query = normalizeSearchQuery(rawQuery)
  if (!query) {
    return []
  }

  const seenIds = new Set<string>()
  const results: HelpArticleSummary[] = []

  for (const article of HELP_ARTICLES) {
    if (seenIds.has(article.id)) {
      continue
    }

    const topic = getHelpTopicById(article.topicId)
    const haystack = [
      article.title,
      article.featuredTitle ?? '',
      topic.title,
      article.description,
      ...article.keywords,
    ]
      .join(' ')
      .toLowerCase()

    if (haystack.includes(query)) {
      seenIds.add(article.id)
      results.push(article)
    }
  }

  return results
}
