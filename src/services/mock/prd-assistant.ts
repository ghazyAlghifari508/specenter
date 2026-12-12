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

  if (targetBlockIdx < 0 || targetBlockIdx >= children.length) {
    return null
  }

  const targetBlock = children[targetBlockIdx]!
  if (targetBlock.type === 'heading' && !ctx.blockId) {
    return null
  }

  const originalText = extractPlainText(targetBlock).trim() || ctx.selectedText.trim()
  if (!originalText) {
    return null
  }

  const action = request.contextualAction ?? 'custom'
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

  const existingBlockId =
    typeof targetBlock.attrs?.blockId === 'string' ? targetBlock.attrs.blockId : undefined
  children[targetBlockIdx] = paragraphNode(transformed, existingBlockId)

  return {
    nextDoc: { ...doc, content: children },
    summary: `Prepared a targeted revision for ${ctx.sectionTitle} without modifying other sections.`,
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

      // Contextual Edit (from "Edit with AI" or attached selectedContext chip)
      if (request.contextualAction || request.selectedContext) {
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

      if (request.quickAction === 'improve') {
        return {
          kind: 'informational',
          assistantMessage:
            'Select any text or section in the Spec and click "Edit with AI" (or mention the section name) to review a targeted improvement proposal.',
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
      if (lower.includes('recurring')) {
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

      // Honest prototype fallback for general prompts
      return {
        kind: 'informational',
        assistantMessage: `Noted "${trimmed}". In this prototype assistant, select a specific paragraph and choose "Edit with AI" for targeted proposals, or ask about specific sections in ${request.project.name}.`,
      }
    },
  }
}

export const mockPrdAssistantService: PrdAssistantService = createMockPrdAssistantService()
