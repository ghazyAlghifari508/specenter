import type { FeatureHierarchyNode } from '@/features/feature-canvas/domain/hierarchy-schema'
import type { PrdDocument } from '@/schemas/prd'
import { extractTocHeadings } from '@/features/prd/domain/document-identity'
import type {
  AcBlock,
  AcCoverage,
  AcCriteriaGroup,
  AcFilterState,
  AcGeneratedDocument,
  AcListItem,
  AcScenarioType,
  AcValidationIssue,
  AcVersion,
  AcWorkspaceState,
  AcceptanceCriterion,
  CriterionCondition,
} from '@/schemas/ac'
import type { AcceptanceCriteriaGenerationResult, AcceptanceCriterionSeed } from '@/schemas/prd'

export const COMPARED_FIELDS = [
  'moduleTitle',
  'featureId',
  'sourceRequirementIds',
  'title',
  'criterionKind',
  'statement',
  'details',
  'givenText',
  'whenText',
  'thenText',
  'additionalConditions',
  'scenarioType',
  'sourcePrdRevision',
] as const

const REQUIRED_TEXT_FIELDS = ['title', 'givenText', 'whenText', 'thenText'] as const

export interface AcHierarchyIndex {
  nodeById: Map<string, FeatureHierarchyNode>
  moduleByFeatureId: Map<string, FeatureHierarchyNode>
  parentFeatureIdBySubfeatureId: Map<string, string>
}

export function buildHierarchyIndex(nodes: readonly FeatureHierarchyNode[]): AcHierarchyIndex {
  const nodeById = new Map(nodes.map((node) => [node.id, node]))
  const moduleByFeatureId = new Map<string, FeatureHierarchyNode>()
  const parentFeatureIdBySubfeatureId = new Map<string, string>()

  for (const node of nodes) {
    if (node.kind === 'feature' && node.parentId) {
      const parent = nodeById.get(node.parentId)
      if (parent?.kind === 'module') {
        moduleByFeatureId.set(node.id, parent)
      }
    }
    if (node.kind === 'subfeature' && node.parentId) {
      const parent = nodeById.get(node.parentId)
      if (parent?.kind === 'feature') {
        parentFeatureIdBySubfeatureId.set(node.id, parent.id)
        const module = moduleByFeatureId.get(parent.id) ?? parentModule(nodes, parent)
        if (module) {
          moduleByFeatureId.set(node.id, module)
        }
      }
    }
  }

  return { nodeById, moduleByFeatureId, parentFeatureIdBySubfeatureId }
}

function parentModule(
  nodes: readonly FeatureHierarchyNode[],
  feature: FeatureHierarchyNode,
): FeatureHierarchyNode | undefined {
  if (!feature.parentId) {
    return undefined
  }
  return nodes.find((node) => node.id === feature.parentId && node.kind === 'module')
}

function hashRevision(prefix: string, input: string): string {
  let hash = 2166136261
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return `${prefix}_${(hash >>> 0).toString(16)}`
}

export function canonicalValue(value: unknown): string {
  if (Array.isArray(value)) {
    return value.map((item) => canonicalValue(item)).join('\u001f')
  }
  if (typeof value === 'object' && value !== null) {
    return Object.entries(value)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, item]) => `${key}=${canonicalValue(item)}`)
      .join('|')
  }
  return String(value ?? '')
}

function criterionIdentity(criterion: AcceptanceCriterion): string {
  return [
    criterion.id,
    criterion.displayId,
    criterion.projectId,
    criterion.featureId ?? '',
    criterion.moduleTitle,
    [...criterion.sourceRequirementIds].sort().join(''),
    criterion.title,
    criterion.criterionKind ?? '',
    criterion.statement ?? '',
    canonicalValue(criterion.details),
    criterion.givenText,
    criterion.whenText,
    criterion.thenText,
    canonicalValue(criterion.additionalConditions),
    criterion.scenarioType ?? '',
    criterion.sourcePrdRevision ?? '',
    criterion.order,
  ].join('')
}

export function computeAcRevision(criteria: readonly AcceptanceCriterion[]): string {
  return hashRevision('ac', criteria.map(criterionIdentity).sort().join(''))
}

export function resolveFeatureId(featureId: string | null, index: AcHierarchyIndex): string | null {
  if (!featureId) {
    return null
  }
  return (
    index.parentFeatureIdBySubfeatureId.get(featureId) ??
    (index.nodeById.has(featureId) ? featureId : null)
  )
}

export interface ResolvedModule {
  id: string
  title: string
}

export function resolveCriterionModule(
  criterion: AcceptanceCriterion,
  index: AcHierarchyIndex,
): ResolvedModule {
  const featureId = resolveFeatureId(criterion.featureId, index)
  const module = featureId ? index.moduleByFeatureId.get(featureId) : undefined
  if (module) {
    return { id: module.id, title: module.title }
  }
  if (criterion.featureId && index.nodeById.size === 0) {
    return {
      id: `source:${criterion.moduleTitle || 'General'}`,
      title: criterion.moduleTitle || 'General',
    }
  }
  if (criterion.featureId) {
    return { id: 'unresolved-feature', title: 'Unresolved feature' }
  }
  return {
    id: `source:${criterion.moduleTitle || 'General'}`,
    title: criterion.moduleTitle || 'General',
  }
}

export function resolveModuleTitles(
  criteria: readonly AcceptanceCriterion[],
  nodes: readonly FeatureHierarchyNode[],
): string[] {
  const index = buildHierarchyIndex(nodes)
  const titles = new Set(
    criteria.map((criterion) => resolveCriterionModule(criterion, index).title),
  )
  return [...titles].sort((left, right) => left.localeCompare(right))
}

function displaySequence(value: string): number {
  const match = /^AC-(\d+)$/.exec(value.trim().toUpperCase())
  return match ? Number(match[1]) : 0
}

function highestDisplayNumber(values: Iterable<string>): number {
  let max = 0
  for (const value of values) {
    max = Math.max(max, displaySequence(value))
  }
  return max
}

function cloneConditions(conditions: readonly CriterionCondition[]): CriterionCondition[] {
  return conditions.map((condition) => ({ ...condition }))
}

function normalizeCondition(condition: CriterionCondition, criterionId: string, index: number) {
  return {
    id: condition.id || `${criterionId}_cond_${index + 1}`,
    phase: condition.phase,
    text: condition.text,
  }
}

export function validateAcceptanceCriterion(
  criterion: AcceptanceCriterion,
  projectId: string,
  validFeatureIds?: ReadonlySet<string>,
  validRequirementIds?: ReadonlySet<string>,
): AcValidationIssue[] {
  const issues: AcValidationIssue[] = []
  const add = (
    field: string,
    message: string,
    severity: AcValidationIssue['severity'] = 'error',
  ) => {
    issues.push({ path: field, message, severity, criterionId: criterion.id })
  }

  if (!criterion.id.trim()) {
    add('id', 'Criterion identity is required.')
  }
  if (!criterion.displayId.trim()) {
    add('displayId', 'Criterion display identity is required.')
  }
  if (criterion.projectId !== projectId) {
    add('projectId', 'Criterion belongs to another project.')
  }
  for (const field of REQUIRED_TEXT_FIELDS) {
    if (!criterion[field].trim()) {
      add(field, `${field} must contain meaningful text.`)
    }
  }
  if (!criterion.moduleTitle.trim()) {
    add('moduleTitle', 'Module grouping is required.')
  }
  const conditionIds = new Set<string>()
  for (const condition of criterion.additionalConditions) {
    if (!condition.id.trim() || conditionIds.has(condition.id)) {
      add('additionalConditions', 'Condition identities must be unique.')
    }
    conditionIds.add(condition.id)
    if (!condition.text.trim()) {
      add('additionalConditions', 'Condition text must contain meaningful text.')
    }
  }
  if (criterion.featureId && validFeatureIds && !validFeatureIds.has(criterion.featureId)) {
    add('featureId', 'Feature reference no longer resolves in this project.', 'review')
  }
  for (const requirementId of criterion.sourceRequirementIds) {
    if (validRequirementIds && !validRequirementIds.has(requirementId)) {
      add('sourceRequirementIds', `Spec requirement ${requirementId} no longer resolves.`, 'review')
    }
  }
  return issues
}

export function validateAcWorkspace(
  state: AcWorkspaceState,
  projectId: string,
  options: {
    validFeatureIds?: ReadonlySet<string>
    validRequirementIds?: ReadonlySet<string>
  } = {},
): AcValidationIssue[] {
  const issues: AcValidationIssue[] = []
  const seenIds = new Set<string>()
  const seenDisplayIds = new Set<string>()

  if (state.projectId !== projectId) {
    issues.push({
      path: 'projectId',
      message: 'AC artifact belongs to another project.',
      severity: 'error',
    })
  }
  for (const criterion of state.criteria) {
    if (seenIds.has(criterion.id)) {
      issues.push({
        path: 'id',
        message: `Duplicate criterion identity ${criterion.id}.`,
        severity: 'error',
        criterionId: criterion.id,
      })
    }
    if (criterion.displayId && seenDisplayIds.has(criterion.displayId)) {
      issues.push({
        path: 'displayId',
        message: `Duplicate display identity ${criterion.displayId}.`,
        severity: 'error',
        criterionId: criterion.id,
      })
    }
    seenIds.add(criterion.id)
    if (criterion.displayId) {
      seenDisplayIds.add(criterion.displayId)
    }
    issues.push(
      ...validateAcceptanceCriterion(
        criterion,
        projectId,
        options.validFeatureIds,
        options.validRequirementIds,
      ),
    )
  }
  return issues
}

export function normalizeAcWorkspace(
  state: AcWorkspaceState,
  projectId: string,
  nowIso = new Date().toISOString(),
): AcWorkspaceState {
  const usedIds = new Set<string>()
  const usedDisplayIds = new Set<string>()
  let counter = Math.max(
    state.nextDisplayNumber,
    highestDisplayNumber(state.criteria.map((criterion) => criterion.displayId || criterion.id)),
    1,
  )

  const criteria = state.criteria.map((criterion, index) => {
    let id = criterion.id
    if (!id || usedIds.has(id)) {
      do {
        id = `ac_recovered_${counter}`
        counter += 1
      } while (usedIds.has(id))
    }
    usedIds.add(id)

    let displayId = criterion.displayId || (displaySequence(criterion.id) ? criterion.id : '')
    if (!displayId || usedDisplayIds.has(displayId)) {
      do {
        displayId = `AC-${String(counter).padStart(3, '0')}`
        counter += 1
      } while (usedDisplayIds.has(displayId))
    }
    usedDisplayIds.add(displayId)

    return {
      ...criterion,
      id,
      displayId,
      projectId,
      order: Number.isInteger(criterion.order) ? criterion.order : index,
      scenarioType: criterion.scenarioType ?? null,
      sourcePrdRevision: criterion.sourcePrdRevision ?? state.source?.sourcePrdRevision ?? null,
      additionalConditions: criterion.additionalConditions.map((condition, conditionIndex) =>
        normalizeCondition(condition, id, conditionIndex),
      ),
      createdAt: criterion.createdAt || nowIso,
      updatedAt: criterion.updatedAt || nowIso,
    }
  })

  const next: AcWorkspaceState = {
    ...state,
    projectId,
    criteria,
    nextDisplayNumber: counter,
  }
  return { ...next, revision: computeAcRevision(criteria) }
}

export function allocateAcIdentity(
  state: AcWorkspaceState,
  nowIso = new Date().toISOString(),
): { id: string; displayId: string; state: AcWorkspaceState } {
  const counter = Math.max(
    state.nextDisplayNumber,
    highestDisplayNumber(state.criteria.map((criterion) => criterion.displayId || criterion.id)) +
      1,
    1,
  )
  const displayId = `AC-${String(counter).padStart(3, '0')}`
  const id = state.criteria.some((criterion) => criterion.id === displayId)
    ? `ac_${counter}_${nowIso}`
    : displayId
  return { id, displayId, state: { ...state, nextDisplayNumber: counter + 1 } }
}

export function createBlankCriterion(
  projectId: string,
  moduleTitle: string,
  identity: { id: string; displayId: string },
  order: number,
  sourcePrdRevision: string | null,
  nowIso = new Date().toISOString(),
): AcceptanceCriterion {
  return {
    id: identity.id,
    displayId: identity.displayId,
    projectId,
    featureId: null,
    moduleTitle,
    sourceRequirementIds: [],
    title: '',
    givenText: '',
    whenText: '',
    thenText: '',
    additionalConditions: [],
    scenarioType: null,
    sourcePrdRevision,
    order,
    createdAt: nowIso,
    updatedAt: nowIso,
  }
}

function createConversation(projectId: string, nowIso: string) {
  return {
    id: `conv_ac_${projectId}`,
    projectId,
    title: 'Acceptance criteria assistant',
    messages: [],
    proposals: [],
    createdAt: nowIso,
    updatedAt: nowIso,
  }
}

function inferScenarioType(criterion: AcceptanceCriterionSeed): AcScenarioType | null {
  const text = [criterion.title, criterion.givenText, criterion.whenText, criterion.thenText]
    .join(' ')
    .toLocaleLowerCase()
  if (/\b(invalid|reject|required|validation|negative|empty|exceed)\b/.test(text)) {
    return 'validation'
  }
  if (/\b(error|fail|exception|unavailable)\b/.test(text)) {
    return 'error-handling'
  }
  if (/\b(permission|role|unauthorized|forbidden|admin)\b/.test(text)) {
    return 'access-control'
  }
  if (/\b(valid|saved|submitted|success|created|recorded)\b/.test(text)) {
    return 'happy-path'
  }
  return null
}

export function createAcWorkspaceFromGeneration(
  projectId: string,
  result: AcceptanceCriteriaGenerationResult,
  nowIso = new Date().toISOString(),
  nodes: readonly FeatureHierarchyNode[] = [],
): AcWorkspaceState {
  const index = buildHierarchyIndex(nodes)
  const usedIds = new Set<string>()
  const usedDisplayIds = new Set<string>()
  let counter = 1
  const criteria: AcceptanceCriterion[] = result.criteria.map((criterion, index0) => {
    const nextId = allocateFreshId(criterion.id, usedIds, counter)
    const displayId =
      (criterion.displayId && !usedDisplayIds.has(criterion.displayId)
        ? criterion.displayId
        : undefined) ??
      (displaySequence(criterion.id) && !usedDisplayIds.has(criterion.id)
        ? criterion.id
        : allocateFreshDisplayId(usedDisplayIds, counter))
    counter = Math.max(counter, displaySequence(displayId) + 1, index0 + 2)
    usedIds.add(nextId)
    usedDisplayIds.add(displayId)
    const resolvedFeatureId = resolveFeatureId(criterion.featureId, index)
    const module = resolvedFeatureId ? index.moduleByFeatureId.get(resolvedFeatureId) : undefined
    return {
      id: nextId,
      displayId,
      projectId,
      featureId: criterion.featureId,
      moduleTitle: module?.title ?? criterion.moduleTitle,
      sourceRequirementIds: [...criterion.sourceRequirementIds],
      title: criterion.title,
      criterionKind: criterion.criterionKind ?? 'scenario',
      statement: criterion.statement ?? null,
      details: (criterion.details ?? []).map((block) => ({ ...block })),
      givenText: criterion.givenText,
      whenText: criterion.whenText,
      thenText: criterion.thenText,
      additionalConditions: cloneConditions(criterion.additionalConditions),
      scenarioType: criterion.scenarioType ?? inferScenarioType(criterion),
      sourcePrdRevision: result.sourcePrdRevision,
      order: criterion.order ?? index0,
      createdAt: nowIso,
      updatedAt: nowIso,
    }
  })

  const generatedModuleTitles = resolveModuleTitles(criteria, nodes)
  const expectedModuleTitles = nodes
    .filter((node) => node.kind === 'module')
    .map((node) => node.title)
  const missingModuleTitles = expectedModuleTitles.filter(
    (title) => !generatedModuleTitles.includes(title),
  )

  return {
    projectId,
    revision: computeAcRevision(criteria),
    criteria,
    document: result.document ?? null,
    versions: [
      {
        id: `acver_${projectId}_generated`,
        projectId,
        revision: computeAcRevision(criteria),
        criteria: criteria.map((criterion) => ({ ...criterion })),
        document: result.document ?? null,
        source: 'generated',
        title: 'Generated acceptance criteria',
        createdAt: nowIso,
        sourcePrdRevision: result.sourcePrdRevision,
        sourceFeatureRevision: result.sourceFeatureRevision,
        nextDisplayNumber: counter,
      },
    ],
    conversations: [createConversation(projectId, nowIso)],
    activeConversationId: `conv_ac_${projectId}`,
    source: {
      operationId: result.operationId,
      sourcePrdRevision: result.sourcePrdRevision,
      sourceMeaningfulPrdRevision: result.sourceMeaningfulPrdRevision,
      sourceFeatureRevision: result.sourceFeatureRevision,
      generatedAt: result.generatedAt,
    },
    nextDisplayNumber: counter,
    ...(missingModuleTitles.length > 0
      ? {
          partialGeneration: {
            generatedModuleTitles,
            missingModuleTitles,
          },
        }
      : {}),
  }
}

export function createEmptyWorkspace(
  projectId: string,
  nowIso = new Date().toISOString(),
): AcWorkspaceState {
  const conversation = createConversation(projectId, nowIso)
  return normalizeAcWorkspace(
    {
      projectId,
      revision: computeAcRevision([]),
      criteria: [],
      versions: [],
      conversations: [conversation],
      activeConversationId: conversation.id,
      source: null,
      nextDisplayNumber: 1,
    },
    projectId,
    nowIso,
  )
}

function allocateFreshId(id: string, used: Set<string>, counter: number): string {
  const candidate = id.trim() || `AC-${String(counter).padStart(3, '0')}`
  if (!used.has(candidate)) {
    return candidate
  }
  let suffix = counter
  let next = `${candidate}_${suffix}`
  while (used.has(next)) {
    suffix += 1
    next = `${candidate}_${suffix}`
  }
  return next
}

function allocateFreshDisplayId(used: Set<string>, counter: number): string {
  let next = `AC-${String(counter).padStart(3, '0')}`
  while (used.has(next)) {
    next = `AC-${String(Number(next.slice(3)) + 1).padStart(3, '0')}`
  }
  return next
}

export function groupCriteriaByModule(
  criteria: readonly AcceptanceCriterion[],
  nodes: readonly FeatureHierarchyNode[] = [],
): AcCriteriaGroup[] {
  const index = buildHierarchyIndex(nodes)
  const groups = new Map<string, AcCriteriaGroup>()
  for (const criterion of [...criteria].sort((left, right) => left.order - right.order)) {
    const module = resolveCriterionModule(criterion, index)
    const existing = groups.get(module.id)
    if (existing) {
      existing.count += 1
      existing.criteria.push(criterion)
    } else {
      groups.set(module.id, {
        id: module.id,
        title: module.title,
        count: 1,
        criteria: [criterion],
      })
    }
  }
  return [...groups.values()]
}

export function filterCriteria(
  criteria: readonly AcceptanceCriterion[],
  filters: AcFilterState,
  nodes: readonly FeatureHierarchyNode[] = [],
  validRequirementIds?: ReadonlySet<string>,
): AcceptanceCriterion[] {
  const index = buildHierarchyIndex(nodes)
  const query = filters.query?.trim().toLocaleLowerCase() ?? ''
  return criteria.filter((criterion) => {
    const module = resolveCriterionModule(criterion, index)
    if (filters.moduleId && module.id !== filters.moduleId && module.title !== filters.moduleId) {
      return false
    }
    if (
      filters.scenarioTypes?.length &&
      (!criterion.scenarioType || !filters.scenarioTypes.includes(criterion.scenarioType))
    ) {
      return false
    }
    if (filters.unlinkedOnly) {
      const hasFeature = criterion.featureId !== null
      const missingSource =
        criterion.sourceRequirementIds.length === 0 ||
        (validRequirementIds
          ? criterion.sourceRequirementIds.every((id) => !validRequirementIds.has(id))
          : false)
      if (hasFeature && !missingSource) {
        return false
      }
    }
    if (!query) {
      return true
    }
    const featureTitle = criterion.featureId
      ? (index.nodeById.get(criterion.featureId)?.title ?? '')
      : ''
    return [
      criterion.id,
      criterion.displayId,
      criterion.title,
      criterion.moduleTitle,
      featureTitle,
      criterion.givenText,
      criterion.whenText,
      criterion.thenText,
      ...criterion.additionalConditions.map((condition) => condition.text),
      ...criterion.sourceRequirementIds,
    ]
      .join(' ')
      .toLocaleLowerCase()
      .includes(query)
  })
}

export function computeCoverage(
  criteria: readonly AcceptanceCriterion[],
  nodes: readonly FeatureHierarchyNode[],
): AcCoverage {
  const index = buildHierarchyIndex(nodes)
  const moduleTitles = new Map(
    nodes.filter((node) => node.kind === 'module').map((node) => [node.id, node.title]),
  )
  const featureNodes = nodes.filter((node) => node.kind === 'feature')
  const covered = new Set(
    criteria
      .map((criterion) => resolveFeatureId(criterion.featureId, index))
      .filter((id): id is string => Boolean(id)),
  )
  const coveredFeatureIds = featureNodes
    .filter((node) => covered.has(node.id))
    .map((node) => node.id)
  const uncovered = featureNodes
    .filter((node) => !covered.has(node.id))
    .map((node) => ({
      featureId: node.id,
      title: node.title,
      moduleTitle: node.parentId ? (moduleTitles.get(node.parentId) ?? 'Unassigned') : 'Unassigned',
    }))
  return { totalFeatures: featureNodes.length, coveredFeatureIds, uncovered }
}

export function upsertCriterion(
  state: AcWorkspaceState,
  criterion: AcceptanceCriterion,
  nowIso = new Date().toISOString(),
): AcWorkspaceState {
  const index = state.criteria.findIndex((item) => item.id === criterion.id)
  const next = [...state.criteria]
  if (index === -1) {
    next.push({ ...criterion, createdAt: criterion.createdAt || nowIso, updatedAt: nowIso })
  } else {
    next[index] = {
      ...criterion,
      createdAt: next[index]!.createdAt,
      updatedAt: nowIso,
    }
  }
  return { ...state, criteria: next, revision: computeAcRevision(next) }
}

export function removeCriterion(state: AcWorkspaceState, criterionId: string): AcWorkspaceState {
  return {
    ...state,
    criteria: state.criteria.filter((criterion) => criterion.id !== criterionId),
    revision: computeAcRevision(state.criteria.filter((criterion) => criterion.id !== criterionId)),
  }
}

export function duplicateCriterion(
  state: AcWorkspaceState,
  criterionId: string,
  nowIso = new Date().toISOString(),
): AcWorkspaceState {
  const source = state.criteria.find((criterion) => criterion.id === criterionId)
  if (!source) {
    return state
  }
  const identity = allocateAcIdentity(state, nowIso)
  const duplicate: AcceptanceCriterion = {
    ...source,
    id: identity.id,
    displayId: identity.displayId,
    title: `${source.title} (copy)`,
    sourceRequirementIds: [...source.sourceRequirementIds],
    additionalConditions: source.additionalConditions.map((condition, index) => ({
      ...condition,
      id: `${identity.id}_cond_${index + 1}`,
    })),
    order: Math.max(0, ...state.criteria.map((criterion) => criterion.order)) + 1,
    createdAt: nowIso,
    updatedAt: nowIso,
  }
  return {
    ...state,
    ...identity.state,
    criteria: [...state.criteria, duplicate],
    revision: computeAcRevision([...state.criteria, duplicate]),
  }
}

export function restoreAcVersion(
  state: AcWorkspaceState,
  version: AcVersion,
  nowIso = new Date().toISOString(),
): AcWorkspaceState {
  const criteria = version.criteria.map((criterion) => ({
    ...criterion,
    additionalConditions: cloneConditions(criterion.additionalConditions),
    updatedAt: nowIso,
  }))
  const preRestoreVersion: AcVersion | null = state.versions.some(
    (item) => item.revision === state.revision,
  )
    ? null
    : {
        id: `acver_${state.projectId}_pre_restore_${nowIso}`,
        projectId: state.projectId,
        revision: state.revision,
        criteria: state.criteria.map((criterion) => ({
          ...criterion,
          additionalConditions: cloneConditions(criterion.additionalConditions),
        })),
        document: state.document ?? null,
        source: 'manual',
        title: 'Before restore',
        createdAt: nowIso,
        sourcePrdRevision: state.source?.sourcePrdRevision ?? null,
        sourceFeatureRevision: state.source?.sourceFeatureRevision ?? null,
        nextDisplayNumber: state.nextDisplayNumber,
      }
  const nextDisplayNumber = Math.max(
    state.nextDisplayNumber,
    version.nextDisplayNumber ?? 1,
    highestDisplayNumber(criteria.map((criterion) => criterion.displayId)) + 1,
    1,
  )
  const revision = computeAcRevision(criteria)
  const restoredVersion: AcVersion = {
    id: `acver_${state.projectId}_restored_${nowIso}`,
    projectId: state.projectId,
    revision,
    criteria: criteria.map((criterion) => ({
      ...criterion,
      additionalConditions: cloneConditions(criterion.additionalConditions),
    })),
    document: version.document ?? null,
    source: 'restored',
    title: `Restored ${version.title}`,
    createdAt: nowIso,
    sourcePrdRevision: version.sourcePrdRevision ?? state.source?.sourcePrdRevision ?? null,
    sourceFeatureRevision:
      version.sourceFeatureRevision ?? state.source?.sourceFeatureRevision ?? null,
    nextDisplayNumber,
  }
  return {
    ...state,
    criteria,
    revision,
    document: version.document ?? null,
    nextDisplayNumber,
    versions: [
      ...state.versions,
      ...(preRestoreVersion ? [preRestoreVersion] : []),
      restoredVersion,
    ],
    conversations: state.conversations.map((conversation) => ({
      ...conversation,
      proposals: conversation.proposals.map((proposal) =>
        proposal.status === 'ready' ? { ...proposal, status: 'outdated' } : proposal,
      ),
    })),
  }
}

function requirementLabel(id: string, document: PrdDocument | null): string {
  if (!document) {
    return id
  }
  const heading = extractTocHeadings(document.content).find((item) => item.sectionId === id)
  return heading ? `${heading.text} (${id})` : id
}

function escapeTableCell(value: string): string {
  return value
    .replace(/\|/g, '\\|')
    .replace(/\r?\n+/g, ' ')
    .trim()
}

function serializeAcListItem(item: AcListItem, depth: number): string[] {
  const indent = '  '.repeat(depth)
  return [
    `${indent}- ${item.text}`,
    ...item.children.flatMap((child) => serializeAcListItem(child, depth + 1)),
  ]
}

/** Markdown representation of rich document blocks (tables, code, Mermaid, lists). */
export function serializeAcBlocks(blocks: readonly AcBlock[]): string[] {
  const lines: string[] = []
  for (const block of blocks) {
    if (block.kind === 'paragraph') {
      lines.push(block.text, '')
    } else if (block.kind === 'list') {
      for (const item of block.items) {
        lines.push(...serializeAcListItem(item, 0))
      }
      lines.push('')
    } else if (block.kind === 'table') {
      if (block.caption) {
        lines.push(`**${block.caption}**`, '')
      }
      lines.push(
        `| ${block.headers.map(escapeTableCell).join(' | ')} |`,
        `| ${block.headers.map(() => '---').join(' | ')} |`,
      )
      for (const row of block.rows) {
        lines.push(
          `| ${block.headers.map((_, index) => escapeTableCell(row[index] ?? '')).join(' | ')} |`,
        )
      }
      lines.push('')
    } else if (block.kind === 'code') {
      lines.push(`\`\`\`${block.language ?? ''}`, block.code, '```', '')
    } else {
      lines.push('```mermaid', block.source, '```', '')
    }
  }
  return lines
}

export function serializeCriterionMarkdown(
  criterion: AcceptanceCriterion,
  document: PrdDocument | null = null,
  nodes: readonly FeatureHierarchyNode[] = [],
): string {
  const index = buildHierarchyIndex(nodes)
  const lines = [`### ${criterion.displayId || criterion.id} - ${criterion.title}`, '']
  if (criterion.criterionKind === 'rule' && criterion.statement) {
    lines.push(criterion.statement, '')
  } else {
    lines.push(`- Given: ${criterion.givenText}`)
    lines.push(`- When: ${criterion.whenText}`)
    lines.push(`- Then: ${criterion.thenText}`)
    for (const condition of criterion.additionalConditions) {
      lines.push(`  - **And (${condition.phase}):** ${condition.text}`)
    }
  }
  if ((criterion.details?.length ?? 0) > 0) {
    lines.push('', ...serializeAcBlocks(criterion.details ?? []))
  }
  const featureId = resolveFeatureId(criterion.featureId, index)
  if (criterion.featureId && !featureId) {
    lines.push(`- **Feature:** Unresolved reference (${criterion.featureId})`)
  } else if (featureId) {
    lines.push(`- **Feature:** ${index.nodeById.get(featureId)?.title ?? featureId}`)
  }
  if (criterion.sourceRequirementIds.length === 0) {
    lines.push('- Source requirement: Unlinked')
  } else {
    for (const id of criterion.sourceRequirementIds) {
      lines.push(`- Source requirement: ${requirementLabel(id, document)}`)
    }
  }
  return lines.join('\n')
}

export function serializeAcToMarkdown(
  projectName: string,
  criteria: readonly AcceptanceCriterion[],
  document: PrdDocument | null = null,
  nodes: readonly FeatureHierarchyNode[] = [],
  generated: AcGeneratedDocument | null = null,
): string {
  const lines = [`# ${projectName} - Acceptance Criteria`, '']
  if (generated?.scope.length) {
    lines.push('## Scope', '', ...serializeAcBlocks(generated.scope))
  }
  if (generated?.glossary) {
    lines.push('## Glossary & Conventions', '', ...serializeAcBlocks([generated.glossary]))
  }
  for (const group of groupCriteriaByModule(criteria, nodes)) {
    lines.push(`## ${group.title}`, '')
    for (const criterion of group.criteria) {
      lines.push(serializeCriterionMarkdown(criterion, document, nodes))
      lines.push('')
    }
  }
  if (generated?.calculationReference) {
    lines.push(
      '## Calculation Reference',
      '',
      ...serializeAcBlocks([generated.calculationReference]),
    )
  }
  if (generated?.confirmedDecisions) {
    lines.push('## Confirmed Decisions', '', ...serializeAcBlocks([generated.confirmedDecisions]))
  }
  if (generated?.nonFunctional.length) {
    lines.push('## Non-Functional Requirements', '', ...serializeAcBlocks(generated.nonFunctional))
  }
  if (generated?.definitionOfDone.length) {
    lines.push('## Definition of Done', '', ...serializeAcBlocks(generated.definitionOfDone))
  }
  return `${lines.join('\n').trim()}\n`
}

export function createAcFilename(projectName: string): string {
  const slug = projectName
    .normalize('NFKD')
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
  return `${slug || 'project'}-acceptance-criteria.md`
}

export { createConversation }
