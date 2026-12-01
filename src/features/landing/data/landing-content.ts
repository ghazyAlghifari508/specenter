import { CalendarDays, Headset, ShoppingBag, Wallet, type LucideIcon } from 'lucide-react'
import claudeLogo from '@/assets/logos/claude.svg'
import cursorLogo from '@/assets/logos/cursor.svg'
import githubCopilotLogo from '@/assets/logos/github-copilot.svg'
import googleAntigravityLogo from '@/assets/logos/google-antigravity.svg'
import openaiLogo from '@/assets/logos/openai.svg'
import opencodeLogo from '@/assets/logos/opencode.svg'
import techDartLogo from '@/assets/logos/tech-dart.svg'
import techDockerLogo from '@/assets/logos/tech-docker.svg'
import techFastapiLogo from '@/assets/logos/tech-fastapi.svg'
import techFirebaseLogo from '@/assets/logos/tech-firebase.svg'
import techFlutterLogo from '@/assets/logos/tech-flutter.svg'
import techGoLogo from '@/assets/logos/tech-go.svg'
import techKotlinLogo from '@/assets/logos/tech-kotlin.svg'
import techNestjsLogo from '@/assets/logos/tech-nestjs.svg'
import techNextjsLogo from '@/assets/logos/tech-nextjs.svg'
import techNodejsLogo from '@/assets/logos/tech-nodejs.svg'
import techPostgresqlLogo from '@/assets/logos/tech-postgresql.svg'
import techPythonLogo from '@/assets/logos/tech-python.svg'
import techReactLogo from '@/assets/logos/tech-react.svg'
import techRedisLogo from '@/assets/logos/tech-redis.svg'
import techSqliteLogo from '@/assets/logos/tech-sqlite.svg'
import techSupabaseLogo from '@/assets/logos/tech-supabase.svg'
import techSwiftLogo from '@/assets/logos/tech-swift.svg'
import techTailwindLogo from '@/assets/logos/tech-tailwindcss.svg'
import techTypescriptLogo from '@/assets/logos/tech-typescript.svg'
import techVuejsLogo from '@/assets/logos/tech-vuejs.svg'
import techExpoLogo from '@/assets/logos/tech-expo.svg'

export interface PromptSuggestion {
  id: string
  title: string
  description: string
  icon: LucideIcon
  prompt: string
}

export const HERO_SUGGESTIONS = [
  {
    id: 'personal-finance',
    title: 'Personal finance app',
    description: 'Budgets, expenses and recurring payments',
    icon: Wallet,
    prompt:
      'Plan a mobile-first personal finance application for university students who receive irregular allowances and struggle to track daily spending. The goal is to help users understand where their money goes and avoid exceeding monthly budgets. Include income and expense recording, transaction categories, recurring payments, monthly budget limits, and spending reports. Users should be able to edit transactions, filter their history, and export records. Use individual accounts and simple onboarding. Prioritize fast transaction entry, understandable financial summaries, and accessibility on smaller screens. Exclude bank synchronization, investment tracking, and shared household accounts from the first release.',
  },
  {
    id: 'appointment-booking',
    title: 'Appointment booking',
    description: 'Services, staff and scheduling',
    icon: CalendarDays,
    prompt:
      'Plan a booking application for independent beauty salons that currently manage appointments through messaging apps. Customers should be able to browse services, view prices and durations, select available time slots, choose a staff member, and reschedule or cancel appointments. Salon owners need a calendar, staff availability settings, service management, customer records, booking reminders, and appointment history. Prevent overlapping appointments and account for service duration and staff working hours. Define customer, staff, and owner permissions. Prioritize a simple mobile booking experience and reliable scheduling. The first release should support single-location businesses without marketplace discovery or multi-branch management.',
  },
  {
    id: 'photography-marketplace',
    title: 'Photography marketplace',
    description: 'Listings, purchases and seller management',
    icon: ShoppingBag,
    prompt:
      'Plan a marketplace for second-hand photography equipment where independent sellers can publish cameras, lenses, and accessories. The goal is to help photographers compare used equipment and purchase it with confidence. Buyers need searchable listings, category filters, condition descriptions, seller profiles, shopping carts, checkout, and order tracking. Sellers need listing management, inventory controls, order processing, and sales summaries. Administrators should review reported listings and manage marketplace categories. Define the purchase lifecycle, stock availability, account permissions, and cancellation handling. Prioritize accurate product condition information and a straightforward purchase experience. Exclude auctions, international shipping, and live chat from the first release.',
  },
  {
    id: 'customer-support',
    title: 'Customer support system',
    description: 'Ticket queues, assignments and reporting',
    icon: Headset,
    prompt:
      'Plan an internal customer support application for a small software company that currently manages requests through a shared email inbox. The goal is to prevent missed requests and make responsibilities clear. Support agents need a unified ticket queue, assignments, priorities, categories, internal notes, customer conversation history, search, filtering, and ticket status tracking. Managers need workload visibility, unresolved-ticket monitoring, and resolution-time reports. Define agent and administrator permissions, notification behavior, escalation rules, and ticket lifecycle states. Prioritize fast navigation and clear ownership. The first release should exclude AI-generated replies, external CRM integrations, and complex automation builders.',
  },
] as const satisfies readonly PromptSuggestion[]

/** Placeholder ideas typed into the empty hero composer. */
export const HERO_TYPING_EXAMPLES = [
  'Plan an expense tracker for students…',
  'Build a project management app for freelancers…',
  'Create an inventory system for a small business…',
  'Plan a learning platform with quizzes…',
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
  /** Brand mark is monochrome and follows the surrounding text color. */
  monochrome?: boolean
}

/**
 * Genuine brand marks only:
 * - Claude ([CC]) and [OI] from the vendors' published marks.
 * - Cursor, OpenCode and GitHub Copilot from Simple Icons (CC0 artwork).
 * - Google Antigravity from the official site favicon.
 */
export const CODING_AGENTS: readonly AgentHandoffItem[] = [
  { id: 'claude-code', name: 'Claude Code', logoSrc: claudeLogo },
  { id: 'codex', name: 'OpenAI Codex', logoSrc: openaiLogo, monochrome: true },
  { id: 'cursor', name: 'Cursor', logoSrc: cursorLogo, monochrome: true },
  { id: 'google-antigravity', name: 'Google Antigravity', logoSrc: googleAntigravityLogo },
  { id: 'opencode', name: 'OpenCode', logoSrc: opencodeLogo, monochrome: true },
  { id: 'github-copilot', name: 'GitHub Copilot', logoSrc: githubCopilotLogo, monochrome: true },
] as const

export type TechCategoryId = 'web' | 'mobile' | 'backend'

export interface TechStackItem {
  name: string
  logoSrc: string
}

export interface TechCategory {
  id: TechCategoryId
  label: string
  shortLabel: string
  items: readonly TechStackItem[]
}

/**
 * Landing marketing showcase only. Logos are genuine brand marks stored locally;
 * the workspace technology catalog (`src/features/tech-stack`) keeps its own
 * categories and is not affected by this composition.
 */
export const TECH_STACK_CATEGORIES: readonly TechCategory[] = [
  {
    id: 'web',
    label: 'Web application',
    shortLabel: 'Web',
    items: [
      { name: 'TypeScript', logoSrc: techTypescriptLogo },
      { name: 'React', logoSrc: techReactLogo },
      { name: 'Next.js', logoSrc: techNextjsLogo },
      { name: 'Vue', logoSrc: techVuejsLogo },
      { name: 'Tailwind CSS', logoSrc: techTailwindLogo },
      { name: 'Node.js', logoSrc: techNodejsLogo },
      { name: 'PostgreSQL', logoSrc: techPostgresqlLogo },
      { name: 'Supabase', logoSrc: techSupabaseLogo },
    ],
  },
  {
    id: 'mobile',
    label: 'Mobile application',
    shortLabel: 'Mobile',
    items: [
      { name: 'Dart', logoSrc: techDartLogo },
      { name: 'Flutter', logoSrc: techFlutterLogo },
      { name: 'Swift', logoSrc: techSwiftLogo },
      { name: 'Kotlin', logoSrc: techKotlinLogo },
      { name: 'Expo', logoSrc: techExpoLogo },
      { name: 'Firebase', logoSrc: techFirebaseLogo },
      { name: 'SQLite', logoSrc: techSqliteLogo },
      { name: 'Supabase', logoSrc: techSupabaseLogo },
    ],
  },
  {
    id: 'backend',
    label: 'Backend / API',
    shortLabel: 'Backend',
    items: [
      { name: 'Node.js', logoSrc: techNodejsLogo },
      { name: 'FastAPI', logoSrc: techFastapiLogo },
      { name: 'NestJS', logoSrc: techNestjsLogo },
      { name: 'Go', logoSrc: techGoLogo },
      { name: 'Python', logoSrc: techPythonLogo },
      { name: 'PostgreSQL', logoSrc: techPostgresqlLogo },
      { name: 'Redis', logoSrc: techRedisLogo },
      { name: 'Docker', logoSrc: techDockerLogo },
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
