import type { HelpArticleSummary } from '@/features/help/content/article-catalog'

export type HelpTopicArtworkKind =
  | 'structure'
  | 'precision'
  | 'iteration'
  | 'handoff'
  | 'capacity'
  | 'organization'

export interface HelpCenterTopic {
  id: string
  title: string
  description: string
  artwork: HelpTopicArtworkKind
  /** The three entries shown in the directory; empty when nothing genuine fits. */
  articleSlugs: readonly string[]
  /** The entries shown by this category's "View all articles" anchor. */
  allArticleSlugs: readonly string[]
}

export const HELP_CENTER_TOPICS: readonly HelpCenterTopic[] = [
  {
    id: 'project-planning',
    title: 'Project planning',
    description: 'Define what you want to build.',
    artwork: 'structure',
    articleSlugs: [
      'create-your-first-project',
      'answer-discovery-questions',
      'choose-your-project-tech-stack',
    ],
    allArticleSlugs: [
      'create-your-first-project',
      'how-the-planning-workflow-works',
      'answer-discovery-questions',
      'choose-your-project-tech-stack',
      'organize-features',
    ],
  },
  {
    id: 'specifications-tasks',
    title: 'Specifications & tasks',
    description: 'Work with your planning documents.',
    artwork: 'precision',
    articleSlugs: [
      'understand-your-prd',
      'write-acceptance-criteria',
      'work-with-task-dependencies',
    ],
    allArticleSlugs: [
      'understand-your-prd',
      'write-acceptance-criteria',
      'work-with-task-dependencies',
      'export-your-plan',
    ],
  },
  {
    id: 'editing-revisions',
    title: 'Editing & revisions',
    description: 'Update and refine your project plan.',
    artwork: 'iteration',
    articleSlugs: [
      'edit-specifications',
      'revise-requirements-with-ai',
      'review-document-versions',
    ],
    allArticleSlugs: [
      'edit-specifications',
      'revise-requirements-with-ai',
      'review-document-versions',
    ],
  },
  {
    id: 'implementation-export',
    title: 'Implementation & export',
    description: 'Take your plan into development.',
    artwork: 'handoff',
    articleSlugs: ['export-your-plan'],
    allArticleSlugs: [
      'export-your-plan',
      'how-the-planning-workflow-works',
      'work-with-task-dependencies',
    ],
  },
  {
    id: 'plans-billing',
    title: 'Plans & billing',
    description: 'Manage your subscription and credits.',
    artwork: 'capacity',
    articleSlugs: ['how-ai-usage-works', 'manage-your-subscription', 'get-help-with-billing'],
    allArticleSlugs: ['how-ai-usage-works', 'manage-your-subscription', 'get-help-with-billing'],
  },
  {
    id: 'account-workspace',
    title: 'Account & workspace',
    description: 'Manage your account and projects.',
    artwork: 'organization',
    articleSlugs: [
      'manage-your-saved-projects',
      'get-help-with-account-access',
      'archive-a-project',
    ],
    allArticleSlugs: [
      'manage-your-saved-projects',
      'get-help-with-account-access',
      'archive-a-project',
    ],
  },
] as const

export interface HelpShortcut {
  label: string
  destination: { kind: 'article'; slug: string } | { kind: 'contact'; topic: 'general' | 'billing' }
}

export const HELP_CENTER_SHORTCUTS: readonly HelpShortcut[] = [
  { label: 'First project', destination: { kind: 'article', slug: 'create-your-first-project' } },
  { label: 'AI credits', destination: { kind: 'article', slug: 'how-ai-usage-works' } },
  { label: 'Export plans', destination: { kind: 'article', slug: 'export-your-plan' } },
  { label: 'Billing', destination: { kind: 'contact', topic: 'billing' } },
]

export interface HelpGuide {
  number: string
  title: string
  description: string
  articleSlug: string
  preview: 'composer' | 'prd' | 'export'
}

export const HELP_CENTER_GUIDES: readonly HelpGuide[] = [
  {
    number: '01',
    title: 'Create your first project',
    description: 'Start with an idea and define what you want to build.',
    articleSlug: 'create-your-first-project',
    preview: 'composer',
  },
  {
    number: '02',
    title: 'Generate your project plan',
    description: 'Create requirements, acceptance criteria, and tasks.',
    articleSlug: 'understand-your-prd',
    preview: 'prd',
  },
  {
    number: '03',
    title: 'Put your plan to work',
    description: 'Export your documents or use the AI Agent handoff.',
    articleSlug: 'export-your-plan',
    preview: 'export',
  },
]

export type HelpAnswerDestination = { kind: 'article'; slug: string } | { kind: 'pricing-faq' }

export interface HelpQuickAnswer {
  question: string
  destination: HelpAnswerDestination
}

export const HELP_QUICK_ANSWERS: readonly HelpQuickAnswer[] = [
  {
    question: 'How many projects can I create?',
    destination: { kind: 'pricing-faq' },
  },
  {
    question: 'What happens when I run out of AI credits?',
    destination: { kind: 'article', slug: 'how-ai-usage-works' },
  },
  {
    question: 'Which plans include AI Agent implementation?',
    destination: { kind: 'pricing-faq' },
  },
  {
    question: 'Can I edit my generated documents?',
    destination: { kind: 'article', slug: 'edit-specifications' },
  },
  {
    question: 'How do I export my project plan?',
    destination: { kind: 'article', slug: 'export-your-plan' },
  },
  {
    question: 'Does Specenter include Claude Code or Codex?',
    destination: { kind: 'pricing-faq' },
  },
]

/**
 * Resolves the curated slugs against the live catalog, dropping anything the
 * catalog no longer contains so the directory can never link to a dead route.
 */
export function resolveHelpArticles(
  slugs: readonly string[],
  findArticle: (slug: string) => HelpArticleSummary | null,
): HelpArticleSummary[] {
  const seen = new Set<string>()
  const resolved: HelpArticleSummary[] = []

  for (const slug of slugs) {
    const article = findArticle(slug)
    if (article && !seen.has(article.slug)) {
      seen.add(article.slug)
      resolved.push(article)
    }
  }

  return resolved
}
