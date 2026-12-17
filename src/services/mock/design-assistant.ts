import type { DesignElementTarget } from '@/features/design/domain/content-editing'
import {
  deleteDesignElement,
  deriveDesignElementId,
  describeDesignElementTarget,
  findElementByText,
  firstHeadingTarget,
  inspectDesignHtml,
  normalizeElementText,
  patchDesignElementText,
} from '@/features/design/domain/content-editing'
import type {
  DesignAssistantOutcome,
  DesignAssistantRequest,
  DesignAssistantResponse,
} from '@/services/design-assistant'
import { DesignAssistantError } from '@/services/design-assistant'

function wait(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve()
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DesignAssistantError('cancelled', 'The design request was cancelled.'))
      return
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    const onAbort = () => {
      clearTimeout(timer)
      reject(new DesignAssistantError('cancelled', 'The design request was cancelled.'))
    }
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

function isReviewInstruction(instruction: string): boolean {
  return /^\s*(?:please\s+)?(?:review|check|analyse|analyze|explain|inspect|audit|suggest|what|how|is|are|does|do)\b/i.test(
    instruction,
  )
}

function isDeleteInstruction(instruction: string): boolean {
  return /\b(?:delete|remove|hide|drop)\b/i.test(instruction)
}

function extractReplacementText(instruction: string): string | null {
  const quoted = instruction.match(/["“'‘]([^"”'’]+)["”'’]/)
  if (quoted && quoted[1]?.trim()) return quoted[1].trim()
  const toMatch = instruction.match(
    /\b(?:change|set|update|rename|replace|write)\b[\s\S]*?\bto\s+(.+)$/i,
  )
  if (!toMatch) return null
  const cleaned = toMatch[1]!
    .trim()
    .replace(/^["“'‘]|["”'’]$/g, '')
    .replace(/[.!]$/, '')
    .trim()
  return cleaned.length > 0 ? cleaned : null
}

function extractRemovalTarget(instruction: string): string | null {
  const quoted = instruction.match(/["“'‘]([^"”'’]+)["”'’]/)
  if (quoted && quoted[1]?.trim()) return quoted[1].trim()
  const plain = instruction.match(
    /\b(?:delete|remove|hide|drop)\b\s+(?:the\s+|this\s+|that\s+)?(.+)$/i,
  )
  if (!plain) return null
  const cleaned = plain[1]!.trim().replace(/[.!]$/, '').trim()
  return cleaned.length > 0 ? cleaned : null
}

function frameSummary(html: string, screenName: string, projectName: string): string {
  const snapshot = inspectDesignHtml(html)
  const parts = [
    `${snapshot.headingCount} heading${snapshot.headingCount === 1 ? '' : 's'}`,
    `${snapshot.buttonCount} button${snapshot.buttonCount === 1 ? '' : 's'} or links`,
    `${snapshot.cardCount} card${snapshot.cardCount === 1 ? '' : 's'}`,
    `${snapshot.imageCount} image${snapshot.imageCount === 1 ? '' : 's'} or icons`,
  ]
  return `Reviewed ${screenName} in ${projectName}. The screen contains ${parts.join(', ')}.`
}

function targetFromRequest(request: DesignAssistantRequest): DesignElementTarget | null {
  const context = request.context
  const elementId = request.elementId ?? context?.elementId ?? null
  const path = request.elementPath ?? context?.elementPath ?? undefined
  const tag = request.elementTag ?? context?.elementTag ?? undefined
  const signature = request.elementSignature ?? context?.elementSignature ?? undefined
  if (!elementId && (!path || path.length === 0)) return null
  return {
    elementId,
    path,
    tag,
    signature,
  }
}

function errorForOutcome(outcome: DesignAssistantOutcome): DesignAssistantError {
  switch (outcome) {
    case 'offline':
      return new DesignAssistantError(
        'offline',
        'You appear to be offline. Check your connection and retry.',
      )
    case 'insufficient-usage':
      return new DesignAssistantError(
        'insufficient-usage',
        'You have reached the Design usage limit for this plan.',
        true,
      )
    case 'limited':
    case 'failed':
    default:
      return new DesignAssistantError(
        'failed',
        "Couldn't complete the design revision. Your Design is unchanged.",
      )
  }
}

export async function mockDesignAssistantSendInstruction(
  request: DesignAssistantRequest,
): Promise<DesignAssistantResponse> {
  if (request.signal?.aborted) {
    throw new DesignAssistantError('cancelled', 'The design request was cancelled.')
  }
  const instruction = request.instruction.trim()
  if (!instruction) {
    throw new DesignAssistantError('validation', 'Enter an instruction for the design revision.')
  }
  const screen = request.screens.find((candidate) => candidate.id === request.screenId)
  if (!screen || !screen.html) {
    throw new DesignAssistantError(
      'validation',
      'The selected Design screen is no longer available. No changes were applied.',
    )
  }
  const currentHtml = screen.html

  if (request.simulateOutcome) {
    await wait(request.delayMs ?? 450, request.signal)
    throw errorForOutcome(request.simulateOutcome)
  }

  const screenId = screen.id
  const screenName = screen.name
  const review = isReviewInstruction(instruction)

  if (request.scope === 'element') {
    const target = targetFromRequest(request)
    if (!target) {
      await wait(request.delayMs ?? 450, request.signal)
      return {
        kind: 'informational',
        assistantMessage: `The selected element in ${screenName} is no longer available. Select it again and retry. No changes were applied.`,
        proposal: null,
        limited: true,
      }
    }
    const description = describeDesignElementTarget(currentHtml, target)
    if (!description.ok) {
      await wait(request.delayMs ?? 450, request.signal)
      return {
        kind: 'informational',
        assistantMessage: `The selected element in ${screenName} is no longer available. No changes were applied.`,
        proposal: null,
        limited: true,
      }
    }
    const label =
      request.elementLabel?.trim() ||
      normalizeElementText(description.text).slice(0, 40) ||
      request.context?.elementLabel ||
      description.tag

    if (review) {
      await wait(request.delayMs ?? 450, request.signal)
      const snapshot = inspectDesignHtml(currentHtml)
      const editNote = description.textEditable
        ? 'The selected element can be edited as plain text.'
        : 'The selected element has mixed content, so direct text editing is unavailable.'
      return {
        kind: 'informational',
        assistantMessage: `Reviewed ${label} (${description.tag}) in ${screenName}. ${editNote} The screen contains ${snapshot.headingCount} headings, ${snapshot.buttonCount} buttons or links, and ${snapshot.cardCount} cards.`,
        proposal: null,
      }
    }

    if (isDeleteInstruction(instruction)) {
      const result = deleteDesignElement(currentHtml, target)
      await wait(request.delayMs ?? 450, request.signal)
      if (!result.ok) {
        return {
          kind: 'informational',
          assistantMessage: `${result.error} No changes were applied.`,
          proposal: null,
          limited: true,
        }
      }
      const assistantSummary = `Remove ${label} from ${screenName}.`
      const nowIso = new Date().toISOString()
      return {
        kind: 'proposal',
        assistantMessage: `Proposed changes to ${screenName}: ${assistantSummary} Review before applying.`,
        proposal: {
          id: `designprop_${request.projectId}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          projectId: request.projectId,
          target: 'design',
          baseVersionId: request.versionId,
          screenId,
          scope: 'element',
          elementId: target.elementId ?? null,
          elementLabel: label,
          instruction,
          assistantSummary,
          proposedScreens: [{ id: screenId, html: result.html }],
          status: 'ready',
          createdAt: nowIso,
        },
      }
    }

    const newText = extractReplacementText(instruction)
    if (newText !== null) {
      if (!description.textEditable) {
        await wait(request.delayMs ?? 450, request.signal)
        return {
          kind: 'informational',
          assistantMessage:
            'The selected element contains mixed content and cannot be edited as plain text safely. No changes were proposed.',
          proposal: null,
          limited: true,
        }
      }
      const result = patchDesignElementText(currentHtml, target, newText, {
        assignId: deriveDesignElementId(screenId, target),
      })
      await wait(request.delayMs ?? 450, request.signal)
      if (!result.ok) {
        return {
          kind: 'informational',
          assistantMessage: `${result.error} No changes were proposed.`,
          proposal: null,
          limited: true,
        }
      }
      const assistantSummary = `Update ${label} in ${screenName}.`
      const nowIso = new Date().toISOString()
      return {
        kind: 'proposal',
        assistantMessage: `Proposed changes to ${screenName}: ${assistantSummary} Review before applying.`,
        proposal: {
          id: `designprop_${request.projectId}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          projectId: request.projectId,
          target: 'design',
          baseVersionId: request.versionId,
          screenId,
          scope: 'element',
          elementId: result.elementId ?? target.elementId ?? null,
          elementLabel: label,
          instruction,
          assistantSummary,
          proposedScreens: [{ id: screenId, html: result.html }],
          status: 'ready',
          createdAt: nowIso,
        },
      }
    }

    await wait(request.delayMs ?? 450, request.signal)
    return {
      kind: 'informational',
      assistantMessage:
        'The prototype assistant can change text or remove the selected element. State the exact replacement text, for example: Change the label to "Featured Products". No changes were proposed.',
      proposal: null,
      limited: true,
    }
  }

  // Frame-level instructions.
  if (review) {
    await wait(request.delayMs ?? 450, request.signal)
    return {
      kind: 'informational',
      assistantMessage: frameSummary(currentHtml, screenName, request.projectName),
      proposal: null,
    }
  }

  if (isDeleteInstruction(instruction)) {
    const text = extractRemovalTarget(instruction)
    const match = text ? findElementByText(currentHtml, text) : null
    await wait(request.delayMs ?? 450, request.signal)
    if (!match) {
      return {
        kind: 'informational',
        assistantMessage: `No element matching "${text ?? instruction}" was found in ${screenName}. No changes were proposed.`,
        proposal: null,
        limited: true,
      }
    }
    const result = deleteDesignElement(currentHtml, match.target)
    if (!result.ok) {
      return {
        kind: 'informational',
        assistantMessage: `${result.error} No changes were applied.`,
        proposal: null,
        limited: true,
      }
    }
    const assistantSummary = `Remove "${normalizeElementText(match.target.signature ?? 'element').slice(0, 40)}" from ${screenName}.`
    return {
      kind: 'proposal',
      assistantMessage: `Proposed changes to ${screenName}: ${assistantSummary} Review before applying.`,
      proposal: {
        id: `designprop_${request.projectId}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        projectId: request.projectId,
        target: 'design',
        baseVersionId: request.versionId,
        screenId,
        scope: 'frame',
        elementId: null,
        instruction,
        assistantSummary,
        proposedScreens: [{ id: screenId, html: result.html }],
        status: 'ready',
        createdAt: new Date().toISOString(),
      },
    }
  }

  if (/\b(?:heading|title|h1|h2|h3)\b/i.test(instruction) && /\bto\b/i.test(instruction)) {
    const newText = extractReplacementText(instruction)
    const heading = firstHeadingTarget(currentHtml)
    await wait(request.delayMs ?? 450, request.signal)
    if (!newText) {
      return {
        kind: 'informational',
        assistantMessage:
          'State the exact replacement heading text, for example: Change the heading to "Featured Products". No changes were proposed.',
        proposal: null,
        limited: true,
      }
    }
    if (!heading) {
      return {
        kind: 'informational',
        assistantMessage: `${screenName} has no heading to update. No changes were proposed.`,
        proposal: null,
        limited: true,
      }
    }
    const result = patchDesignElementText(currentHtml, heading, newText, {
      assignId: deriveDesignElementId(screenId, heading),
    })
    if (!result.ok) {
      return {
        kind: 'informational',
        assistantMessage: `${result.error} No changes were proposed.`,
        proposal: null,
        limited: true,
      }
    }
    const assistantSummary = `Update the heading in ${screenName}.`
    return {
      kind: 'proposal',
      assistantMessage: `Proposed changes to ${screenName}: ${assistantSummary} Review before applying.`,
      proposal: {
        id: `designprop_${request.projectId}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        projectId: request.projectId,
        target: 'design',
        baseVersionId: request.versionId,
        screenId,
        scope: 'frame',
        elementId: result.elementId ?? heading.elementId ?? null,
        instruction,
        assistantSummary,
        proposedScreens: [{ id: screenId, html: result.html }],
        status: 'ready',
        createdAt: new Date().toISOString(),
      },
    }
  }

  await wait(request.delayMs ?? 450, request.signal)
  return {
    kind: 'informational',
    assistantMessage: `The prototype assistant can make bounded text changes or removals on ${screenName}, but it cannot reorganize the full screen layout. No changes were proposed.`,
    proposal: null,
    limited: true,
  }
}

export const mockDesignAssistantService = {
  sendInstruction: mockDesignAssistantSendInstruction,
}
