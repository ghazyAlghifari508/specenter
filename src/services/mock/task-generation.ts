import { validateTaskGenerationResult } from '@/features/ac/domain/task-seed'
import type { FeatureHierarchyNode } from '@/features/feature-canvas/domain/hierarchy-schema'
import {
  resolveConfirmedCapabilities,
  resolveConfirmedTechnologySelections,
  type ConfirmedPersistence,
} from '@/features/tech-stack/domain/stack-capabilities'
import { resolveTechnology } from '@/features/tech-stack/content/technology-catalog'
import type { AcListItem, AcceptanceCriterion } from '@/schemas/ac'
import type { DesignScreen } from '@/schemas/design'
import type {
  TaskDesignReference,
  TaskGenerationResult,
  TaskPhase,
  TaskPriority,
  TaskSeed,
} from '@/schemas/task'
import { TaskGenerationError, type TaskGenerationRequest } from '@/services/task-generation'

/**
 * Prototype generator with a concrete (non-durable) result type. It remains
 * available for isolated fixtures and tests; the production adapter returns a
 * durable handle instead.
 */
export interface PrototypeTaskGenerationService {
  generateTasks: (request: TaskGenerationRequest) => Promise<TaskGenerationResult>
}

function waitWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) {
    return signal?.aborted
      ? Promise.reject(new TaskGenerationError('cancelled', 'Task generation cancelled.'))
      : Promise.resolve()
  }
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new TaskGenerationError('cancelled', 'Task generation cancelled.'))
      return
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    function onAbort() {
      clearTimeout(timer)
      reject(new TaskGenerationError('cancelled', 'Task generation cancelled.'))
    }
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

function selectedTechnologyLabels(request: TaskGenerationRequest): string[] {
  const draft = request.project.techStackDraft
  if (!draft) {
    return []
  }
  return draft.selections
    .filter((selection) => selection.technologyId)
    .map((selection) => {
      const resolved = resolveTechnology(selection.technologyId, draft.customTechnologies)
      return resolved?.name ?? selection.technologyId ?? ''
    })
    .filter((label) => label.length > 0)
}

/**
 * R38.17 adaptive decomposition. The generator consumes only confirmed,
 * structured context — Feature Canvas hierarchy, committed PRD/AC criteria
 * (including rich blocks and scenario types), and resolved tech-stack
 * capabilities — and emits concrete tasks per responsibility slot. Slots are
 * signal-gated: no persistence in a static project, no API work without a
 * confirmed server/managed backend, no validation task without validation
 * criteria. This is a proportionate deterministic mock, not a semantic
 * engine: sparse input yields a smaller but still usable plan.
 */
const ACTION_VERBS = new Set([
  'add',
  'allow',
  'apply',
  'approve',
  'archive',
  'assign',
  'build',
  'calculate',
  'change',
  'choose',
  'collect',
  'configure',
  'connect',
  'control',
  'create',
  'delete',
  'display',
  'edit',
  'enable',
  'enter',
  'explore',
  'export',
  'filter',
  'find',
  'generate',
  'import',
  'include',
  'list',
  'manage',
  'open',
  'present',
  'provide',
  'record',
  'restore',
  'review',
  'save',
  'search',
  'select',
  'set',
  'show',
  'sign',
  'sort',
  'submit',
  'track',
  'update',
  'upload',
  'verify',
  'view',
])
const PARTICLES = new Set(['in', 'out', 'up', 'on', 'off', 'down', 'over'])

const DATA_SIGNAL =
  /\b(save|saved|store|stored|persist\w*|record\w*|restor\w*|appear\w*|history|progress|entr(?:y|ies)|database|storage|data)\b/i
const CALC_SIGNAL =
  /\b(calculat\w*|total|sum\b|summar\w*|budget|balance|average|limit\w*|spending|income|expense|overview|report\w*)\b/i
const VALIDATION_SIGNAL =
  /\b(valid\w*|must|required|greater than|at least|prevent\w*|reject\w*|invalid)\b/i
const LIST_SIGNAL =
  /\b(history|list|browse|showcase|gallery|catalog|dashboard|overview|report\w*|summar\w*|results?)\b/i
const EMPTY_SIGNAL = /\b(empty|no .{0,30} yet|nothing (is )?available|not yet)\b/i
const REPORT_SIGNAL =
  /\b(review|report|overview|summar\w*|history|view|show|display|compare|inspect)\b/i
const ENTRY_SIGNAL = /\b(record|add|create|enter|set|save)\b/i
const EXTERNAL_SIGNAL =
  /\b(api|external|service|sync|import|fetch|request|response|weather|forecast|conditions?|search|result|display|show|view|load)\b/i

function splitWords(title: string): string[] {
  return title.trim().split(/\s+/).filter(Boolean)
}

function lowerFirst(text: string): string {
  return text.length > 0 ? text[0]!.toLowerCase() + text.slice(1) : text
}

function firstWord(title: string): string {
  return (splitWords(title)[0] ?? '').toLowerCase().replace(/[^a-z-]/g, '')
}

/** Object phrase of a verb-phrase title: "Add transaction" -> "transaction". */
function objectPhrase(title: string): string {
  const parts = splitWords(title)
  if (parts.length >= 2 && ACTION_VERBS.has(firstWord(title))) {
    const rest = parts.slice(1)
    if (rest.length === 1 && PARTICLES.has(rest[0]!.toLowerCase())) {
      return `${parts[0]!.toLowerCase()}-${rest[0]!.toLowerCase()}`
    }
    return lowerFirst(rest.join(' ').replace(/^(a|an|the)\s+/i, ''))
  }
  return lowerFirst(title.trim())
}

function primaryFeatureTitle(feature: FeatureHierarchyNode): string {
  const trimmed = feature.title.trim()
  const lowered = lowerFirst(trimmed)
  if (/^(build|implement)\b/i.test(trimmed)) {
    return trimmed
  }
  // Never echo the feature title verbatim (R38.40 §8): turn the capability
  // into concrete implementation work instead.
  if (ACTION_VERBS.has(firstWord(trimmed))) {
    return `Implement ${objectPhrase(trimmed)}`
  }
  return `Build ${lowered} interface`
}

const SUBFEATURE_VERB_RULES: Array<{
  verbs: readonly string[]
  build: (object: string) => string
}> = [
  {
    verbs: ['enter', 'input', 'capture', 'provide', 'record'],
    build: (object) => `Build the ${object} input`,
  },
  {
    verbs: ['select', 'choose', 'pick', 'compare'],
    build: (object) => `Implement ${object} selection`,
  },
  { verbs: ['validate', 'check'], build: (object) => `Implement ${object} validation` },
  { verbs: ['submit', 'confirm', 'save'], build: (object) => `Implement ${object} submission` },
  { verbs: ['add', 'create'], build: (object) => `Implement ${object} creation` },
  {
    verbs: ['edit', 'update', 'manage', 'change', 'adjust', 'set', 'configure'],
    build: (object) => `Implement ${object} editing`,
  },
  { verbs: ['remove', 'delete'], build: (object) => `Implement ${object} removal` },
  {
    verbs: ['view', 'browse', 'review', 'show', 'display', 'open'],
    build: (object) => `Build the ${object} view`,
  },
  { verbs: ['filter', 'search'], build: (object) => `Implement ${object} filtering` },
  { verbs: ['calculate', 'compute'], build: (object) => `Implement ${object} calculation` },
  { verbs: ['summarize', 'group'], build: (object) => `Implement ${object} summary` },
  { verbs: ['export', 'download'], build: (object) => `Implement ${object} export` },
  {
    verbs: ['sync', 'load', 'restore', 'cache', 'apply'],
    build: (object) => `Implement ${object} synchronization`,
  },
  {
    verbs: ['notify', 'remind', 'rsvp', 'track', 'resolve'],
    build: (object) => `Implement ${object} handling`,
  },
]

const GENERIC_OBJECT_WORDS = new Set([
  'amount',
  'details',
  'information',
  'note',
  'text',
  'value',
  'data',
  'item',
  'record',
  'result',
  'list',
  'settings',
  'preferences',
  'description',
  'status',
  'content',
  'category',
  'date',
  'state',
])

function singularize(word: string): string {
  if (word.endsWith('ies') && word.length > 3) {
    return `${word.slice(0, -3)}y`
  }
  if (word.endsWith('ses') || word.endsWith('xes')) {
    return word.slice(0, -2)
  }
  if (word.endsWith('s') && !word.endsWith('ss')) {
    return word.slice(0, -1)
  }
  return word
}

/** Adds the feature noun when the subfeature object alone is too generic. */
function contextualObject(object: string, featureTitle: string): string {
  const head = object.split(' ')[0] ?? ''
  if (!GENERIC_OBJECT_WORDS.has(head)) {
    return object
  }
  const featureObject = singularize(objectPhrase(featureTitle))
  if (!featureObject || featureObject === object) {
    return object
  }
  return `${featureObject} ${object}`
}

function subfeatureObject(title: string): string {
  const parts = splitWords(title)
  const verb = firstWord(title)
  const remainder = ACTION_VERBS.has(verb) ? parts.slice(1).join(' ') : parts.join(' ')
  return lowerFirst(remainder.replace(/^(a|an|the)\s+/i, '').trim())
}

/** Concrete implementation title for a confirmed subfeature. */
function implementationTitleForSubfeature(subfeature: string, featureTitle: string): string {
  const verb = firstWord(subfeature)
  const object = subfeatureObject(subfeature)
  const rule = SUBFEATURE_VERB_RULES.find((candidate) => candidate.verbs.includes(verb))
  if (rule && object.length > 0) {
    return rule.build(contextualObject(object, featureTitle))
  }
  const fobj = objectPhrase(featureTitle)
  return `Implement ${object.length > 0 ? object : fobj} behaviour`
}

function criterionText(criterion: AcceptanceCriterion): string {
  return [
    criterion.title,
    criterion.statement ?? '',
    criterion.givenText,
    criterion.whenText,
    criterion.thenText,
  ].join(' ')
}

function criteriaSentence(criteria: readonly AcceptanceCriterion[]): string {
  return criteria.length > 0
    ? ` Confirmed criteria: ${criteria.map((criterion) => criterion.title).join('; ')}.`
    : ''
}

function verificationFor(criteria: readonly AcceptanceCriterion[], fallback: string): string[] {
  return criteria.length > 0
    ? criteria.map((criterion) => `Verify ${lowerFirst(criterion.title)}: ${criterion.thenText}`)
    : [fallback]
}

/** Plain-language lines from rich AC blocks (R38.15), never code/mermaid source. */
function richScopeLines(criteria: readonly AcceptanceCriterion[]): string[] {
  const lines: string[] = []
  const push = (text: string) => {
    const trimmed = text.trim()
    if (trimmed.length > 0 && !lines.includes(trimmed)) {
      lines.push(trimmed)
    }
  }
  const walk = (items: readonly AcListItem[]): void => {
    for (const item of items) {
      push(item.text)
      walk(item.children)
    }
  }
  for (const criterion of criteria) {
    for (const block of criterion.details ?? []) {
      if (block.kind === 'paragraph') {
        push(block.text)
      } else if (block.kind === 'list') {
        walk(block.items)
      }
    }
  }
  return lines.slice(0, 6)
}

function devicePersistenceLabel(persistence: ConfirmedPersistence): string {
  switch (persistence.kind) {
    case 'browser-local-storage':
      return 'local storage'
    case 'browser-indexeddb':
      return 'IndexedDB'
    case 'native-local-database':
      return 'on-device database'
    case 'relational':
      return 'relational database'
    case 'document':
      return 'document database'
  }
}

function priorityForFeature(
  featurePriority: FeatureHierarchyNode['priority'],
  role: 'primary' | 'mandatory' | 'supporting',
): TaskPriority {
  if (role === 'primary') {
    return featurePriority === 'must-have'
      ? 'high'
      : featurePriority === 'optional'
        ? 'low'
        : 'medium'
  }
  if (role === 'mandatory') {
    // Validation, persistence, access, API, and integration-connect work is
    // never classified as supporting merely because it is not the headline UI
    // action (R38.17 §19).
    if (featurePriority === 'optional') {
      return 'medium'
    }
    return featurePriority === 'must-have' ? 'high' : 'medium'
  }
  return featurePriority === 'optional' ? 'low' : 'medium'
}

function uniqueIds(ids: readonly (string | undefined)[]): string[] {
  return [...new Set(ids.filter((id): id is string => Boolean(id)))]
}

export function createMockTaskGenerationService(): PrototypeTaskGenerationService {
  return {
    async generateTasks(request: TaskGenerationRequest) {
      if (
        request.projectId !== request.project.id ||
        request.workspace.projectId !== request.project.id ||
        request.sourceAcRevision !== request.workspace.revision
      ) {
        throw new TaskGenerationError(
          'validation',
          'Task generation input no longer matches the active project or AC artifact.',
        )
      }
      if (!request.project.prdWorkspaceState) {
        throw new TaskGenerationError(
          'validation',
          'A confirmed Spec is required before task generation.',
        )
      }
      if (request.project.taskGenerationResult) {
        throw new TaskGenerationError(
          'existing-artifact',
          'A task artifact already exists for this project.',
        )
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        throw new TaskGenerationError(
          'offline',
          'Connection interrupted. Planning artifacts are preserved.',
        )
      }

      await waitWithAbort(request.delayMs ?? 900, request.signal)
      if (request.signal?.aborted) {
        throw new TaskGenerationError('cancelled', 'Task generation cancelled.')
      }
      if (request.simulateOutcome === 'failed' || request.simulateOutcome === 'offline') {
        throw new TaskGenerationError('failed', 'Task generation could not complete.')
      }
      if (request.simulateOutcome === 'insufficient-usage') {
        const isFree = (request.project.techStackDraft?.stackRevision ?? '').length > 0
        throw new TaskGenerationError(
          'insufficient-usage',
          'AI usage is unavailable for this operation. Manual planning content is preserved.',
          isFree,
        )
      }

      const capabilities = resolveConfirmedCapabilities(request.project)
      // Sparse/unconfirmed stacks keep the client foundation (success-first);
      // a fully confirmed non-client stack does not get invented UI shell work.
      const hasConfirmedClientSurface =
        capabilities.clientRendering ||
        resolveConfirmedTechnologySelections(request.project).length === 0
      const wantsApiOperations =
        capabilities.serverApplication || capabilities.managedBackend !== null
      const serverPersistence = capabilities.persistence.filter(
        (persistence) => persistence.scope === 'server',
      )
      // R38.36 — committed Design consumption. Screens resolve only through
      // their existing feature relationships on the committed artifact; when
      // no Design is committed (non-UI or legacy), generation is unchanged.
      const committedDesign = request.project.designGenerationResult
      const designArtifact =
        committedDesign && committedDesign.screens.length > 0 ? committedDesign : undefined
      const designVersionId = designArtifact?.versionId
      const screensForNodeIds = (nodeIds: readonly string[]): DesignScreen[] => {
        if (!designArtifact) return []
        const wanted = new Set(nodeIds)
        return designArtifact.screens.filter((screen) =>
          screen.featureIds.some((id) => wanted.has(id)),
        )
      }
      const designReferencesFor = (
        nodeIds: readonly string[],
        relationship: NonNullable<TaskDesignReference['relationship']>,
      ): TaskDesignReference[] | undefined => {
        if (!designVersionId) return undefined
        const matched = screensForNodeIds(nodeIds)
        if (matched.length === 0) return undefined
        return matched.map((screen) => ({
          designVersionId,
          screenId: screen.id,
          relationship,
        }))
      }
      const designScopeLinesFor = (nodeIds: readonly string[]): string[] =>
        screensForNodeIds(nodeIds).map(
          (screen) =>
            `Implement the approved ${screen.name} interface using the committed HTML design reference and the resolved design tokens; preserve its layout, palette, and typography instead of redesigning it.`,
        )
      const designObjectiveFor = (nodeIds: readonly string[]): string | undefined => {
        const matched = screensForNodeIds(nodeIds)
        if (matched.length === 0) return undefined
        return `Implement the approved ${matched.map((screen) => screen.name).join(' and ')} interface using the committed HTML design reference and resolved design tokens`
      }

      const tech = selectedTechnologyLabels(request)
      const techContext = tech.length > 0 ? ` Use ${tech.join(', ')} as selected.` : ''

      const nodes = request.project.featureCanvasState?.nodes ?? []
      const nodeById = new Map(nodes.map((node) => [node.id, node]))
      const moduleOf = (feature: FeatureHierarchyNode): FeatureHierarchyNode | undefined => {
        let parentId = feature.parentId
        while (parentId) {
          const parent = nodeById.get(parentId)
          if (!parent) {
            return undefined
          }
          if (parent.kind === 'module') {
            return parent
          }
          parentId = parent.parentId
        }
        return undefined
      }
      const features = nodes
        .filter((node) => node.kind === 'feature')
        .sort((a, b) => {
          const moduleOrder =
            (moduleOf(a)?.order ?? Number.MAX_SAFE_INTEGER) -
            (moduleOf(b)?.order ?? Number.MAX_SAFE_INTEGER)
          return moduleOrder !== 0 ? moduleOrder : a.order - b.order
        })
      const subfeaturesOf = (featureId: string): FeatureHierarchyNode[] =>
        nodes
          .filter((node) => node.kind === 'subfeature' && node.parentId === featureId)
          .sort((a, b) => a.order - b.order)
      const criteriaOfFeature = (featureId: string): AcceptanceCriterion[] =>
        request.workspace.criteria.filter((criterion) => criterion.featureId === featureId)

      // --- Adaptive phases: foundation, one per owning module (canvas order),
      // then integration & verification. Empty phases are pruned at the end.
      interface PhaseDraft {
        key: string
        title: string
        description: string
      }
      const phaseDrafts: PhaseDraft[] = [
        {
          key: 'foundation',
          title: 'Foundation',
          description: `Initialize ${request.project.name} and prepare its confirmed shared foundation.`,
        },
      ]
      const modulePhaseKey = new Map<string, string>()
      for (const feature of features) {
        const module = moduleOf(feature)
        if (module && !modulePhaseKey.has(module.id)) {
          const key = `module:${module.id}`
          modulePhaseKey.set(module.id, key)
          phaseDrafts.push({
            key,
            title: module.title,
            description:
              module.description.trim() ||
              `Implement the confirmed ${lowerFirst(module.title)} capabilities.`,
          })
        }
      }
      if (features.some((feature) => !moduleOf(feature))) {
        phaseDrafts.push({
          key: 'features',
          title: 'Product features',
          description: 'Implement the confirmed product features.',
        })
      }
      phaseDrafts.push({
        key: 'verification',
        title: 'Integration & Verification',
        description:
          'Verify the implementation against the confirmed acceptance criteria and cross-feature integration.',
      })
      let phases: TaskPhase[] = phaseDrafts.map((draft, index) => ({
        id: `phase-${index + 1}`,
        order: index + 1,
        title: draft.title,
        description: draft.description,
      }))
      const phaseIdForKey = new Map(
        phaseDrafts.map((draft, index) => [draft.key, phases[index]!.id]),
      )
      const foundationPhaseId = phaseIdForKey.get('foundation')!
      const verificationPhaseId = phaseIdForKey.get('verification')!
      const phaseIdForFeature = (feature: FeatureHierarchyNode): string => {
        const module = moduleOf(feature)
        return (module ? phaseIdForKey.get(`module:${module.id}`) : phaseIdForKey.get('features'))!
      }

      const tasks: TaskSeed[] = []
      let counter = 1
      const add = (task: Omit<TaskSeed, 'id' | 'displayId' | 'status'>): string => {
        const id = `task_${String(counter).padStart(2, '0')}`
        const displayId = `T-${String(counter).padStart(3, '0')}`
        counter += 1
        tasks.push({ ...task, id, displayId, status: 'To do' })
        return id
      }
      const refsFor = (criteria: readonly AcceptanceCriterion[]) => ({
        // Canonical identity only: task references resolve against
        // `AcceptanceCriterion.id`; the display id is presentation-only and
        // may be renumbered by the AC document.
        sourceCriterionIds: [...new Set(criteria.map((criterion) => criterion.id))],
        sourceRequirementIds: [
          ...new Set(criteria.flatMap((criterion) => criterion.sourceRequirementIds)),
        ],
      })

      // --- Foundation (project-level ownership, R38.17 §14) ---
      const initId = add({
        title: `Initialize ${request.project.name} application`,
        description: `Establish the project structure and baseline configuration for ${request.project.name}.${techContext}`,
        priority: 'medium',
        groupId: 'foundation',
        phaseId: foundationPhaseId,
        featureIds: [],
        subfeatureIds: [],
        sourceRequirementIds: [],
        sourceCriterionIds: [],
        prerequisiteTaskIds: [],
        implementationScope: [
          'Create the confirmed application structure and baseline configuration.',
          'Configure required routing and development tooling for the selected stack.',
        ],
        verificationRequirements: [
          'Verify the initialized application starts with the confirmed configuration.',
        ],
      })
      // R38.36 §8: with a committed Design Direction the foundation task
      // configures the actual resolved values instead of generic styling.
      const designDirection = designArtifact?.designDirection
      const designFoundationScope: string[] | undefined = designDirection
        ? [
            ...(designDirection.typography.primary
              ? [
                  `Apply the resolved typography (${designDirection.typography.primary}${designDirection.typography.fallback ? `; fallback ${designDirection.typography.fallback}` : ''}).`,
                ]
              : []),
            ...(designDirection.colorPalette.primary || designDirection.colorPalette.background
              ? [
                  `Apply the resolved color palette (${[
                    designDirection.colorPalette.primary
                      ? `primary ${designDirection.colorPalette.primary}`
                      : '',
                    designDirection.colorPalette.background
                      ? `background ${designDirection.colorPalette.background}`
                      : '',
                    designDirection.colorPalette.surface
                      ? `surface ${designDirection.colorPalette.surface}`
                      : '',
                  ]
                    .filter(Boolean)
                    .join(', ')}).`,
                ]
              : []),
            ...(Object.entries(designDirection.tokens).length > 0
              ? [
                  `Configure the resolved design tokens (${Object.entries(designDirection.tokens)
                    .slice(0, 4)
                    .map(([key, value]) => `${key}: ${value}`)
                    .join(', ')}).`,
                ]
              : []),
            `Use the ${designDirection.designSystemPreset} design-system preset as the approved visual basis.`,
            'Prepare reusable interface primitives used by product features from the approved screens and tokens.',
          ]
        : undefined
      const designId = hasConfirmedClientSurface
        ? add({
            title: 'Set up shared design system',
            description: designDirection
              ? 'Prepare the shared visual foundation from the committed Design Direction so product features implement the approved screens instead of inventing new styling.'
              : 'Prepare the shared visual foundation and reusable interface primitives.',
            priority: 'medium',
            groupId: 'foundation',
            phaseId: foundationPhaseId,
            featureIds: [],
            subfeatureIds: [],
            sourceRequirementIds: [],
            sourceCriterionIds: [],
            prerequisiteTaskIds: [initId],
            implementationScope: designFoundationScope ?? [
              'Configure shared typography, design tokens, and base styling.',
              'Prepare reusable interface primitives used by product features.',
            ],
            verificationRequirements: [
              'Verify shared styles and primitives render consistently across the application shell.',
            ],
          })
        : undefined

      const dataTaskIds: string[] = []
      for (const persistence of capabilities.persistence) {
        const serverScope = persistence.scope === 'server'
        const displayName =
          persistence.technology?.technologyName ?? devicePersistenceLabel(persistence)
        dataTaskIds.push(
          add({
            title: serverScope
              ? 'Create project data models'
              : `Prepare ${devicePersistenceLabel(persistence)} persistence`,
            description: serverScope
              ? `Define the ${displayName} data structures, relationships, migrations, and serialization contracts needed by the confirmed Spec and acceptance criteria.`
              : `Prepare ${displayName} persistence for confirmed project data. Basis: ${persistence.basis.slice(0, 160)}`,
            priority: 'high',
            groupId: 'core-services',
            phaseId: foundationPhaseId,
            featureIds: [],
            subfeatureIds: [],
            sourceRequirementIds: [],
            sourceCriterionIds: [],
            prerequisiteTaskIds: [initId],
            implementationScope: serverScope
              ? [
                  'Define data models and relationships for the confirmed capabilities.',
                  'Configure migrations and serialization/storage contracts.',
                ]
              : [
                  'Define storage keys and the serialization format for project data.',
                  'Load persisted data on startup and save confirmed changes.',
                ],
            verificationRequirements: [
              serverScope
                ? 'Verify the data models match the confirmed requirements and criteria data needs.'
                : 'Verify confirmed data survives a reload or restart on the device.',
            ],
          }),
        )
      }

      const accessId = capabilities.authentication
        ? add({
            title: 'Configure access and isolation',
            description: 'Establish the planned boundary between users and their project data.',
            priority: 'high',
            groupId: 'core-services',
            phaseId: foundationPhaseId,
            featureIds: [],
            subfeatureIds: [],
            sourceRequirementIds: [],
            sourceCriterionIds: [],
            prerequisiteTaskIds: [initId],
            implementationScope: [
              'Configure the confirmed authentication boundary.',
              'Isolate each user account from other users’ data.',
            ],
            verificationRequirements: [
              'Verify users can only access data confirmed for their own account.',
            ],
          })
        : undefined

      const apiFoundationId = capabilities.serverApplication
        ? add({
            title: 'Prepare API routing and error handling',
            description: `Configure the confirmed API routing, request validation boundaries, and consistent error responses.${techContext}`,
            priority: 'medium',
            groupId: 'core-services',
            phaseId: foundationPhaseId,
            featureIds: [],
            subfeatureIds: [],
            sourceRequirementIds: [],
            sourceCriterionIds: [],
            prerequisiteTaskIds: uniqueIds([initId, ...dataTaskIds]),
            implementationScope: [
              'Configure API routing for the confirmed server application.',
              'Apply a consistent request/response and error format.',
            ],
            verificationRequirements: [
              'Verify API operations respond with the confirmed contracts and error format.',
            ],
          })
        : undefined

      const shellId = hasConfirmedClientSurface
        ? add({
            title: 'Build application shell',
            description: 'Compose the navigation and workspace shell that hosts product features.',
            priority: 'medium',
            groupId: 'core-services',
            phaseId: foundationPhaseId,
            featureIds: [],
            subfeatureIds: [],
            sourceRequirementIds: [],
            sourceCriterionIds: [],
            prerequisiteTaskIds: uniqueIds([designId ?? initId, apiFoundationId]),
            implementationScope: [
              'Compose the shared navigation and layout shell.',
              'Configure required routing between product features.',
              ...(designArtifact
                ? ['Compose the shell to match the approved screens and their resolved tokens.']
                : []),
            ],
            verificationRequirements: [
              'Verify navigation reaches every confirmed product feature.',
            ],
          })
        : undefined

      const foundationPrerequisites = uniqueIds([
        shellId ?? designId ?? initId,
        accessId,
        apiFoundationId,
        ...dataTaskIds,
      ])

      // --- Per-feature adaptive decomposition ---
      const verificationPrerequisites: string[] = []
      let earlierEntryTerminalId: string | undefined

      for (const feature of features) {
        const phaseId = phaseIdForFeature(feature)
        const criteria = criteriaOfFeature(feature.id)
        const refs = refsFor(criteria)
        const subs = subfeaturesOf(feature.id)
        const subfeatureIds = subs.map((subfeature) => subfeature.id)
        const fobj = objectPhrase(feature.title)
        const featureText = `${feature.title} ${feature.description} ${criteria
          .map(criterionText)
          .join(' ')}`
        const seenTitles = new Set<string>()
        const claimTitle = (title: string): boolean => {
          const key = title.toLowerCase()
          if (seenTitles.has(key)) {
            return false
          }
          seenTitles.add(key)
          return true
        }
        const crossFeaturePrerequisites =
          REPORT_SIGNAL.test(feature.title) && earlierEntryTerminalId
            ? [earlierEntryTerminalId]
            : []

        const uiTaskIds: string[] = []
        if (subs.length > 0) {
          for (const subfeature of subs) {
            const title = implementationTitleForSubfeature(subfeature.title, feature.title)
            if (title.toLowerCase() === feature.title.toLowerCase() || !claimTitle(title)) {
              continue
            }
            const subDescription = subfeature.description.trim()
            const subDesignRefs = designReferencesFor([subfeature.id], 'implements')
            const id = add({
              title,
              description: `${subDescription || designObjectiveFor([subfeature.id]) || `Deliver the confirmed ${lowerFirst(subfeature.title)} behaviour for ${feature.title}.`}.${criteriaSentence(criteria)}`,
              priority: priorityForFeature(feature.priority, 'primary'),
              groupId: 'product-features',
              phaseId,
              featureIds: [feature.id],
              subfeatureIds: [subfeature.id],
              sourceRequirementIds: refs.sourceRequirementIds,
              sourceCriterionIds: refs.sourceCriterionIds,
              ...(subDesignRefs ? { designReferences: subDesignRefs } : {}),
              prerequisiteTaskIds: uniqueIds([
                ...foundationPrerequisites,
                ...crossFeaturePrerequisites,
              ]),
              implementationScope: uniqueIds([
                subDescription
                  ? `Cover confirmed scope: ${subDescription}`
                  : `Deliver ${lowerFirst(subfeature.title)} as part of ${feature.title}.`,
                `Implement the ${lowerFirst(subfeature.title)} behaviour within ${feature.title}.`,
                ...designScopeLinesFor([subfeature.id]),
                ...richScopeLines(criteria),
              ]),
              verificationRequirements: verificationFor(
                criteria,
                `Verify ${lowerFirst(subfeature.title)} against the confirmed ${feature.title} scope.`,
              ),
            })
            uiTaskIds.push(id)
          }
        }
        if (uiTaskIds.length === 0) {
          const title = primaryFeatureTitle(feature)
          if (claimTitle(title)) {
            const featureDescription = feature.description.trim()
            const featureDesignRefs = designReferencesFor([feature.id], 'implements')
            const id = add({
              title,
              description: `${featureDescription || designObjectiveFor([feature.id]) || `Build the ${fobj} interface for ${request.project.name}`}.${criteriaSentence(criteria)}${techContext}`,
              priority: priorityForFeature(feature.priority, 'primary'),
              groupId: 'product-features',
              phaseId,
              featureIds: [feature.id],
              subfeatureIds: [],
              sourceRequirementIds: refs.sourceRequirementIds,
              sourceCriterionIds: refs.sourceCriterionIds,
              ...(featureDesignRefs ? { designReferences: featureDesignRefs } : {}),
              prerequisiteTaskIds: uniqueIds([
                ...foundationPrerequisites,
                ...crossFeaturePrerequisites,
              ]),
              implementationScope: [
                featureDescription
                  ? `Cover confirmed scope: ${featureDescription}`
                  : `Build the confirmed ${fobj} behaviour for ${request.project.name}.`,
                ...designScopeLinesFor([feature.id]),
                ...richScopeLines(criteria),
              ],
              verificationRequirements: verificationFor(
                criteria,
                `Verify ${feature.title} against the confirmed feature scope.`,
              ),
            })
            uiTaskIds.push(id)
          }
        }

        const slotIds: string[] = []
        const stateIds: string[] = []

        const validationCriteria = criteria.filter(
          (criterion) =>
            criterion.scenarioType === 'validation' ||
            criterion.criterionKind === 'rule' ||
            VALIDATION_SIGNAL.test(criterionText(criterion)),
        )
        let validationId: string | undefined
        if (validationCriteria.length > 0 && claimTitle(`Implement ${fobj} validation`)) {
          validationId = add({
            title: `Implement ${fobj} validation`,
            description: `Ensure ${fobj} input follows the confirmed rules before the save operation proceeds.${criteriaSentence(validationCriteria)}`,
            priority: priorityForFeature(feature.priority, 'mandatory'),
            groupId: 'product-features',
            phaseId,
            featureIds: [feature.id],
            subfeatureIds: [...subfeatureIds],
            sourceRequirementIds: refs.sourceRequirementIds,
            sourceCriterionIds: refs.sourceCriterionIds,
            prerequisiteTaskIds: [...uiTaskIds],
            implementationScope: [
              ...validationCriteria.map((criterion) => `${criterion.title}: ${criterion.thenText}`),
              ...richScopeLines(validationCriteria),
            ],
            verificationRequirements: verificationFor(
              validationCriteria,
              `Verify ${fobj} input is rejected when confirmed rules are violated and accepted when satisfied.`,
            ),
          })
          slotIds.push(validationId)
        }

        const accessCriteria = criteria.filter(
          (criterion) => criterion.scenarioType === 'access-control',
        )
        let accessRuleId: string | undefined
        if (accessCriteria.length > 0 && claimTitle(`Apply access rules to ${fobj}`)) {
          accessRuleId = add({
            title: `Apply access rules to ${fobj}`,
            description: `Enforce the confirmed access rules for ${fobj}.${criteriaSentence(accessCriteria)}`,
            priority: 'high',
            groupId: 'product-features',
            phaseId,
            featureIds: [feature.id],
            subfeatureIds: [...subfeatureIds],
            sourceRequirementIds: refs.sourceRequirementIds,
            sourceCriterionIds: refs.sourceCriterionIds,
            prerequisiteTaskIds: [...uiTaskIds],
            implementationScope: accessCriteria.map(
              (criterion) => `${criterion.title}: ${criterion.thenText}`,
            ),
            verificationRequirements: verificationFor(
              accessCriteria,
              `Verify only confirmed users can access ${fobj}.`,
            ),
          })
          slotIds.push(accessRuleId)
        }

        let apiId: string | undefined
        if (
          wantsApiOperations &&
          DATA_SIGNAL.test(featureText) &&
          claimTitle(`Implement ${fobj} API operations`)
        ) {
          apiId = add({
            title: `Implement ${fobj} API operations`,
            description: `Implement the confirmed ${fobj} operations behind the application API.${criteriaSentence(criteria)}${techContext}`,
            priority: priorityForFeature(feature.priority, 'mandatory'),
            groupId: 'product-features',
            phaseId,
            featureIds: [feature.id],
            subfeatureIds: [...subfeatureIds],
            sourceRequirementIds: refs.sourceRequirementIds,
            sourceCriterionIds: refs.sourceCriterionIds,
            prerequisiteTaskIds: uniqueIds([
              ...(validationId ? [validationId] : uiTaskIds),
              ...dataTaskIds,
            ]),
            implementationScope: [
              `Define the confirmed ${fobj} operations and request/response contracts.`,
              ...criteria.map((criterion) => `${criterion.title}: ${criterion.thenText}`),
            ],
            verificationRequirements: verificationFor(
              criteria,
              `Verify ${fobj} API operations satisfy the confirmed criteria.`,
            ),
          })
          slotIds.push(apiId)
        }

        const persistenceLabelText = capabilities.persistence
          .map((persistence) =>
            persistence.scope === 'server'
              ? (persistence.technology?.technologyName ?? devicePersistenceLabel(persistence))
              : devicePersistenceLabel(persistence),
          )
          .join(' and ')
        const persistenceTitle =
          wantsApiOperations && serverPersistence.length > 0
            ? `Connect ${fobj} interface to persisted data`
            : `Connect ${fobj} to ${persistenceLabelText}`
        let persistenceId: string | undefined
        if (
          capabilities.persistence.length > 0 &&
          DATA_SIGNAL.test(featureText) &&
          claimTitle(persistenceTitle)
        ) {
          persistenceId = add({
            title: persistenceTitle,
            description: `Connect ${fobj} to the confirmed persistence (${persistenceLabelText}) so confirmed data is saved and restored.${criteriaSentence(criteria)}`,
            priority: priorityForFeature(feature.priority, 'mandatory'),
            groupId: 'product-features',
            phaseId,
            featureIds: [feature.id],
            subfeatureIds: [...subfeatureIds],
            sourceRequirementIds: refs.sourceRequirementIds,
            sourceCriterionIds: refs.sourceCriterionIds,
            prerequisiteTaskIds: uniqueIds([
              ...(apiId ? [apiId] : validationId ? [validationId] : uiTaskIds),
              ...dataTaskIds,
            ]),
            implementationScope: [
              `Persist ${fobj} data using ${persistenceLabelText}.`,
              ...criteria
                .filter((criterion) => DATA_SIGNAL.test(criterionText(criterion)))
                .map((criterion) => `${criterion.title}: ${criterion.thenText}`),
            ],
            verificationRequirements: verificationFor(
              criteria,
              `Verify ${fobj} data is saved and restored through ${persistenceLabelText}.`,
            ),
          })
          slotIds.push(persistenceId)
        }

        const calculationCriteria = criteria.filter((criterion) =>
          CALC_SIGNAL.test(criterionText(criterion)),
        )
        let logicId: string | undefined
        if (
          (CALC_SIGNAL.test(`${feature.title} ${feature.description}`) ||
            calculationCriteria.length > 0) &&
          claimTitle(`Implement ${fobj} calculations`)
        ) {
          logicId = add({
            title: `Implement ${fobj} calculations`,
            description: `Implement the confirmed calculation and business rules for ${fobj}.${criteriaSentence(
              calculationCriteria.length > 0 ? calculationCriteria : criteria,
            )}`,
            priority: priorityForFeature(feature.priority, 'supporting'),
            groupId: 'product-features',
            phaseId,
            featureIds: [feature.id],
            subfeatureIds: [...subfeatureIds],
            sourceRequirementIds: refs.sourceRequirementIds,
            sourceCriterionIds: refs.sourceCriterionIds,
            prerequisiteTaskIds: uniqueIds([persistenceId ?? apiId ?? validationId, ...uiTaskIds]),
            implementationScope: [
              `Apply the confirmed rules and calculations for ${fobj}.`,
              ...(calculationCriteria.length > 0
                ? calculationCriteria.map(
                    (criterion) => `${criterion.title}: ${criterion.thenText}`,
                  )
                : []),
              ...richScopeLines(calculationCriteria),
            ],
            verificationRequirements: verificationFor(
              calculationCriteria.length > 0 ? calculationCriteria : criteria,
              `Verify ${fobj} calculations against the confirmed rules.`,
            ),
          })
          slotIds.push(logicId)
        }

        let externalId: string | undefined
        if (
          capabilities.integrations.length > 0 &&
          EXTERNAL_SIGNAL.test(featureText) &&
          claimTitle(
            `Connect ${fobj} to ${capabilities.integrations
              .map((integration) => integration.technologyName)
              .join(' and ')}`,
          )
        ) {
          const integrationNames = capabilities.integrations
            .map((integration) => integration.technologyName)
            .join(' and ')
          externalId = add({
            title: `Connect ${fobj} to ${integrationNames}`,
            description: `Connect ${fobj} to the confirmed external service (${integrationNames}) and handle its response states.${criteriaSentence(criteria)}`,
            priority: priorityForFeature(feature.priority, 'mandatory'),
            groupId: 'product-features',
            phaseId,
            featureIds: [feature.id],
            subfeatureIds: [...subfeatureIds],
            sourceRequirementIds: refs.sourceRequirementIds,
            sourceCriterionIds: refs.sourceCriterionIds,
            prerequisiteTaskIds: [...uiTaskIds],
            implementationScope: [
              `Call ${integrationNames} for confirmed ${fobj} data.`,
              ...criteria.map((criterion) => `${criterion.title}: ${criterion.thenText}`),
            ],
            verificationRequirements: verificationFor(
              criteria,
              `Verify ${fobj} reflects ${integrationNames} responses, including failure states.`,
            ),
          })
          slotIds.push(externalId)
        }

        const errorCriteria = criteria.filter(
          (criterion) => criterion.scenarioType === 'error-handling',
        )
        if (errorCriteria.length > 0 && claimTitle(`Handle ${fobj} error and recovery states`)) {
          const errorDesignRefs = designReferencesFor([feature.id], 'supports')
          const id = add({
            title: `Handle ${fobj} error and recovery states`,
            description: `Handle confirmed ${fobj} failure states with clear recovery feedback.${criteriaSentence(errorCriteria)}`,
            priority: priorityForFeature(feature.priority, 'supporting'),
            groupId: 'product-features',
            phaseId,
            featureIds: [feature.id],
            subfeatureIds: [...subfeatureIds],
            sourceRequirementIds: refs.sourceRequirementIds,
            sourceCriterionIds: refs.sourceCriterionIds,
            ...(errorDesignRefs ? { designReferences: errorDesignRefs } : {}),
            prerequisiteTaskIds: [...uiTaskIds],
            implementationScope: errorCriteria.map(
              (criterion) => `${criterion.title}: ${criterion.thenText}`,
            ),
            verificationRequirements: verificationFor(
              errorCriteria,
              `Verify ${fobj} failures show recovery feedback without losing confirmed input.`,
            ),
          })
          stateIds.push(id)
        }

        const emptyCriteria = criteria.filter((criterion) =>
          EMPTY_SIGNAL.test(criterionText(criterion)),
        )
        if (
          (LIST_SIGNAL.test(feature.title) || emptyCriteria.length > 0) &&
          claimTitle(`Handle an empty ${fobj} state`)
        ) {
          const emptyDesignRefs = designReferencesFor([feature.id], 'supports')
          const id = add({
            title: `Handle an empty ${fobj} state`,
            description: `Show a clear empty state when no ${fobj} data is available yet.${criteriaSentence(emptyCriteria)}`,
            priority: priorityForFeature(feature.priority, 'supporting'),
            groupId: 'product-features',
            phaseId,
            featureIds: [feature.id],
            subfeatureIds: [...subfeatureIds],
            sourceRequirementIds: refs.sourceRequirementIds,
            sourceCriterionIds: refs.sourceCriterionIds,
            ...(emptyDesignRefs ? { designReferences: emptyDesignRefs } : {}),
            prerequisiteTaskIds: [...uiTaskIds],
            implementationScope: [
              `Display an empty ${fobj} state with the confirmed next action.`,
              ...emptyCriteria.map((criterion) => `${criterion.title}: ${criterion.thenText}`),
            ],
            verificationRequirements: verificationFor(
              emptyCriteria,
              `Verify the empty ${fobj} state appears when no data is available.`,
            ),
          })
          stateIds.push(id)
        }

        let integrationId: string | undefined
        if (subs.length >= 2 && claimTitle(`Integrate ${fobj} workflow`)) {
          integrationId = add({
            title: `Integrate ${fobj} workflow`,
            description: `Combine the confirmed ${fobj} steps (${subs.map((subfeature) => lowerFirst(subfeature.title)).join('; ')}) into one complete workflow.${criteriaSentence(criteria)}`,
            priority: priorityForFeature(feature.priority, 'supporting'),
            groupId: 'product-features',
            phaseId,
            featureIds: [feature.id],
            subfeatureIds: [...subfeatureIds],
            sourceRequirementIds: refs.sourceRequirementIds,
            sourceCriterionIds: refs.sourceCriterionIds,
            prerequisiteTaskIds: uniqueIds([
              ...uiTaskIds,
              validationId,
              accessRuleId,
              apiId,
              persistenceId,
              logicId,
              externalId,
            ]),
            implementationScope: subs.map(
              (subfeature) => `Include confirmed step: ${subfeature.title}.`,
            ),
            verificationRequirements: verificationFor(
              criteria,
              `Verify the integrated ${fobj} workflow satisfies the confirmed criteria end to end.`,
            ),
          })
        }

        const terminalId =
          integrationId ??
          logicId ??
          persistenceId ??
          apiId ??
          externalId ??
          validationId ??
          accessRuleId ??
          slotIds.at(-1) ??
          uiTaskIds.at(-1)
        if (terminalId) {
          verificationPrerequisites.push(terminalId, ...stateIds)
        }
        if (ENTRY_SIGNAL.test(feature.title) && terminalId) {
          earlierEntryTerminalId = terminalId
        }
      }

      // --- Project-level verification (single shared task, R38.17 §8G) ---
      const allCriteria = request.workspace.criteria
      const allRefs = refsFor(allCriteria)
      const verificationDesignRefs =
        designArtifact && designVersionId
          ? designArtifact.screens.map((screen) => ({
              designVersionId,
              screenId: screen.id,
              relationship: 'verifies' as const,
            }))
          : undefined
      add({
        title: 'Verify acceptance criteria',
        description:
          allCriteria.length > 0
            ? `Check that the planned implementation satisfies the ${allCriteria.length} accepted criteria and integrates across features.`
            : 'Check that the planned implementation satisfies the confirmed feature scope.',
        priority: 'medium',
        groupId: 'verification',
        phaseId: verificationPhaseId,
        featureIds: [],
        subfeatureIds: [],
        sourceRequirementIds: allRefs.sourceRequirementIds,
        sourceCriterionIds: allRefs.sourceCriterionIds,
        ...(verificationDesignRefs ? { designReferences: verificationDesignRefs } : {}),
        prerequisiteTaskIds: uniqueIds(
          verificationPrerequisites.length > 0
            ? verificationPrerequisites
            : foundationPrerequisites,
        ),
        implementationScope: [
          'Verify each feature against its confirmed acceptance criteria.',
          'Check cross-feature integration and confirmed calculations.',
          ...(designArtifact
            ? [
                'Verify implemented interfaces against the approved Design screens and the resolved design tokens.',
              ]
            : []),
        ],
        verificationRequirements: verificationFor(
          allCriteria,
          'Verify the planned implementation satisfies the confirmed feature scope.',
        ),
      })

      // Normalize phase against prerequisites (R38.17 §25): a task never sits
      // in an earlier phase than a prerequisite it depends on. Tasks are
      // created in dependency order, so one forward pass suffices.
      const taskById = new Map(tasks.map((task) => [task.id, task]))
      const phaseOrderById = new Map(phases.map((phase) => [phase.id, phase.order]))
      for (const task of tasks) {
        if (!task.phaseId || task.phaseId === verificationPhaseId) {
          continue
        }
        let requiredOrder = phaseOrderById.get(task.phaseId) ?? 1
        for (const prerequisiteId of task.prerequisiteTaskIds) {
          const prerequisitePhase = taskById.get(prerequisiteId)?.phaseId
          if (prerequisitePhase && prerequisitePhase !== verificationPhaseId) {
            requiredOrder = Math.max(requiredOrder, phaseOrderById.get(prerequisitePhase) ?? 1)
          }
        }
        const requiredPhase = phases.find((phase) => phase.order === requiredOrder)
        if (requiredPhase) {
          task.phaseId = requiredPhase.id
        }
      }

      // Prune empty phases and renumber retained phases densely.
      const usedPhaseIds = new Set(tasks.map((task) => task.phaseId).filter(Boolean))
      const retainedPhases = phases.filter((phase) => usedPhaseIds.has(phase.id))
      const remappedPhaseIds = new Map<string, string>()
      phases = retainedPhases.map((phase, index) => {
        const id = `phase-${index + 1}`
        remappedPhaseIds.set(phase.id, id)
        return { ...phase, id, order: index + 1 }
      })
      for (const task of tasks) {
        if (task.phaseId) {
          task.phaseId = remappedPhaseIds.get(task.phaseId) ?? task.phaseId
        }
      }

      // Canonical traceability: product work always names valid features and
      // the subfeatures that carry the requirement when the feature has them.
      const traceabilityIssues: string[] = []
      for (const task of tasks) {
        if (task.groupId !== 'product-features') {
          continue
        }
        for (const featureId of task.featureIds) {
          const featureNode = nodeById.get(featureId)
          if (!featureNode || featureNode.kind !== 'feature') {
            traceabilityIssues.push(`${task.id} references an unknown feature ${featureId}.`)
            continue
          }
          const validSubfeatureIds = new Set(
            subfeaturesOf(featureId).map((subfeature) => subfeature.id),
          )
          if (validSubfeatureIds.size > 0 && (task.subfeatureIds ?? []).length === 0) {
            traceabilityIssues.push(`${task.id} does not reference a subfeature of ${featureId}.`)
          }
          for (const subfeatureId of task.subfeatureIds ?? []) {
            if (!validSubfeatureIds.has(subfeatureId)) {
              traceabilityIssues.push(
                `${task.id} references subfeature ${subfeatureId} outside ${featureId}.`,
              )
            }
          }
        }
      }
      if (traceabilityIssues.length > 0) {
        throw new TaskGenerationError(
          'failed',
          `Generated tasks failed canonical traceability validation: ${traceabilityIssues[0]}`,
        )
      }

      const result = {
        operationId: request.operationId,
        projectId: request.project.id,
        sourcePrdRevision: request.sourcePrdRevision,
        sourceAcRevision: request.sourceAcRevision,
        sourceFeatureRevision: request.sourceFeatureRevision,
        sourceStackRevision: request.sourceStackRevision,
        ...(designVersionId ? { sourceDesignRevision: designVersionId } : {}),
        tasks,
        phases,
        generatedAt: new Date().toISOString(),
      }
      const issues = validateTaskGenerationResult(result, request.project.id)
      if (issues.length > 0) {
        throw new TaskGenerationError('failed', 'Generated task seed failed structural validation.')
      }

      return result
    },
  }
}

export const mockTaskGenerationService: PrototypeTaskGenerationService =
  createMockTaskGenerationService()
