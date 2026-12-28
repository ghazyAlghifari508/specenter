import { CalendarDays, Headset, ShoppingBag, Wallet, type LucideIcon } from 'lucide-react'
import claudeLogo from '@/assets/logos/claude.svg'
import cursorLogo from '@/assets/logos/cursor.svg'
import githubCopilotLogo from '@/assets/logos/github-copilot.svg'
import googleAntigravityLogo from '@/assets/logos/google-antigravity.svg'
import openaiLogo from '@/assets/logos/openai.svg'
import opencodeLogo from '@/assets/logos/opencode.svg'
import type { ProjectPlatform } from '@/schemas/project'

export interface PromptSuggestion {
  id: string
  title: string
  description: string
  icon: LucideIcon
  prompt: string
  /**
   * Explicit platform intent. `null` means the shortcut is ambiguous and must
   * preserve the user's current platform selection.
   */
  platform: ProjectPlatform | null
}

/** Applies a shortcut's explicit platform intent without overriding ambiguity. */
export function resolveShortcutPlatform(
  suggestion: Pick<PromptSuggestion, 'platform'>,
  currentPlatform: ProjectPlatform,
): ProjectPlatform {
  return suggestion.platform ?? currentPlatform
}

export const HERO_SUGGESTIONS = [
  {
    id: 'personal-finance',
    title: 'Personal finance app',
    description: 'Budgets, expenses and recurring payments',
    icon: Wallet,
    platform: 'mobile',
    prompt:
      'Plan a mobile-first personal finance application for university students who receive irregular allowances and struggle to track daily spending. The goal is to help users understand where their money goes and avoid exceeding monthly budgets. Include income and expense recording, transaction categories, recurring payments, monthly budget limits, and spending reports. Users should be able to edit transactions, filter their history, and export records. Use individual accounts and simple onboarding. Prioritize fast transaction entry, understandable financial summaries, and accessibility on smaller screens. Exclude bank synchronization, investment tracking, and shared household accounts from the first release.',
  },
  {
    id: 'appointment-booking',
    title: 'Appointment booking',
    description: 'Services, staff and scheduling',
    icon: CalendarDays,
    platform: null,
    prompt:
      'Plan a booking application for independent beauty salons that currently manage appointments through messaging apps. Customers should be able to browse services, view prices and durations, select available time slots, choose a staff member, and reschedule or cancel appointments. Salon owners need a calendar, staff availability settings, service management, customer records, booking reminders, and appointment history. Prevent overlapping appointments and account for service duration and staff working hours. Define customer, staff, and owner permissions. Prioritize a simple mobile booking experience and reliable scheduling. The first release should support single-location businesses without marketplace discovery or multi-branch management.',
  },
  {
    id: 'photography-marketplace',
    title: 'Photography marketplace',
    description: 'Listings, purchases and seller management',
    icon: ShoppingBag,
    platform: 'web',
    prompt:
      'Plan a marketplace for second-hand photography equipment where independent sellers can publish cameras, lenses, and accessories. The goal is to help photographers compare used equipment and purchase it with confidence. Buyers need searchable listings, category filters, condition descriptions, seller profiles, shopping carts, checkout, and order tracking. Sellers need listing management, inventory controls, order processing, and sales summaries. Administrators should review reported listings and manage marketplace categories. Define the purchase lifecycle, stock availability, account permissions, and cancellation handling. Prioritize accurate product condition information and a straightforward purchase experience. Exclude auctions, international shipping, and live chat from the first release.',
  },
  {
    id: 'customer-support',
    title: 'Customer support system',
    description: 'Ticket queues, assignments and reporting',
    icon: Headset,
    platform: 'web',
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
      'A planning workspace. You describe an app idea, answer a short set of discovery questions, and Specenter produces a feature breakdown, a product specification, acceptance criteria, and ordered implementation tasks.',
  },
  {
    id: 'source-code',
    question: 'Does Specenter generate source code?',
    answer:
      'No. Specenter focuses purely on planning artifacts—Feature Canvas, Spec, acceptance criteria, and ordered implementation tasks—so your coding agent receives clear specifications rather than premature boilerplate.',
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
      'Planning artifacts are read-only in Specenter. Describe a change to the AI assistant, review the proposed update, then apply or discard it. You can export the plan as Markdown and edit those files with your own tools.',
  },
  {
    id: 'export-formats',
    question: 'What can I export?',
    answer:
      'You can export your full planning set as plain Markdown artifacts: spec.md, acceptance-criteria.md, and an ordered tasks/ directory ready to commit into a repository.',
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
      'Every plan can request AI-assisted revisions within its AI usage allowance. Reviewing or discarding a proposal, browsing available version history, and exporting Markdown do not use AI usage. Pro and Max can also purchase extra usage.',
  },
] as const
