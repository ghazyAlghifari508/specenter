import type {
  FeatureHierarchyNode,
  FeaturePriority,
} from '@/features/feature-canvas/domain/hierarchy-schema'
import { factsForFeature, type ResolvedPrdContext } from './project-context'

/**
 * Feature specifications derived from the confirmed Feature Canvas.
 *
 * The canvas is the primary source: existing titles and descriptions are reused
 * verbatim, subfeatures become the confirmed capability list, and confirmed
 * Discovery statements are attached to the features they actually describe.
 * Anything the canvas does not confirm is reported as pending rather than
 * invented.
 */

export type FeatureAction =
  | 'capture'
  | 'configure'
  | 'review'
  | 'produce'
  | 'coordinate'
  | 'interact'
  | 'persistence'
  | 'unspecified'

const ACTION_BY_VERB: Record<string, FeatureAction> = {
  add: 'capture',
  attach: 'capture',
  book: 'capture',
  capture: 'capture',
  create: 'capture',
  enter: 'capture',
  import: 'capture',
  log: 'capture',
  order: 'capture',
  post: 'capture',
  purchase: 'capture',
  record: 'capture',
  register: 'capture',
  reserve: 'capture',
  save: 'capture',
  schedule: 'capture',
  store: 'capture',
  submit: 'capture',
  upload: 'capture',
  assign: 'configure',
  adjust: 'interact',
  aim: 'interact',
  control: 'interact',
  move: 'interact',
  operate: 'interact',
  steer: 'interact',
  toggle: 'interact',
  chat: 'interact',
  collect: 'interact',
  drag: 'interact',
  drive: 'interact',
  explore: 'interact',
  fly: 'interact',
  navigate: 'interact',
  play: 'interact',
  shoot: 'interact',
  load: 'persistence',
  restore: 'persistence',
  configure: 'configure',
  customize: 'configure',
  define: 'configure',
  edit: 'configure',
  maintain: 'configure',
  manage: 'configure',
  set: 'configure',
  update: 'configure',
  analyze: 'review',
  browse: 'review',
  display: 'review',
  present: 'review',
  provide: 'review',
  reach: 'review',
  showcase: 'review',
  compare: 'review',
  inspect: 'review',
  monitor: 'review',
  overview: 'review',
  report: 'review',
  review: 'review',
  summary: 'review',
  track: 'review',
  view: 'review',
  calculate: 'produce',
  compute: 'produce',
  convert: 'produce',
  export: 'produce',
  generate: 'produce',
  publish: 'produce',
  sync: 'persistence',
  approve: 'coordinate',
  collaborate: 'coordinate',
  confirm: 'coordinate',
  invite: 'coordinate',
  notify: 'coordinate',
  share: 'coordinate',
  verify: 'coordinate',
}

/** Record noun produced by a transactional verb (linguistic mapping, not domain data). */
const RECORD_NOUN_BY_VERB: Record<string, string> = {
  book: 'bookings',
  order: 'orders',
  pay: 'payments',
  purchase: 'purchases',
  register: 'registrations',
  reserve: 'reservations',
  schedule: 'schedules',
  submit: 'submissions',
}

const ACTION_BY_VERB_KEYS = Object.keys(ACTION_BY_VERB).sort(
  (a, b) => b.length - a.length || a.localeCompare(b),
)

export interface FeatureSpecification {
  node: FeatureHierarchyNode
  module: FeatureHierarchyNode | null
  moduleTitle: string
  children: FeatureHierarchyNode[]
  action: FeatureAction
  /** Confirmed purpose: the canvas description when present, otherwise a derived statement. */
  purpose: string
  capabilities: string[]
  confirmedRules: string[]
  proposedBehaviour: string[]
  pending: string[]
  priority: FeaturePriority | null
}

export interface FeatureGroup {
  module: FeatureHierarchyNode | null
  title: string
  description: string
  features: FeatureSpecification[]
}

export function resolveFeatureAction(title: string): FeatureAction {
  const firstWord = title
    .trim()
    .toLocaleLowerCase()
    .replace(/[^a-z\s-].*$/, '')
    .split(/\s+/)[0]
  if (!firstWord) {
    return 'unspecified'
  }
  const match = ACTION_BY_VERB_KEYS.find((verb) => firstWord === verb || firstWord.startsWith(verb))
  if (!match) {
    return 'unspecified'
  }
  const action = ACTION_BY_VERB[match]!
  // "Save progress" writes state; it is not a data-entry form.
  if (action === 'capture' && /^(?:save|persist|sync|store)\b/i.test(title.trim())) {
    return 'persistence'
  }
  return action
}

export function recordNounForAction(title: string): string | null {
  const firstWord = title.trim().toLocaleLowerCase().split(/\s+/)[0]
  if (!firstWord) {
    return null
  }
  const key = Object.keys(RECORD_NOUN_BY_VERB).find((verb) => firstWord.startsWith(verb))
  return key ? RECORD_NOUN_BY_VERB[key]! : null
}

function sentenceValue(value: string): string {
  const normalized = value.trim().replace(/\s+/g, ' ')
  if (!normalized) {
    return ''
  }
  const capitalized = normalized.charAt(0).toLocaleUpperCase() + normalized.slice(1)
  return /[.!?]$/.test(capitalized) ? capitalized : `${capitalized}.`
}

function proposedBehaviourFor(action: FeatureAction, title: string, moduleTitle: string): string[] {
  switch (action) {
    case 'capture':
      return [
        `Valid ${lowerFirstTitle(title)} submissions store a new record in the confirmed storage capability; invalid submissions keep the entered values so the user can correct them.`,
      ]
    case 'configure':
      return [
        `Saved ${lowerFirstTitle(title)} configuration applies to the records it scopes and is reflected by the reading features in the ${moduleTitle} group.`,
      ]
    case 'review':
      return [
        `${title} presents the confirmed content in a read-only view and shows an explicit empty state when nothing matches the current scope.`,
      ]
    case 'produce':
      return [
        `${title} derives its output from the confirmed records and reports nothing to derive when the source scope is empty.`,
      ]
    case 'coordinate':
      return [
        `${title} moves a confirmed record between supported states and records who performed the change.`,
      ]
    case 'interact':
      return [
        `${title} responds to the confirmed input and updates the client state defined by its confirmed capabilities.`,
      ]
    case 'persistence':
      return [
        `${title} writes the confirmed state through the confirmed storage capability and restores it when the session starts, falling back to the confirmed defaults when nothing valid is stored.`,
      ]
    default:
      return [
        `The interaction outcome and state transitions for ${title} are not described in the confirmed feature canvas.`,
      ]
  }
}

function lowerFirstTitle(title: string): string {
  const words = title.split(' ')
  if (words.length < 2) {
    return title
  }
  return `${words[0]!.toLocaleLowerCase()} ${words.slice(1).join(' ')}`
}

/**
 * Builds the per-feature specification used by Core Features, Requirements and
 * the data sections. Each call returns feature-specific text, so unrelated
 * features never share one generic description.
 */
export function buildFeatureSpecification(
  node: FeatureHierarchyNode,
  context: ResolvedPrdContext,
): FeatureSpecification {
  const module = context.modules.find((candidate) => candidate.id === node.parentId) ?? null
  const moduleTitle = module?.title ?? 'Ungrouped features'
  const children = context.subfeaturesByFeature.get(node.id) ?? []
  const action = resolveFeatureAction(node.title)
  const description = node.description.trim()

  const purpose = description
    ? sentenceValue(description)
    : `${node.title} is confirmed in the ${moduleTitle} group, but the feature canvas does not describe its behaviour yet.`

  const capabilities = children.map((child) =>
    child.description.trim() ? `${child.title}: ${sentenceValue(child.description)}` : child.title,
  )

  const confirmedFacts = factsForFeature(node, context, action)
  const confirmedRules = Array.from(
    new Set(confirmedFacts.map((fact) => sentenceValue(fact.value))),
  ).filter(Boolean)

  const proposedBehaviour = [
    ...proposedBehaviourFor(action, node.title, moduleTitle),
    ...(context.capabilities.authentication && action === 'capture'
      ? [
          `Records created through ${lowerFirstTitle(node.title)} are scoped to the signed-in account so the owner can only read their own data.`,
        ]
      : []),
  ]

  const pending: string[] = []
  if (children.length === 0) {
    pending.push(
      `The individual inputs and validation rules of ${node.title} are not itemised in the confirmed feature canvas.`,
    )
  }
  if (confirmedRules.length === 0 && description.length === 0) {
    pending.push(`No confirmed Discovery decision describes ${node.title} yet.`)
  }

  return {
    node,
    module,
    moduleTitle,
    children,
    action,
    purpose,
    capabilities,
    confirmedRules,
    proposedBehaviour,
    pending,
    priority: node.priority,
  }
}

export function buildFeatureSpecifications(context: ResolvedPrdContext): FeatureSpecification[] {
  return context.features.map((feature) => buildFeatureSpecification(feature, context))
}

/**
 * Groups confirmed features by their canvas module so the document keeps the
 * confirmed development grouping. Groups are never invented: features without a
 * module fall into a single explicit "Ungrouped features" group.
 */
export function buildFeatureGroups(context: ResolvedPrdContext): FeatureGroup[] {
  const specs = buildFeatureSpecifications(context)
  const groups: FeatureGroup[] = []
  for (const module of context.modules) {
    const features = specs.filter((spec) => spec.node.parentId === module.id)
    if (features.length === 0) {
      continue
    }
    groups.push({
      module,
      title: module.title,
      description: module.description.trim(),
      features,
    })
  }
  const ungrouped = specs.filter((spec) => spec.module === null)
  if (ungrouped.length > 0) {
    groups.push({
      module: null,
      title: 'Ungrouped features',
      description: '',
      features: ungrouped,
    })
  }
  return groups
}
