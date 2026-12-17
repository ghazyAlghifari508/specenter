import type { ConfirmedDiscoveryContext } from '@/schemas/discovery'
import type { FeatureSeedNode } from '@/schemas/tech-stack'

/**
 * R38.40: canonical subfeature decomposition for the mock Feature Generator.
 *
 * Product features describe what the product supports; these blueprints add
 * the behaviours inside each confirmed feature. Rules are contextual (domain,
 * idea text, confirmed answers, explicit exclusions) and deterministic. They
 * are not templates for arbitrary LLM reasoning — unsupported capabilities
 * are simply not generated.
 */

export interface FeatureDecompositionContext {
  confirmedDiscovery: ConfirmedDiscoveryContext
  /** Lowercased idea + confirmed answer values. */
  scopeText: string
}

interface SubfeatureSpec {
  title: string
  description: string
}

interface BlueprintRule {
  match: (title: string) => boolean
  build: (context: FeatureDecompositionContext) => SubfeatureSpec[]
}

const EXCLUSION_PATTERNS = {
  payments:
    /\b(?:no|without|exclude(?:d)?|not required|not needed)\b.{0,40}\b(?:online )?payments?\b|\bpayments? (?:are|is) out of scope\b/i,
  bankSync:
    /\b(?:no|without|exclude(?:d)?|not required|not needed)\b.{0,50}\bbank\s+(?:account\s+)?(?:sync|synchronization|connection|integration)\b/i,
  integrations:
    /\b(?:no|without|exclude(?:d)?|not required|not needed)\b.{0,35}\b(?:external )?integrations?\b/i,
  notifications:
    /\b(?:no|without|exclude(?:d)?|not required|not needed)\b.{0,35}\b(?:email |push )?notifications?\b/i,
  recurring:
    /\b(?:no|without|exclude(?:d)?|not required|not needed)\b.{0,35}\brecurring transactions?\b/i,
  collaboration:
    /\b(?:no|without|exclude(?:d)?|not required|not needed)\b.{0,35}\b(?:team|collaboration|shared accounts?)\b/i,
} as const

const FLAG_PATTERNS = {
  payments: /\b(deposit|payment|pay online|checkout|stripe|paypal|card payment)\b/i,
  cancellations: /\b(cancel|cancellation|reschedul\w*|change appointment)\b/i,
  staffSelection: /\b(staff|barber|stylist|therapist|salon|instructor|doctor|employee)\b/i,
  inventory: /\b(inventory|stock|availability)\b/i,
  shipping: /\b(shipments?|deliver(?:y|ies)|fulfil\w*|tracking)\b/i,
  notifications: /\b(reminder|notification|notify|email|push)\b/i,
  oauth:
    /\b(google|oauth|sso|single sign|passwordless|magic link|university (?:id|login)|campus sign in)\b/i,
  ratings: /\b(rating|review|feedback|rating)\b/i,
  offline: /\b(offline|no connection|reconnect|sync)\b/i,
}

function normalizeTitle(title: string): string {
  return title.toLowerCase().replace(/\s+/g, ' ').trim()
}

function hasFeature(title: string, pattern: RegExp): boolean {
  return pattern.test(normalizeTitle(title))
}

function includesText(context: FeatureDecompositionContext, pattern: RegExp): boolean {
  return pattern.test(context.scopeText)
}

function spec(title: string, description: string): SubfeatureSpec {
  return { title, description }
}

const FINANCE_RULES: BlueprintRule[] = [
  {
    match: (title) => hasFeature(title, /\bsign in\b|\blog in\b|\bauthenticat/),
    build: (context) =>
      includesText(context, FLAG_PATTERNS.oauth)
        ? [
            spec('Start verified sign-in', 'Begin the confirmed single sign-on method.'),
            spec('Handle sign-in results', 'Resolve success, denial, and expired sessions.'),
            spec('Restore the active session', 'Keep the signed-in user recognised on return.'),
          ]
        : [
            spec('Enter authentication information', 'Collect the confirmed credentials.'),
            spec('Validate authentication', 'Check credentials before granting access.'),
            spec('Handle authentication results', 'Resolve success, failure, and session expiry.'),
          ],
  },
  {
    match: (title) => hasFeature(title, /\bprofile\b/),
    build: () => [
      spec('View profile information', 'Show the confirmed profile fields.'),
      spec('Update supported profile fields', 'Allow edits to the fields confirmed in scope.'),
      spec('Validate profile changes', 'Reject unsupported or invalid profile values.'),
    ],
  },
  {
    match: (title) => hasFeature(title, /\bsettings\b|\bpreferences\b/),
    build: () => [
      spec('Review current settings', 'Show the saved account preferences.'),
      spec('Change supported settings', 'Apply the settings confirmed for this release.'),
      spec('Save and restore preferences', 'Keep preferences consistent across sessions.'),
    ],
  },
  {
    match: (title) => hasFeature(title, /\badd transaction\b|\brecord (?:a )?transaction\b/),
    build: () => [
      spec('Enter transaction amount', 'Capture the transaction value and direction.'),
      spec('Select transaction category', 'Choose the category that classifies the entry.'),
      spec('Add optional transaction note', 'Attach a short note when the user needs context.'),
      spec('Submit transaction', 'Save the entry once the required fields are valid.'),
    ],
  },
  {
    match: (title) => hasFeature(title, /\bcategories\b/),
    build: () => [
      spec('Browse categories', 'List the available spending categories.'),
      spec('Create a custom category', 'Add a category that fits the user’s plan.'),
      spec('Edit category details', 'Rename or adjust supported category attributes.'),
    ],
  },
  {
    match: (title) => hasFeature(title, /\bhistory\b|\brecords?\b/),
    build: () => [
      spec('Browse recorded transactions', 'Show the confirmed transaction list in order.'),
      spec('Filter recorded transactions', 'Narrow records by the confirmed criteria.'),
      spec('Review transaction details', 'Open a single entry with its confirmed fields.'),
    ],
  },
  {
    match: (title) => hasFeature(title, /\blimit/),
    build: () => [
      spec('Define category spending limits', 'Set the confirmed threshold per category.'),
      spec('Calculate remaining allowance', 'Compare recorded spending with the limit.'),
      spec('Show threshold feedback', 'Warn when spending approaches the confirmed limit.'),
    ],
  },
  {
    match: (title) => hasFeature(title, /\bmonthly budget\b|\bbudget\b/),
    build: () => [
      spec('Set the monthly budget amount', 'Capture the target amount for the period.'),
      spec('Allocate budget across categories', 'Split the confirmed target by category.'),
      spec('Adjust the active budget period', 'Apply the target to the intended month.'),
    ],
  },
  {
    match: (title) => hasFeature(title, /\bspending summary\b/),
    build: () => [
      spec('Compare budget and actual spending', 'Show the confirmed plan-versus-actual view.'),
      spec('Summarize spending by category', 'Group recorded spending into its categories.'),
      spec('Review the monthly summary', 'Present the confirmed summary for the active period.'),
    ],
  },
  {
    match: (title) => hasFeature(title, /\boverview\b/),
    build: () => [
      spec('Show income and expense totals', 'Present the confirmed totals for the period.'),
      spec('Compare recent periods', 'Contrast the current overview with the previous period.'),
      spec('Open a category breakdown', 'Drill into the confirmed category totals.'),
    ],
  },
  {
    match: (title) => hasFeature(title, /\breport/),
    build: () => [
      spec('Choose a report range', 'Select the confirmed reporting period.'),
      spec('Group report results', 'Organize results using the confirmed grouping.'),
      spec('Review report details', 'Present the confirmed report contents before export.'),
    ],
  },
  {
    match: (title) => hasFeature(title, /\bexport\b/),
    build: () => [
      spec('Select export format', 'Offer the confirmed export formats.'),
      spec('Choose export scope', 'Limit the export to the confirmed data range.'),
      spec('Download the export', 'Produce a file that matches the selected scope.'),
    ],
  },
]

const BOOKING_RULES: BlueprintRule[] = [
  {
    match: (title) => hasFeature(title, /\bavailab/),
    build: (context) => [
      spec('Browse available dates', 'Show the dates that still have room.'),
      spec('View available time slots', 'List the confirmed appointment times.'),
      spec('Identify unavailable slots', 'Make booked or closed times clearly unavailable.'),
      ...(includesText(context, FLAG_PATTERNS.staffSelection)
        ? [spec('Compare staff availability', 'Show availability for the confirmed staff options.')]
        : []),
    ],
  },
  {
    match: (title) => hasFeature(title, /\bcreate .*booking\b|\bbook\b/),
    build: (context) => [
      spec('Select appointment slot', 'Capture the chosen date and time.'),
      spec('Provide required booking information', 'Collect the confirmed booking fields.'),
      spec('Confirm booking', 'Submit the booking once the information is valid.'),
      ...(includesText(context, FLAG_PATTERNS.payments) &&
      !includesText(context, EXCLUSION_PATTERNS.payments)
        ? [spec('Collect the confirmed payment', 'Apply the confirmed deposit or payment step.')]
        : []),
    ],
  },
  {
    match: (title) => hasFeature(title, /\bmanage .*booking\b|\bexisting booking\b/),
    build: () => [
      spec('View booking details', 'Show the confirmed details of the booking.'),
      spec('Update supported booking details', 'Change the fields the plan allows.'),
      spec('Review booking confirmation status', 'Show the confirmed state of the booking.'),
    ],
  },
  {
    match: (title) => hasFeature(title, /\bcancel\b|\breschedul/),
    build: (context) => [
      spec('Choose cancellation or reschedule', 'Offer the confirmed change actions.'),
      spec('Confirm policy and timing', 'Apply the confirmed timing and policy rules.'),
      ...(includesText(context, FLAG_PATTERNS.notifications) &&
      !includesText(context, EXCLUSION_PATTERNS.notifications)
        ? [spec('Notify the affected booking', 'Send the confirmed change confirmation.')]
        : []),
    ],
  },
]

const MARKETPLACE_RULES: BlueprintRule[] = [
  {
    match: (title) => hasFeature(title, /\bcatalog\b|\bbrowse\b/),
    build: () => [
      spec('Search products', 'Find products through the confirmed search input.'),
      spec('Filter catalog results', 'Narrow results using the confirmed filters.'),
      spec('View product details', 'Show the confirmed details before a purchase.'),
    ],
  },
  {
    match: (title) => hasFeature(title, /\blisting/),
    build: (context) => [
      spec('Create a product listing', 'Capture the confirmed listing fields.'),
      spec('Edit listing details', 'Update supported listing content.'),
      spec(
        includesText(context, FLAG_PATTERNS.inventory)
          ? 'Set availability and stock'
          : 'Set listing availability',
        'Control when the product is offered.',
      ),
    ],
  },
  {
    match: (title) => hasFeature(title, /\bpurchase\b|\bcheckout\b|\bplace an order\b/),
    build: (context) => [
      spec('Review cart items', 'Confirm the selected products and quantities.'),
      ...(includesText(context, EXCLUSION_PATTERNS.payments)
        ? []
        : [spec('Provide payment details', 'Collect the confirmed payment information.')]),
      spec('Confirm the order', 'Submit the purchase and show the confirmed result.'),
    ],
  },
  {
    match: (title) => hasFeature(title, /\border status\b|\borders?\b/),
    build: (context) => [
      spec('View order summary', 'Show the confirmed order contents.'),
      spec(
        includesText(context, FLAG_PATTERNS.shipping)
          ? 'Track fulfilment status'
          : 'Review order status',
        'Present the confirmed order state.',
      ),
      spec('Review order history', 'List the confirmed past orders.'),
    ],
  },
]

const CAMPUS_RULES: BlueprintRule[] = [
  {
    match: (title) => hasFeature(title, /\bcampus (?:sign in|login)\b/),
    build: () => [
      spec('Verify campus identity', 'Confirm the eligible campus identity.'),
      spec('Complete campus authentication', 'Resolve the confirmed sign-in requirements.'),
      spec('Restore the signed-in session', 'Keep the student recognised on return.'),
    ],
  },
  {
    match: (title) => hasFeature(title, /\bstudent preferences\b|\bcampus preferences\b/),
    build: () => [
      spec('Choose interested event categories', 'Capture the confirmed student interests.'),
      spec('Set reminder preferences', 'Apply the confirmed reminder settings.'),
      spec('Update saved preferences', 'Keep preferences consistent across sessions.'),
    ],
  },
  {
    match: (title) => hasFeature(title, /\bfeed\b/),
    build: () => [
      spec('Browse upcoming events', 'List the confirmed campus events.'),
      spec('Filter events', 'Narrow events by the confirmed categories and dates.'),
      spec('View event details', 'Show the confirmed event information.'),
    ],
  },
  {
    match: (title) => hasFeature(title, /\brsvp\b/),
    build: () => [
      spec('RSVP to an event', 'Record the confirmed attendance response.'),
      spec('Set an event reminder', 'Apply the confirmed reminder timing.'),
      spec('Update the RSVP', 'Change the response using the confirmed states.'),
    ],
  },
  {
    match: (title) => hasFeature(title, /\bsaved schedule/),
    build: () => [
      spec('Save an event to the schedule', 'Keep the confirmed event in the student schedule.'),
      spec('Review the saved schedule', 'Show the confirmed saved events in order.'),
      spec('Remove a saved event', 'Drop a saved event from the confirmed schedule.'),
    ],
  },
  {
    match: (title) => hasFeature(title, /\bsync\b|\boffline\b/),
    build: () => [
      spec(
        'Cache the schedule offline',
        'Keep the confirmed schedule available without a connection.',
      ),
      spec('Apply changes after reconnect', 'Synchronise the confirmed offline changes.'),
      spec('Resolve sync conflicts', 'Resolve conflicting updates using the confirmed rule.'),
    ],
  },
]

const BACKEND_RULES: BlueprintRule[] = [
  {
    match: (title) => hasFeature(title, /\bapi key/),
    build: () => [
      spec('Accept an API key', 'Read the confirmed authentication header.'),
      spec('Validate key scope', 'Check the key against the confirmed permissions.'),
      spec('Reject unauthorised requests', 'Return the confirmed failure response.'),
    ],
  },
  {
    match: (title) => hasFeature(title, /\bhealth\b|\breadiness\b/),
    build: () => [
      spec('Report liveness status', 'Expose the confirmed service status.'),
      spec(
        'Report dependency readiness',
        'Check the confirmed dependencies before serving traffic.',
      ),
      spec('Expose service metadata', 'Return the confirmed service identity details.'),
    ],
  },
  {
    match: (title) => hasFeature(title, /\bjournal entr|\brecord entries\b|\bpost entr/),
    build: () => [
      spec('Validate debit and credit balance', 'Reject entries that do not balance.'),
      spec('Persist the immutable entry', 'Store the confirmed entry once it is valid.'),
      spec('Return the created entry', 'Expose the confirmed entry identity and payload.'),
    ],
  },
  {
    match: (title) => hasFeature(title, /\bbalance\b/),
    build: () => [
      spec('Calculate balances from entries', 'Derive the confirmed balance from stored entries.'),
      spec('Filter by account and period', 'Scope the confirmed query parameters.'),
      spec('Return paginated results', 'Expose the confirmed result structure and limits.'),
    ],
  },
  {
    match: (title) => hasFeature(title, /\baudit\b|\blog\b/),
    build: () => [
      spec('Append audit records', 'Record the confirmed state changes.'),
      spec('Retrieve the audit trail', 'Expose the confirmed audit history.'),
      spec('Verify record integrity', 'Confirm stored records remain unchanged.'),
    ],
  },
  {
    match: (title) => hasFeature(title, /\bstatement export\b|\baccount statement\b/),
    build: () => [
      spec('Select the export range', 'Scope the confirmed statement period.'),
      spec('Generate the statement payload', 'Build the confirmed statement content.'),
      spec('Stream the export response', 'Return the confirmed download response.'),
    ],
  },
]

const SUPPORT_RULES: BlueprintRule[] = [
  {
    match: (title) =>
      /\b(?:create|open|submit|new|intake)\b.*\btickets?\b|\btickets?\b.*\b(?:create|intake)\b/.test(
        title,
      ),
    build: () => [
      spec('Enter ticket details', 'Capture the requester and the confirmed ticket details.'),
      spec('Set category and priority', 'Classify the ticket before it enters the queue.'),
      spec('Submit the ticket', 'Create the ticket once the required fields are valid.'),
    ],
  },
  {
    match: (title) => /\b(?:internal )?notes?\b/.test(title),
    build: () => [
      spec('Write an internal note', 'Capture context that stays with the ticket.'),
      spec('Mention teammates in notes', 'Notify the people who need the ticket context.'),
      spec('Keep notes private to the team', 'Separate internal notes from requester replies.'),
    ],
  },
  {
    match: (title) => /\bassign(?:ment|ments|ed|ee|ees)?\b/.test(title),
    build: () => [
      spec('Choose an assignee', 'Select the team member who owns the work.'),
      spec('Assign or reassign tickets', 'Move ownership as work changes hands.'),
      spec('Filter tickets by assignee', 'Review the workload assigned to each person.'),
    ],
  },
  {
    match: (title) => /\bpriorit(?:y|ies|ize|ise|ization|isation)\b/.test(title),
    build: () => [
      spec('Set ticket priority', 'Choose the confirmed urgency level for the ticket.'),
      spec('Adjust priority when needs change', 'Update the urgency as new context arrives.'),
      spec('Sort tickets by priority', 'Surface the most urgent open tickets first.'),
    ],
  },
  {
    match: (title) => /\bstatus(?:es)?\b|\bworkflow stages?\b/.test(title),
    build: () => [
      spec('Move tickets between statuses', 'Advance work through the confirmed ticket states.'),
      spec('Show current ticket status', 'Display where each ticket currently stands.'),
      spec('Review status history', 'Keep a record of the statuses a ticket has passed through.'),
    ],
  },
  {
    match: (title) =>
      /\bconversation\b|\bdiscussion\b|\bthread\b|\bticket details?\b|\bticket detail\b/.test(
        title,
      ),
    build: () => [
      spec('Read the conversation', 'Show the confirmed message history for the ticket.'),
      spec('Reply to the requester', 'Respond with the confirmed channel and context.'),
      spec('Review ticket details', 'Display the requester, category, priority, and status.'),
    ],
  },
  {
    match: (title) =>
      /\btickets?\b|\bhelp ?desk\b|\bsupport (?:inbox|queue|requests?)\b/.test(title),
    build: () => [
      spec('Review the ticket queue', 'List the tickets currently in scope.'),
      spec('Search and filter tickets', 'Narrow the queue by the confirmed ticket fields.'),
      spec('Triage incoming tickets', 'Review new tickets before they are assigned.'),
    ],
  },
  {
    match: (title) => /\breport(?:s|ing)?\b|\banalytics?\b|\bmetrics?\b/.test(title),
    build: (context) =>
      includesText(context, /\b(?:tickets?|support|help ?desk)\b/)
        ? [
            spec('Summarize ticket volume', 'Count incoming and resolved tickets over time.'),
            spec('Measure resolution time', 'Report how long tickets take to resolve.'),
            spec('Compare team workload', 'Show ticket distribution across the team.'),
          ]
        : [
            spec('Choose the reporting period', 'Scope the confirmed reporting range.'),
            spec('Review summarized metrics', 'Show the confirmed totals and breakdowns.'),
            spec('Export the report', 'Produce the confirmed report output.'),
          ],
  },
  {
    match: (title) =>
      /\badmin(?:istration|istrator|istrative)?\b|\bteam members?\b|\bpermissions?\b|\broles?\b/.test(
        title,
      ),
    build: () => [
      spec('Manage team members', 'Invite and maintain the people with workspace access.'),
      spec('Configure categories and rules', 'Maintain the confirmed workspace configuration.'),
      spec('Review access permissions', 'Control which actions each role can perform.'),
    ],
  },
  {
    match: (title) => /\bdashboard\b|\boverview\b|\bsummary\b/.test(title),
    build: () => [
      spec('Review key totals', 'Show the confirmed headline counts and statuses.'),
      spec('Check recent activity', 'Show the latest confirmed changes and updates.'),
      spec('Open items needing attention', 'Surface the confirmed work that needs follow-up.'),
    ],
  },
]

const GENERIC_RULES: BlueprintRule[] = [
  {
    match: (title) =>
      hasFeature(
        title,
        /\b(?:add|create|record|enter|submit|save|capture|log|book|reserve|register)\b/,
      ),
    build: () => [
      spec('Enter the required details', 'Capture the confirmed fields for this capability.'),
      spec('Validate the submitted details', 'Apply the confirmed rules before saving.'),
      spec('Confirm the completed action', 'Show the confirmed result after saving.'),
    ],
  },
  {
    match: (title) =>
      hasFeature(title, /\b(?:view|browse|review|list|show|display|history|feed|catalog)\b/),
    build: () => [
      spec('Browse available records', 'List the confirmed records for this capability.'),
      spec('Filter the results', 'Narrow records using the confirmed criteria.'),
      spec('Review record details', 'Open the confirmed details of one record.'),
    ],
  },
  {
    match: (title) =>
      hasFeature(
        title,
        /\b(?:edit|update|manage|management|configure|set|adjust|customi[sz]e|organi[sz]\w*|maintain)\b/,
      ),
    build: () => [
      spec('Review current configuration', 'Show the confirmed current values.'),
      spec('Change supported values', 'Apply the confirmed editable fields.'),
      spec('Save the configuration', 'Persist the confirmed changes.'),
    ],
  },
  {
    match: (title) => hasFeature(title, /\b(?:search|filter|find|sort)\b/),
    build: () => [
      spec('Enter search criteria', 'Accept the confirmed search terms.'),
      spec('Apply filters', 'Narrow the results using the confirmed filter fields.'),
      spec('Clear active filters', 'Restore the full confirmed result set.'),
    ],
  },
  {
    match: (title) =>
      hasFeature(title, /\b(?:sign in|log in|authenticat\w*|sign up|register account)\b/),
    build: () => [
      spec('Enter account credentials', 'Collect the confirmed sign-in information.'),
      spec('Verify access', 'Validate the account before granting entry.'),
      spec('Restore the active session', 'Keep the signed-in user recognised on return.'),
    ],
  },
  {
    match: (title) =>
      hasFeature(
        title,
        /\b(?:share|invite|assign\w*|notif\w*|messag\w*|approve|collaborate|coordinate)\b/,
      ),
    build: () => [
      spec('Choose the participants', 'Select the confirmed people involved.'),
      spec('Send the confirmed request', 'Deliver the confirmed shared action.'),
      spec('Track the response', 'Show the confirmed state of the shared action.'),
    ],
  },
  {
    match: (title) =>
      hasFeature(title, /\b(?:calculate|compute|generate|summar\w*|report|export|convert)\b/),
    build: () => [
      spec('Compute the confirmed result', 'Apply the confirmed calculation rules.'),
      spec('Present the result', 'Show the confirmed output clearly.'),
      spec('Review the result state', 'Cover the confirmed empty and error outcomes.'),
    ],
  },
  {
    match: (title) => hasFeature(title, /\b(?:sync|import|load|restore|integrat\w*|connect)\b/),
    build: () => [
      spec('Load the confirmed data', 'Read from the confirmed source.'),
      spec('Apply the synchronised changes', 'Update the confirmed local state.'),
      spec('Handle sync failures', 'Resolve the confirmed failure states.'),
    ],
  },
]

const ALL_RULES = [
  ...CAMPUS_RULES,
  ...BACKEND_RULES,
  ...FINANCE_RULES,
  ...BOOKING_RULES,
  ...MARKETPLACE_RULES,
  ...SUPPORT_RULES,
  ...GENERIC_RULES,
]

function fallbackSpecs(title: string): SubfeatureSpec[] {
  const object =
    normalizeTitle(title)
      .replace(
        /^(?:manage|create|add|edit|update|record|track|view|browse|review|configure|administer|organize|handle|maintain|submit|approve|assign|schedule|plan)\s+/,
        '',
      )
      .trim() || normalizeTitle(title)
  return [
    spec(`Add ${lowerFirst(object)}`, `Capture the confirmed details for ${lowerFirst(object)}.`),
    spec(
      `Edit ${lowerFirst(object)} details`,
      `Update ${lowerFirst(object)} using the confirmed fields.`,
    ),
    spec(
      `Review ${lowerFirst(object)} changes`,
      `Show the confirmed state after changes to ${lowerFirst(object)}.`,
    ),
  ]
}

function lowerFirst(text: string): string {
  return text.length > 0 ? text[0]!.toLowerCase() + text.slice(1) : text
}

function titleKey(title: string): string {
  return normalizeTitle(title)
}

const SEMANTIC_STOP_WORDS = new Set([
  'the',
  'a',
  'an',
  'and',
  'or',
  'of',
  'to',
  'for',
  'in',
  'on',
  'with',
  'current',
  'supported',
  'optional',
  'existing',
  'confirmed',
])

function semanticTokens(title: string): Set<string> {
  return new Set(
    normalizeTitle(title)
      .split(/[^a-z0-9]+/)
      .filter((word) => word.length > 1 && !SEMANTIC_STOP_WORDS.has(word)),
  )
}

/** True when the candidate mostly restates an existing subfeature. */
function overlapsExisting(candidate: string, existing: readonly string[]): boolean {
  const candidateTokens = semanticTokens(candidate)
  if (candidateTokens.size === 0) {
    return true
  }
  return existing.some((title) => {
    const tokens = semanticTokens(title)
    if (tokens.size === 0) {
      return true
    }
    let shared = 0
    for (const token of candidateTokens) {
      if (tokens.has(token)) {
        shared += 1
      }
    }
    const subset = shared === candidateTokens.size || shared === tokens.size
    return subset || shared / Math.max(candidateTokens.size, tokens.size) >= 0.8
  })
}

function filterExcluded(specs: SubfeatureSpec[], context: FeatureDecompositionContext) {
  return specs.filter((item) => {
    const text = normalizeTitle(item.title)
    if (EXCLUSION_PATTERNS.payments.test(context.scopeText) && /\bpayment\b/.test(text)) {
      return false
    }
    if (EXCLUSION_PATTERNS.bankSync.test(context.scopeText) && /\bbank\b/.test(text)) {
      return false
    }
    if (
      EXCLUSION_PATTERNS.notifications.test(context.scopeText) &&
      /\bnotif|reminder\b/.test(text)
    ) {
      return false
    }
    if (EXCLUSION_PATTERNS.recurring.test(context.scopeText) && /\brecurring\b/.test(text)) {
      return false
    }
    return true
  })
}

function slugify(title: string): string {
  return normalizeTitle(title)
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40)
}

/** Suggested subfeatures for one feature (before identity and dedupe). */
export function decomposeFeatureTitle(
  featureTitle: string,
  context: FeatureDecompositionContext,
): SubfeatureSpec[] {
  const rule = ALL_RULES.find((candidate) => candidate.match(featureTitle))
  const specs = rule ? rule.build(context) : fallbackSpecs(featureTitle)
  const filtered = filterExcluded(specs, context).filter(
    (item) => titleKey(item.title) !== titleKey(featureTitle),
  )
  return filtered.length > 0 ? filtered : fallbackSpecs(featureTitle)
}

function moduleDescription(moduleTitle: string): string {
  return `Confirmed ${lowerFirst(moduleTitle)} capabilities.`
}

function isCounterSubtitle(subtitle: string | undefined): boolean {
  return (
    !!subtitle &&
    /^\d+ (?:modules?|features?)(?: — \d+ (?:features?|subfeatures))?$/i.test(subtitle)
  )
}

/**
 * Adds the canonical subfeatures required before a newly generated hierarchy
 * is ready downstream. Existing hand-authored subfeatures keep their IDs;
 * missing behaviours are appended with deterministic identity.
 */
export function decomposeFeatureSeedNodes(
  nodes: readonly FeatureSeedNode[],
  options: { projectName: string; confirmedDiscovery: ConfirmedDiscoveryContext },
): FeatureSeedNode[] {
  const context: FeatureDecompositionContext = {
    confirmedDiscovery: options.confirmedDiscovery,
    scopeText: `${options.confirmedDiscovery.ideaText} ${options.confirmedDiscovery.items
      .map((item) => item.displayValue)
      .join(' ')}`.toLowerCase(),
  }
  const childrenByParent = new Map<string, FeatureSeedNode[]>()
  for (const node of nodes) {
    if (!node.parentId) {
      continue
    }
    const siblings = childrenByParent.get(node.parentId) ?? []
    siblings.push(node)
    childrenByParent.set(node.parentId, siblings)
  }

  const featureTitleById = new Map(
    nodes.filter((node) => node.kind === 'feature').map((node) => [node.id, node.title]),
  )
  const result: FeatureSeedNode[] = nodes.map((node) => {
    if (node.kind === 'module' && isCounterSubtitle(node.subtitle)) {
      return { ...node, subtitle: moduleDescription(node.title) }
    }
    if (node.kind === 'subfeature' && !node.subtitle?.trim()) {
      const featureTitle = featureTitleById.get(node.parentId ?? '') ?? 'the feature'
      return {
        ...node,
        subtitle: `Confirmed ${lowerFirst(node.title)} behaviour for ${lowerFirst(featureTitle)}.`,
      }
    }
    return node
  })

  for (const feature of nodes) {
    if (feature.kind !== 'feature') {
      continue
    }
    const existing = childrenByParent.get(feature.id) ?? []
    const existingSubfeatures = existing.filter((child) => child.kind === 'subfeature')
    const existingKeys = new Set(existingSubfeatures.map((child) => titleKey(child.title)))
    const specs = decomposeFeatureTitle(feature.title, context)
    const existingTitles = existingSubfeatures.map((child) => child.title)
    specs.forEach((item) => {
      const key = titleKey(item.title)
      if (existingKeys.has(key) || overlapsExisting(item.title, existingTitles)) {
        return
      }
      existingKeys.add(key)
      existingTitles.push(item.title)
      const id = `sub_${slugify(feature.id)}_${slugify(item.title)}`
      result.push({
        id,
        parentId: feature.id,
        kind: 'subfeature',
        title: item.title,
        subtitle: item.description,
      })
    })
  }

  return result
}

export interface DecompositionIssue {
  nodeId: string | null
  message: string
}

/**
 * Checks the quality gate for a newly generated hierarchy: structural
 * identity/parenting plus meaningful subfeatures on every product feature.
 * Legacy hierarchies are handled separately and never pass through here.
 */
export function validateFeatureDecomposition(
  nodes: readonly FeatureSeedNode[],
): DecompositionIssue[] {
  const issues: DecompositionIssue[] = []
  const ids = new Set<string>()
  const nodeById = new Map<string, FeatureSeedNode>()
  for (const node of nodes) {
    if (ids.has(node.id)) {
      issues.push({ nodeId: node.id, message: `Duplicate node identity ${node.id}.` })
      continue
    }
    ids.add(node.id)
    nodeById.set(node.id, node)
  }
  const roots = nodes.filter((node) => node.kind === 'project')
  if (roots.length !== 1) {
    issues.push({
      nodeId: null as unknown as string,
      message: 'Exactly one project root is required.',
    })
  }
  const childrenByParent = new Map<string, FeatureSeedNode[]>()
  for (const node of nodes) {
    if (!node.parentId) {
      continue
    }
    const parent = nodeById.get(node.parentId)
    if (!parent) {
      issues.push({ nodeId: node.id, message: `Missing parent ${node.parentId}.` })
      continue
    }
    const children = childrenByParent.get(node.parentId) ?? []
    children.push(node)
    childrenByParent.set(node.parentId, children)
  }
  for (const feature of nodes) {
    if (feature.kind !== 'feature') {
      continue
    }
    const subfeatures = (childrenByParent.get(feature.id) ?? []).filter(
      (child) => child.kind === 'subfeature',
    )
    if (subfeatures.length === 0) {
      issues.push({
        nodeId: feature.id,
        message: `Feature "${feature.title}" has no canonical subfeatures.`,
      })
    }
    const titles = new Set<string>()
    for (const subfeature of subfeatures) {
      const key = subfeature.title.toLowerCase()
      if (titles.has(key)) {
        issues.push({
          nodeId: subfeature.id,
          message: `Duplicate subfeature "${subfeature.title}" under ${feature.title}.`,
        })
      }
      titles.add(key)
    }
  }
  for (const node of nodes) {
    if (node.kind === 'subfeature' && nodeById.get(node.parentId ?? '')?.kind !== 'feature') {
      issues.push({ nodeId: node.id, message: 'A subfeature must belong to a feature.' })
    }
    if (node.kind === 'feature' && nodeById.get(node.parentId ?? '')?.kind !== 'module') {
      issues.push({ nodeId: node.id, message: 'A feature must belong to a module.' })
    }
  }
  return issues
}
