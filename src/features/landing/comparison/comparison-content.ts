/**
 * Approved R11 copy and the salon appointment booking scenario shared by both
 * workflows. Presentation-only illustration data: nothing here is fetched,
 * generated, or written anywhere.
 */
export const COMPARISON_COPY = {
  heading: 'Your idea is not an implementation plan.',
  description:
    'See the difference between coding from a vague prompt and building from a structured specification.',
  ideaLabel: 'Your starting idea',
  direct: {
    title: 'Direct prompting',
    description: 'Start building before the requirements are defined.',
    takeaway: 'Implementing on assumptions.',
    supporting: 'Missing requirements can turn into repeated prompts and changes to existing code.',
  },
  specenter: {
    title: 'With Specenter',
    description: 'Clarify the product before implementation begins.',
    takeaway: 'Implementing with context.',
    supporting: 'Your coding agent receives requirements, expected behavior, and structured tasks.',
  },
  disclosure: 'Illustrative comparison of two development workflows.',
} as const

/** The one deliberately vague prompt both workflows start from. */
export const COMPARISON_IDEA = 'I want to build a website.'

export interface ComparisonOption {
  readonly id: string
  readonly label: string
}

export interface ComparisonQuestion {
  readonly id: string
  readonly prompt: string
  /** Present when the question shows a full option list. */
  readonly options?: readonly ComparisonOption[]
  readonly answer: string
}

export interface ComparisonToolStep {
  readonly id: string
  readonly tool: string
  readonly target: string
}

export type DirectScriptEntry =
  | { readonly kind: 'prompt'; readonly id: string; readonly text: string }
  | { readonly kind: 'answer'; readonly id: string; readonly text: string }
  | ({ readonly kind: 'tool' } & ComparisonToolStep)

export type SpecenterScriptEntry =
  | { readonly kind: 'question'; readonly question: ComparisonQuestion }
  | { readonly kind: 'answer-selected'; readonly questionId: string }
  | { readonly kind: 'artifacts' }
  | ({ readonly kind: 'tool' } & ComparisonToolStep)
  | { readonly kind: 'answer'; readonly id: string; readonly text: string }

/**
 * Direct prompting discovers the salon booking requirements while the agent is
 * already writing code, so each correction changes implementation that exists.
 */
export const DIRECT_SCRIPT: readonly DirectScriptEntry[] = [
  {
    kind: 'answer',
    id: 'direct-answer-1',
    text: "I'll create a responsive website with a landing page, services section, and contact form.",
  },
  { kind: 'tool', id: 'direct-tool-1', tool: 'create', target: 'src/pages/index.tsx' },
  { kind: 'prompt', id: 'direct-prompt-2', text: "It's supposed to be a salon booking website." },
  {
    kind: 'answer',
    id: 'direct-answer-2',
    text: "I'll add appointment scheduling and a booking form so customers can choose a service and available time.",
  },
  { kind: 'tool', id: 'direct-tool-2', tool: 'create', target: 'booking-form.tsx' },
  {
    kind: 'prompt',
    id: 'direct-prompt-3',
    text: "Customers also need to choose a staff member, and appointments shouldn't overlap.",
  },
  {
    kind: 'answer',
    id: 'direct-answer-3',
    text: "I'll update the booking logic and data model to support staff availability and prevent scheduling conflicts.",
  },
  { kind: 'tool', id: 'direct-tool-3', tool: 'update', target: 'appointment schema' },
  {
    kind: 'prompt',
    id: 'direct-prompt-4',
    text: 'Different services have different durations too.',
  },
  {
    kind: 'answer',
    id: 'direct-answer-4',
    text: "I'll revise the availability calculation to account for service duration and existing staff bookings.",
  },
  { kind: 'tool', id: 'direct-tool-4', tool: 'update', target: 'availability checks' },
]

export const DIRECT_OUTCOME = {
  title: 'Requirements discovered during coding',
  text: 'Staff availability, service duration, and scheduling constraints required additional implementation changes.',
} as const

/** Specenter asks for the same facts before any implementation starts. */
export const SPECENTER_SCRIPT: readonly SpecenterScriptEntry[] = [
  {
    kind: 'question',
    question: {
      id: 'specenter-question-site',
      prompt: 'What kind of website are you building?',
      options: [
        { id: 'company', label: 'Company website' },
        { id: 'salon', label: 'Salon appointment booking' },
        { id: 'store', label: 'Online store' },
      ],
      answer: 'Salon appointment booking',
    },
  },
  { kind: 'answer-selected', questionId: 'specenter-question-site' },
  {
    kind: 'question',
    question: {
      id: 'specenter-question-booking',
      prompt: 'How should customers book appointments?',
      answer: 'Choose a service, staff member, and available time.',
    },
  },
  { kind: 'answer-selected', questionId: 'specenter-question-booking' },
  {
    kind: 'question',
    question: {
      id: 'specenter-question-overlap',
      prompt: 'Can multiple appointments overlap for the same staff member?',
      answer: 'Prevent overlapping appointments.',
    },
  },
  { kind: 'answer-selected', questionId: 'specenter-question-overlap' },
  {
    kind: 'question',
    question: {
      id: 'specenter-question-duration',
      prompt: 'Do all services have the same duration?',
      answer: 'No, each service has its own duration.',
    },
  },
  { kind: 'answer-selected', questionId: 'specenter-question-duration' },
  { kind: 'artifacts' },
  { kind: 'tool', id: 'specenter-tool-1', tool: 'read', target: 'prd.md' },
  { kind: 'tool', id: 'specenter-tool-2', tool: 'read', target: 'ac.md' },
  { kind: 'tool', id: 'specenter-tool-3', tool: 'load', target: 'implementation tasks' },
  {
    kind: 'answer',
    id: 'specenter-answer-1',
    text: "I'll implement appointment scheduling using the defined service durations, staff availability, and conflict prevention rules. I'll verify booking behavior against the acceptance criteria.",
  },
]

export const SPECENTER_ARTIFACTS = [
  { id: 'prd', kind: 'document', name: 'prd.md', label: 'Product requirements' },
  { id: 'ac', kind: 'document', name: 'ac.md', label: 'Acceptance criteria' },
  {
    id: 'tasks',
    kind: 'checklist',
    name: 'Implementation tasks',
    label: 'Structured implementation plan',
  },
] as const

export const SPECENTER_OUTCOME = {
  title: 'Ready for agent handoff',
  text: 'Staff selection, service duration, availability, and booking constraints are defined.',
} as const
