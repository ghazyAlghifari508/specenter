import claudeCodeLogo from '@/assets/logos/claude-code.svg'
import codexLogo from '@/assets/logos/codex.svg'
import cursorLogo from '@/assets/logos/cursor.svg'
import githubCopilotLogo from '@/assets/logos/github-copilot.svg'
import googleAntigravityLogo from '@/assets/logos/google-antigravity.svg'
import opencodeLogo from '@/assets/logos/opencode.svg'

export const HERO_SUGGESTIONS = [
  'Booking app for tattoo studios',
  'Habit tracker with streaks',
  'Marketplace for camera gear',
  'Internal tool for support tickets',
] as const

export interface DemoChapter {
  id: string
  label: string
  startSecond: number
  statusLabel: string
  inspectorTitle: string
  inspectorGoal: string
  criteria: readonly [string, string]
  activeSidebarItems: readonly string[]
  canvasNodes: readonly {
    id: string
    label: string
    highlighted?: boolean
  }[]
}

export const DEMO_TOTAL_SECONDS = 32
export const DEMO_INITIAL_SECOND = 14

export const DEMO_CHAPTERS: readonly DemoChapter[] = [
  {
    id: 'idea-discovery',
    label: 'Idea discovery',
    startSecond: 0,
    statusLabel: 'Drafting',
    inspectorTitle: 'Habit tracker',
    inspectorGoal: 'Daily check-in loop',
    criteria: [
      'Given a first-time user opens today',
      'Then onboarding asks 3 short discovery questions',
    ],
    activeSidebarItems: ['Habit log', 'Daily check-in'],
    canvasNodes: [
      { id: 'habit-log', label: 'Habit log', highlighted: true },
      { id: 'streak-counter', label: 'Streak counter' },
      { id: 'reminders', label: 'Reminders' },
    ],
  },
  {
    id: 'feature-plan',
    label: 'Feature plan',
    startSecond: 8,
    statusLabel: 'Saved',
    inspectorTitle: 'Habit log',
    inspectorGoal: 'Once per day',
    criteria: ['Given a new habit is created', 'Then it appears on today’s list'],
    activeSidebarItems: [
      'Habit log',
      'Daily check-in',
      'Streak counter',
      'Weekly insights',
      'Reminders',
    ],
    canvasNodes: [
      { id: 'habit-log', label: 'Habit log', highlighted: true },
      { id: 'streak-counter', label: 'Streak counter', highlighted: true },
      { id: 'reminders', label: 'Reminders', highlighted: true },
    ],
  },
  {
    id: 'requirements-ac',
    label: 'Requirements & AC',
    startSecond: 18,
    statusLabel: 'Saved',
    inspectorTitle: 'Streak counter',
    inspectorGoal: 'Reset on missed day',
    criteria: ['Given a habit was checked yesterday', 'When completed today then streak +1'],
    activeSidebarItems: ['Habit log', 'Daily check-in', 'Streak counter', 'Weekly insights'],
    canvasNodes: [
      { id: 'habit-log', label: 'Habit log' },
      { id: 'streak-counter', label: 'Streak counter', highlighted: true },
      { id: 'reminders', label: 'Reminders' },
    ],
  },
  {
    id: 'implementation-tasks',
    label: 'Task order',
    startSecond: 25,
    statusLabel: 'Ready',
    inspectorTitle: 'T-03 — Streak logic',
    inspectorGoal: 'Depends on T-01, T-02',
    criteria: ['Given tasks/03-streak.md is exported', 'Then coding agent receives ordered steps'],
    activeSidebarItems: [
      'Habit log',
      'Daily check-in',
      'Streak counter',
      'Weekly insights',
      'Reminders',
    ],
    canvasNodes: [
      { id: 'habit-log', label: 'T-01 Schema', highlighted: true },
      { id: 'streak-counter', label: 'T-02 Check-in', highlighted: true },
      { id: 'reminders', label: 'T-03 Streaks', highlighted: true },
    ],
  },
] as const

export interface WorkflowStep {
  number: string
  title: string
  description: string
}

export const WORKFLOW_STEPS: readonly WorkflowStep[] = [
  {
    number: '01',
    title: 'Describe the idea',
    description: 'Start from a plain-language sentence about the product you want to build.',
  },
  {
    number: '02',
    title: 'Answer a few questions',
    description: 'Clarify audience, scope boundaries, and edge cases in one short Q&A pass.',
  },
  {
    number: '03',
    title: 'Confirm the stack',
    description:
      'Pick or adjust the frameworks, database, and runtime targets before writing specs.',
  },
  {
    number: '04',
    title: 'Review the features',
    description: 'Inspect and refine modules on the canvas before generating downstream artifacts.',
  },
  {
    number: '05',
    title: 'Generate documents',
    description: 'Produce versioned PRD, acceptance criteria, and ordered implementation tasks.',
  },
] as const

export interface AgentHandoffItem {
  id: string
  name: string
  logoSrc: string
  invertInDark?: boolean
  subtleTileInDark?: boolean
}

export const CODING_AGENTS: readonly AgentHandoffItem[] = [
  { id: 'claude-code', name: 'Claude Code', logoSrc: claudeCodeLogo },
  { id: 'codex', name: 'OpenAI Codex', logoSrc: codexLogo, subtleTileInDark: true },
  { id: 'cursor', name: 'Cursor', logoSrc: cursorLogo, invertInDark: true },
  { id: 'google-antigravity', name: 'Google Antigravity', logoSrc: googleAntigravityLogo },
  { id: 'opencode', name: 'OpenCode', logoSrc: opencodeLogo, subtleTileInDark: true },
  { id: 'github-copilot', name: 'GitHub Copilot', logoSrc: githubCopilotLogo, invertInDark: true },
] as const

export type TechCategoryId = 'web' | 'mobile' | 'backend'

export interface TechStackItem {
  name: string
  role: string
  monogram: string
}

export interface TechCategory {
  id: TechCategoryId
  label: string
  shortLabel: string
  items: readonly TechStackItem[]
}

export const TECH_STACK_CATEGORIES: readonly TechCategory[] = [
  {
    id: 'web',
    label: 'Web application',
    shortLabel: 'Web',
    items: [
      { name: 'React', role: 'Interface layer', monogram: 'R' },
      { name: 'Next.js', role: 'Framework', monogram: 'N' },
      { name: 'Vue', role: 'Framework', monogram: 'V' },
      { name: 'Svelte', role: 'Framework', monogram: 'S' },
      { name: 'Node.js', role: 'Runtime', monogram: 'N' },
      { name: 'Bun', role: 'Runtime', monogram: 'B' },
      { name: 'PostgreSQL', role: 'Database', monogram: 'P' },
      { name: 'Supabase', role: 'Backend', monogram: 'S' },
      { name: 'TypeScript', role: 'Language', monogram: 'T' },
      { name: 'Python', role: 'Language', monogram: 'P' },
      { name: 'Go', role: 'Language', monogram: 'G' },
      { name: 'Docker', role: 'Packaging', monogram: 'D' },
    ],
  },
  {
    id: 'mobile',
    label: 'Mobile application',
    shortLabel: 'Mobile',
    items: [
      { name: 'React Native', role: 'Framework', monogram: 'R' },
      { name: 'Expo', role: 'Workflow', monogram: 'E' },
      { name: 'Flutter', role: 'Framework', monogram: 'F' },
      { name: 'SwiftUI', role: 'iOS UI', monogram: 'S' },
      { name: 'Kotlin', role: 'Android', monogram: 'K' },
      { name: 'Dart', role: 'Language', monogram: 'D' },
      { name: 'SQLite', role: 'Local store', monogram: 'S' },
      { name: 'Firebase', role: 'Services', monogram: 'F' },
      { name: 'Supabase', role: 'Backend', monogram: 'S' },
      { name: 'TypeScript', role: 'Language', monogram: 'T' },
      { name: 'Push API', role: 'Notifications', monogram: 'P' },
      { name: 'Offline Sync', role: 'Queue', monogram: 'O' },
    ],
  },
  {
    id: 'backend',
    label: 'Backend / API',
    shortLabel: 'Backend',
    items: [
      { name: 'Node.js', role: 'Runtime', monogram: 'N' },
      { name: 'Bun', role: 'Runtime', monogram: 'B' },
      { name: 'FastAPI', role: 'Framework', monogram: 'F' },
      { name: 'NestJS', role: 'Framework', monogram: 'N' },
      { name: 'Go', role: 'Language', monogram: 'G' },
      { name: 'Python', role: 'Language', monogram: 'P' },
      { name: 'PostgreSQL', role: 'Database', monogram: 'P' },
      { name: 'Redis', role: 'Cache & queue', monogram: 'R' },
      { name: 'Drizzle', role: 'Schema ORM', monogram: 'D' },
      { name: 'Prisma', role: 'Schema ORM', monogram: 'P' },
      { name: 'OpenAPI', role: 'Contracts', monogram: 'O' },
      { name: 'Docker', role: 'Packaging', monogram: 'D' },
    ],
  },
] as const

export interface FaqEntry {
  id: string
  question: string
  answer: string
}

export const LANDING_FAQ_ITEMS: readonly FaqEntry[] = [
  {
    id: 'what-is-specenter',
    question: 'What is Specenter?',
    answer:
      'A planning workspace. You describe an app idea, answer a short set of discovery questions, and Specenter produces a feature breakdown, a PRD, acceptance criteria, and ordered implementation tasks.',
  },
  {
    id: 'source-code',
    question: 'Does Specenter generate source code?',
    answer:
      'No. Specenter focuses purely on planning artifacts—Feature Canvas, PRD, acceptance criteria, and ordered implementation tasks—so your coding agent receives clear specifications rather than premature boilerplate.',
  },
  {
    id: 'coding-tools',
    question: 'Which AI coding tools can I use the output with?',
    answer:
      'Any tool that reads plain Markdown files in a repository, including Claude Code, OpenAI Codex, Cursor, Google Antigravity, OpenCode, and GitHub Copilot. No plugin or account linking is required.',
  },
  {
    id: 'tech-stack',
    question: 'Can I choose my own tech stack?',
    answer:
      'Yes. During discovery you can specify your own frameworks, databases, and runtime choices—or let Specenter suggest a stack and refine it before documents are generated.',
  },
  {
    id: 'edit-requirements',
    question: 'Can I edit the generated requirements?',
    answer:
      'Yes. You can edit any field, document, or canvas node manually at any time, or ask the assistant for an AI revision and inspect a line-by-line diff before accepting changes.',
  },
  {
    id: 'export-formats',
    question: 'What can I export?',
    answer:
      'You can export your full planning set as plain Markdown artifacts: prd.md, acceptance-criteria.md, and an ordered tasks/ directory ready to commit into a repository.',
  },
  {
    id: 'existing-codebase',
    question: 'Does Specenter work with an existing codebase?',
    answer:
      'Specenter is designed for greenfield projects. Rather than scanning an existing repository, it turns a fresh product idea into structured specs you can hand off at project kickoff.',
  },
  {
    id: 'ai-usage',
    question: 'How does AI usage work?',
    answer:
      'Plans use a monthly AI usage allowance for generation and AI-assisted revisions. Manual editing, version browsing, and Markdown exports never consume AI usage, and optional extra usage can sit alongside paid tiers.',
  },
] as const
