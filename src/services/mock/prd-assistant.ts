import { computePrdDiff } from '@/features/prd/diff/document-diff'
import { buildUpstreamContextSummary } from '@/features/prd/domain/context-sync'
import {
  extractPlainText,
  extractTocHeadings,
  normalizeBlockIdentities,
  reconcileSectionMappings,
} from '@/features/prd/domain/document-identity'
import type { PrdJsonNode, PrdProposal } from '@/schemas/prd'
import {
  PrdAssistantError,
  type PrdAssistantRequest,
  type PrdAssistantResponse,
  type PrdAssistantService,
} from '@/services/prd-assistant'

function waitWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) {
    return signal?.aborted
      ? Promise.reject(new PrdAssistantError('cancelled', 'Assistant request stopped.'))
      : Promise.resolve()
  }

  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new PrdAssistantError('cancelled', 'Assistant request stopped.'))
      return
    }

    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)

    function onAbort() {
      clearTimeout(timer)
      reject(new PrdAssistantError('cancelled', 'Assistant request stopped.'))
    }

    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

function cloneDoc(doc: PrdJsonNode): PrdJsonNode {
  return JSON.parse(JSON.stringify(doc)) as PrdJsonNode
}

function paragraphNode(text: string, blockId?: string): PrdJsonNode {
  return {
    type: 'paragraph',
    ...(blockId ? { attrs: { blockId } } : {}),
    content: text ? [{ type: 'text', text }] : [],
  }
}

function findSectionRange(
  children: readonly PrdJsonNode[],
  predicate: (headingText: string, headingId: string | undefined) => boolean,
): { headingIdx: number; endIdx: number } | null {
  for (let i = 0; i < children.length; i += 1) {
    const node = children[i]!
    if (node.type !== 'heading') {
      continue
    }
    const text = extractPlainText(node).trim()
    const blockId = typeof node.attrs?.blockId === 'string' ? node.attrs.blockId : undefined
    if (predicate(text, blockId)) {
      const level = typeof node.attrs?.level === 'number' ? node.attrs.level : 2
      let endIdx = children.length
      for (let j = i + 1; j < children.length; j += 1) {
        const cand = children[j]!
        if (cand.type === 'heading') {
          const candLevel = typeof cand.attrs?.level === 'number' ? cand.attrs.level : 2
          if (candLevel <= level) {
            endIdx = j
            break
          }
        }
      }
      return { headingIdx: i, endIdx }
    }
  }
  return null
}

function inferContextualAction(
  instruction: string,
): NonNullable<PrdAssistantRequest['contextualAction']> {
  const normalized = instruction.trim()
  if (/^(?:please\s+)?(?:expand|extend|add\s+detail)\b/i.test(normalized)) return 'expand'
  if (/^(?:please\s+)?(?:clarify|tighten|simplify)\b/i.test(normalized)) return 'clarity'
  if (/^(?:please\s+)?(?:rewrite|revise|refine|improve)\b/i.test(normalized)) return 'rewrite'
  if (/\bconcise|shorten|trim\b/i.test(normalized)) return 'concise'
  if (/\bexpand|extend|include\b/i.test(normalized)) return 'expand'
  if (/\bclarity|clarify\b/i.test(normalized)) return 'clarity'
  if (/\brewrite|revise|refine\b/i.test(normalized)) return 'rewrite'
  return 'custom'
}

function isTechStackInstruction(instruction: string): boolean {
  const trimmed = instruction.trim()
  return (
    /^(?:please\s+)?(?:i\s+(?:want|need)\s+to\s+)?(?:revise|change|replace|add|update|edit)\b[^.]{0,50}\b(?:technology|tech)\s+stack\b/i.test(
      trimmed,
    ) ||
    /\b(?:technology|tech)\s+stack\b[^.]{0,80}\b(?:editing|editor|workflow|draft)\b/i.test(trimmed)
  )
}

interface FeatureMatch {
  id: string
  title: string
  description: string
  moduleTitle: string | null
}

function findMentionedFeature(
  project: PrdAssistantRequest['project'],
  instruction: string,
): FeatureMatch | null {
  const nodes = project.featureCanvasState?.nodes ?? []
  const byId = new Map(nodes.map((node) => [node.id, node]))
  const moduleTitleOf = (node: (typeof nodes)[number]): string | null => {
    let parentId = node.parentId
    while (parentId) {
      const parent = byId.get(parentId)
      if (!parent) return null
      if (parent.kind === 'module') return parent.title
      parentId = parent.parentId
    }
    return null
  }
  const lowered = instruction.toLowerCase()
  const candidates = nodes
    .filter(
      (node) =>
        (node.kind === 'feature' || node.kind === 'subfeature') && node.title.trim().length >= 3,
    )
    .filter((node) => lowered.includes(node.title.trim().toLowerCase()))
    .sort((left, right) => right.title.length - left.title.length)
  const match = candidates[0]
  if (!match) return null
  return {
    id: match.id,
    title: match.title,
    description: match.description,
    moduleTitle: moduleTitleOf(match),
  }
}

interface SectionRange {
  headingIdx: number
  endIdx: number
  headingText: string
  sectionId: string | null
}

function findSectionRangeBy(
  children: readonly PrdJsonNode[],
  predicate: (headingText: string, headingId: string | undefined) => boolean,
): SectionRange | null {
  const found = findSectionRange(children, predicate)
  if (!found) return null
  const headingNode = children[found.headingIdx]!
  return {
    ...found,
    headingText: extractPlainText(headingNode).trim(),
    sectionId: typeof headingNode.attrs?.blockId === 'string' ? headingNode.attrs.blockId : null,
  }
}

function resolveSectionTarget(
  request: PrdAssistantRequest,
  children: readonly PrdJsonNode[],
  feature: FeatureMatch | null,
  instruction: string,
): SectionRange | null {
  const lowered = instruction.toLowerCase()
  const mappings = request.document.sectionMappings
  const stripNumber = (text: string) => text.replace(/^\s*\d+(?:\.\d+)*[.)]?\s+/, '').trim()

  if (feature) {
    const relatedIds = new Set<string>([feature.id])
    const nodes = request.project.featureCanvasState?.nodes ?? []
    const byId = new Map(nodes.map((node) => [node.id, node]))
    let current = byId.get(feature.id)
    while (current?.parentId) {
      const parent = byId.get(current.parentId)
      if (!parent) break
      if (parent.kind === 'feature') relatedIds.add(parent.id)
      current = parent
    }
    for (const node of nodes) {
      if (node.parentId === feature.id) relatedIds.add(node.id)
    }
    for (const mapping of mappings) {
      if (!mapping.sourceFeatureIds.some((id) => relatedIds.has(id))) continue
      const range = findSectionRangeBy(children, (_text, id) => id === mapping.sectionId)
      if (range) return range
    }
    const direct = findSectionRangeBy(children, (text) =>
      stripNumber(text).toLowerCase().includes(feature.title.toLowerCase()),
    )
    if (direct) return direct
    if (feature.moduleTitle) {
      const moduleRange = findSectionRangeBy(children, (text) =>
        stripNumber(text).toLowerCase().includes(feature.moduleTitle!.toLowerCase()),
      )
      if (moduleRange) return moduleRange
    }
  }

  for (const mapping of mappings) {
    const stripped = stripNumber(mapping.headingText).toLowerCase()
    if (stripped.length >= 3 && lowered.includes(stripped)) {
      const range = findSectionRangeBy(
        children,
        (text, id) => id === mapping.sectionId || stripNumber(text).toLowerCase() === stripped,
      )
      if (range) return range
    }
  }

  const headingCandidates = children
    .map((node, index) => ({ node, index }))
    .filter(({ node }) => node.type === 'heading')
    .map(({ node }) => ({ node, text: extractPlainText(node).trim() }))
    .filter(({ text }) => text.length >= 3)
    .sort((left, right) => right.text.length - left.text.length)
  for (const candidate of headingCandidates) {
    const stripped = stripNumber(candidate.text).toLowerCase()
    if (stripped.length >= 3 && lowered.includes(stripped)) {
      const range = findSectionRangeBy(
        children,
        (_text, id) =>
          (typeof candidate.node.attrs?.blockId === 'string' &&
            id === candidate.node.attrs?.blockId) ||
          extractPlainText(candidate.node).trim() === candidate.text,
      )
      if (range) return range
    }
  }

  if (feature) {
    return findSectionRangeBy(children, (text) =>
      stripNumber(text).toLowerCase().includes('functional requirement'),
    )
  }
  return null
}

function requirementTextFor(
  feature: FeatureMatch | null,
  sectionTitle: string,
  instruction: string,
): string {
  const revise = /\b(?:revise|clarify|refine|update|rewrite)\b/i.test(instruction)
  if (feature) {
    const description = feature.description.trim()
    if (revise) {
      return `Clarify the ${feature.title} requirements${description ? `: ${description.replace(/\.$/, '')}` : ''}. State the preconditions, allowed actions, and resulting states explicitly without changing unrelated requirements.`
    }
    return `${feature.title} must cover the complete confirmed workflow${description ? `: ${description.replace(/\.$/, '')}` : ''}. Include explicit validation rules, error handling, and expected outcomes before changes are saved.`
  }
  if (revise) {
    return `Clarify the ${sectionTitle} requirements by stating the expected behavior, inputs, and resulting states explicitly while preserving the confirmed scope.`
  }
  return `Add a requirement to ${sectionTitle} describing the actor, trigger, and expected outcome, including validation and error handling.`
}

function buildRequirementProposal(
  request: PrdAssistantRequest,
  baseDoc: PrdJsonNode,
  trimmed: string,
): PrdAssistantResponse | null {
  if (
    !/^(?:please\s+)?(?:add|extend|revise|update|clarify|refine|rewrite|include)\b/i.test(trimmed)
  ) {
    return null
  }
  const children = [...(baseDoc.content ?? [])]
  const feature = findMentionedFeature(request.project, trimmed)
  const target = resolveSectionTarget(request, children, feature, trimmed)
  if (!target) return null
  const sectionTitle = target.headingText.replace(/^\s*\d+(?:\.\d+)*[.)]?\s+/, '').trim()
  const requirement = requirementTextFor(feature, sectionTitle || target.headingText, trimmed)
  const existingText = extractPlainText(baseDoc).toLowerCase()
  if (existingText.includes(requirement.toLowerCase())) {
    return {
      kind: 'informational',
      assistantMessage: `${sectionTitle || target.headingText} already includes this requirement. No duplicate change was proposed.`,
    }
  }
  children.splice(target.endIdx, 0, paragraphNode(requirement))
  const proposal = createProposalObject(
    request,
    { ...baseDoc, content: children },
    `Prepared a focused ${feature ? feature.title : sectionTitle || target.headingText} requirement update in ${target.headingText}.`,
  )
  return {
    kind: 'proposal',
    assistantMessage: proposal.assistantSummary,
    proposal,
  }
}

function createProposalObject(
  request: PrdAssistantRequest,
  proposedDocRaw: PrdJsonNode,
  assistantSummary: string,
): PrdProposal {
  const proposedContent = normalizeBlockIdentities(proposedDocRaw)
  const diff = computePrdDiff(request.document.content, proposedContent)
  const affectedSections = diff.changedSections.map((s) => ({
    sectionId: s.sectionId,
    heading: s.heading,
  }))

  return {
    id: `prop_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    projectId: request.project.id,
    target: 'prd',
    documentId: request.document.id,
    baseRevision: request.document.documentRevision,
    instruction: request.instruction.trim(),
    assistantSummary,
    proposedContent,
    proposedMappings: reconcileSectionMappings(proposedContent, request.document.sectionMappings),
    affectedSections,
    status: 'ready',
    createdAt: new Date().toISOString(),
  }
}

function buildContextualTransformation(
  request: PrdAssistantRequest,
  doc: PrdJsonNode,
): { nextDoc: PrdJsonNode; summary: string } | null {
  const ctx = request.selectedContext
  if (!ctx || !doc.content) {
    return null
  }

  const children = [...doc.content]
  const targetSection = ctx.sectionId
    ? findSectionRange(children, (_t, id) => id === ctx.sectionId)
    : null

  const targetBlockIdx = ctx.blockId
    ? children.findIndex((n) => n.attrs?.blockId === ctx.blockId)
    : targetSection
      ? targetSection.headingIdx + 1
      : -1

  const emptySectionInsertAt =
    targetSection && !ctx.blockId && targetSection.headingIdx + 1 >= targetSection.endIdx
      ? targetSection.headingIdx + 1
      : null
  if (emptySectionInsertAt === null && (targetBlockIdx < 0 || targetBlockIdx >= children.length)) {
    return null
  }

  const targetBlock = emptySectionInsertAt === null ? children[targetBlockIdx] : undefined
  const targetingHeading = !targetBlock || (targetBlock.type === 'heading' && !ctx.blockId)
  const originalText = targetingHeading
    ? ctx.selectedText.trim() || ctx.contextExcerpt.trim() || ctx.sectionTitle
    : extractPlainText(targetBlock).trim() || ctx.selectedText.trim()
  if (!originalText) {
    return null
  }

  const action = request.contextualAction ?? inferContextualAction(request.instruction)
  let transformed = originalText

  switch (action) {
    case 'concise':
      transformed =
        originalText.split('.')[0]?.trim() + '.' || `${originalText.slice(0, 90).trim()}.`
      break
    case 'expand':
      transformed = `${originalText.replace(/\.$/, '')}, including validation checks, persisted status feedback, and edge-case handling.`
      break
    case 'clarity':
      transformed = `Ensure users can ${originalText.charAt(0).toLowerCase()}${originalText.slice(1).replace(/^Users can\s+/i, '')}`
      break
    case 'rewrite':
      transformed = `Refined requirement: ${originalText}`
      break
    default:
      transformed = `${originalText} (Updated per request: ${request.instruction.trim()})`
  }

  if (transformed === originalText) {
    transformed = `${originalText} (Clarified acceptance boundaries.)`
  }

  if (targetingHeading) {
    const insertAt = targetBlockIdx >= 0 ? targetBlockIdx : emptySectionInsertAt
    if (insertAt === null || insertAt < 0) return null
    children.splice(insertAt, 0, paragraphNode(transformed))
  } else {
    const existingBlockId =
      typeof targetBlock?.attrs?.blockId === 'string' ? targetBlock.attrs.blockId : undefined
    children[targetBlockIdx] = paragraphNode(transformed, existingBlockId)
  }

  return {
    nextDoc: { ...doc, content: children },
    summary: `Prepared a targeted revision for ${ctx.sectionTitle} without modifying other sections.`,
  }
}

function buildContextualEditResponse(
  request: PrdAssistantRequest,
  baseDoc: PrdJsonNode,
): PrdAssistantResponse {
  const ctxResult = buildContextualTransformation(request, baseDoc)
  if (!ctxResult) {
    return {
      kind: 'informational',
      assistantMessage:
        'Select a specific paragraph or requirement inside the Spec first so I can propose a scoped revision.',
    }
  }
  const proposal = createProposalObject(request, ctxResult.nextDoc, ctxResult.summary)
  return {
    kind: 'proposal',
    assistantMessage: ctxResult.summary,
    proposal,
  }
}

export function createMockPrdAssistantService(): PrdAssistantService {
  return {
    async sendInstruction(request: PrdAssistantRequest): Promise<PrdAssistantResponse> {
      const trimmed = request.instruction.trim()
      if (trimmed.length === 0) {
        throw new PrdAssistantError('validation', 'Enter an instruction before sending.')
      }

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        throw new PrdAssistantError(
          'offline',
          "You're offline. Manual Spec editing remains available locally.",
        )
      }

      await waitWithAbort(request.delayMs ?? 380, request.signal)

      if (request.signal?.aborted) {
        throw new PrdAssistantError('cancelled', 'Assistant request stopped.')
      }

      if (request.simulateOutcome === 'offline') {
        throw new PrdAssistantError(
          'offline',
          "You're offline. Manual Spec editing remains available locally.",
        )
      }

      if (request.simulateOutcome === 'failed') {
        throw new PrdAssistantError(
          'failed',
          "Couldn't complete your request. Previous conversation and instructions are preserved.",
        )
      }

      if (request.simulateOutcome === 'insufficient-usage') {
        const isFree = (request.planTier ?? 'free').toLowerCase() === 'free'
        throw new PrdAssistantError(
          'insufficient-usage',
          isFree
            ? 'Not enough AI usage remaining on your Free plan for assistant requests.'
            : 'Usage limit reached for your plan window. Manual editing and export remain available.',
          isFree,
        )
      }

      const baseDoc = cloneDoc(request.document.content)
      const headings = extractTocHeadings(baseDoc)
      const upstream = buildUpstreamContextSummary(request.project)
      const lower = trimmed.toLowerCase()

      // Quick Actions
      if (request.quickAction === 'review') {
        return {
          kind: 'informational',
          assistantMessage: `Reviewed ${request.project.name} (${headings.length} sections). The structure covers ${headings
            .slice(0, 4)
            .map((h) => h.text)
            .join(
              ', ',
            )}. Check each functional section for explicit validation rules and error states before generating acceptance criteria.`,
        }
      }

      if (request.quickAction === 'missing') {
        const undecided = upstream.discoverySummaryItems.filter((d) =>
          d.value.toLowerCase().includes('not decided'),
        )
        const mappedCount = request.document.sectionMappings.filter(
          (m) => m.sourceFeatureIds.length > 0,
        ).length
        return {
          kind: 'informational',
          assistantMessage: `Missing-requirements check for ${request.project.name}: ${mappedCount} sections map directly to Feature Canvas items. ${
            undecided.length > 0
              ? `Unresolved discovery decisions (${undecided.map((u) => u.label).join(', ')}) should stay flagged rather than assumed.`
              : 'Consider verifying boundary conditions, empty-state copy, and error recovery per module.'
          }`,
        }
      }

      if (request.quickAction === 'scope') {
        const moduleNames = upstream.featureModules.map((m) => m.moduleTitle)
        return {
          kind: 'informational',
          assistantMessage:
            moduleNames.length > 0
              ? `Scope consistency check: Feature Canvas defines ${moduleNames.length} modules (${moduleNames.join(', ')}), while your Spec currently contains ${headings.length} sections.`
              : `Scope consistency check: Your Spec currently contains ${headings.length} sections. Open Project Context to inspect confirmed tech stack and discovery scope.`,
        }
      }

      // Technology decisions live in the canonical Tech Stack draft. Never
      // propose a Spec paragraph edit as if it changed the confirmed stack.
      if (isTechStackInstruction(trimmed)) {
        return {
          kind: 'informational',
          assistantMessage: `Technology decisions for ${request.project.name} are stored in the Tech Stack draft, separate from the Spec. I can help identify what to replace or add, but this conversation cannot modify the canonical stack. Open Tech Stack from the workspace navigation and apply the change through the existing Tech Stack editor so its save and revision validation stay authoritative. Any saved stack change will continue to trigger the normal Spec source-drift review. No technology stack changes were made here.`,
        }
      }

      // Upstream Context Reconciliation ("Review changes" flow)
      if (lower.includes('upstream project context')) {
        const nextDoc = cloneDoc(baseDoc)
        const children = [...(nextDoc.content ?? [])]
        const missingModules = upstream.featureModules.filter(
          (m) => !extractPlainText(nextDoc).toLowerCase().includes(m.moduleTitle.toLowerCase()),
        )
        if (missingModules.length === 0) {
          return {
            kind: 'informational',
            assistantMessage:
              'All current Feature Canvas module names already appear in your Spec outline. Review specific updated features directly if their acceptance details changed.',
          }
        }
        children.push({
          type: 'heading',
          attrs: { level: 3, blockId: `sec_sync_${Date.now()}` },
          content: [{ type: 'text', text: 'Updated Feature Context Notes' }],
        })
        children.push({
          type: 'bulletList',
          content: missingModules.map((m) => ({
            type: 'listItem',
            content: [
              paragraphNode(
                `${m.moduleTitle}: ${m.features.map((f) => f.title).join(', ') || 'Module updated upstream.'}`,
              ),
            ],
          })),
        })
        const proposal = createProposalObject(
          request,
          { ...nextDoc, content: children },
          `I've prepared a proposal adding ${missingModules.length} updated module notes from Feature Canvas.`,
        )
        return {
          kind: 'proposal',
          assistantMessage: proposal.assistantSummary,
          proposal,
        }
      }

      // Source-backed Fintrack recurring transaction edit (computed truthfully from actual doc blocks!)
      const hasTransactionSection = headings.some(
        (heading) =>
          heading.sectionId === 'sec_transaction_management' ||
          heading.text.toLowerCase().includes('transaction management'),
      )
      if (lower.includes('recurring') && hasTransactionSection) {
        const nextDoc = cloneDoc(baseDoc)
        const children = [...(nextDoc.content ?? [])]
        const txRange = findSectionRange(
          children,
          (text, id) =>
            id === 'sec_transaction_management' ||
            text.toLowerCase().includes('transaction management'),
        )
        const rulesRange = findSectionRange(
          children,
          (text, id) =>
            id === 'sec_business_rules' || text.toLowerCase().includes('business rules'),
        )

        let changed = false
        if (txRange) {
          const bodyIdx = txRange.headingIdx + 1
          if (bodyIdx < txRange.endIdx) {
            const oldBlockId =
              typeof children[bodyIdx]!.attrs?.blockId === 'string'
                ? (children[bodyIdx]!.attrs!.blockId as string)
                : undefined
            children[bodyIdx] = paragraphNode(
              'Users can record one-time and recurring income and expenses with configurable intervals.',
              oldBlockId,
            )
            changed = true
          }
        }

        if (rulesRange) {
          const firstRuleIdx = rulesRange.headingIdx + 1
          const existingNode = children[firstRuleIdx]
          const ruleSentence =
            'Recurring transactions are generated automatically based on their configured schedule.'
          if (existingNode?.type === 'bulletList') {
            existingNode.content = [
              ...(existingNode.content ?? []),
              {
                type: 'listItem',
                content: [paragraphNode(ruleSentence)],
              },
            ]
            changed = true
          } else {
            children.splice(firstRuleIdx, 0, paragraphNode(ruleSentence))
            changed = true
          }
        } else {
          children.push({
            type: 'heading',
            attrs: { level: 2, blockId: 'sec_business_rules' },
            content: [{ type: 'text', text: '5. Business rules' }],
          })
          children.push(
            paragraphNode(
              'Recurring transactions are generated automatically based on their configured schedule.',
            ),
          )
          changed = true
        }

        if (changed) {
          const proposal = createProposalObject(
            request,
            { ...nextDoc, content: children },
            "I've prepared changes to the transaction requirements and business rules to support recurring income and expenses.",
          )
          return {
            kind: 'proposal',
            assistantMessage: proposal.assistantSummary,
            proposal,
          }
        }
      }

      const selectionEdit =
        request.contextualAction ||
        (request.selectedContext &&
          /\b(?:selected|this)\s+(?:requirement|requirements|text|paragraph|section|wording)\b/i.test(
            trimmed,
          ))
      if (selectionEdit) {
        return buildContextualEditResponse(request, baseDoc)
      }

      const requirementResponse = buildRequirementProposal(request, baseDoc, trimmed)
      if (requirementResponse) {
        return requirementResponse
      }

      // Contextual Edit (from "Edit with AI" or attached selectedContext chip)
      if (request.contextualAction || request.selectedContext) {
        return buildContextualEditResponse(request, baseDoc)
      }

      if (request.quickAction === 'improve') {
        return {
          kind: 'informational',
          assistantMessage:
            'Select any text or section in the Spec and click "Edit with AI" (or mention the section name) to review a targeted improvement proposal.',
        }
      }

      // Honest prototype fallback for general prompts
      return {
        kind: 'informational',
        assistantMessage: `Noted "${trimmed}". In this prototype assistant, select a specific paragraph and choose "Edit with AI" for targeted proposals, or ask about specific sections in ${request.project.name}.`,
      }
    },
  }
}

export const mockPrdAssistantService: PrdAssistantService = createMockPrdAssistantService()
