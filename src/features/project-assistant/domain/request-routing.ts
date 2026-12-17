import type { ProjectAssistantArtifactTarget } from '@/schemas/project-assistant'

export type AssistantRoutingDecision =
  | { kind: 'target'; target: ProjectAssistantArtifactTarget; explicit: boolean }
  | {
      kind: 'clarify'
      message: string
      options: ProjectAssistantArtifactTarget[]
    }

const TARGET_LABELS: Record<ProjectAssistantArtifactTarget, string> = {
  prd: 'Spec',
  ac: 'Acceptance Criteria',
  design: 'Design',
  tasks: 'Build',
}

function targetLabel(target: ProjectAssistantArtifactTarget): string {
  return TARGET_LABELS[target]
}

function mentionedTargets(instruction: string): Set<ProjectAssistantArtifactTarget> {
  const mentions = new Set<ProjectAssistantArtifactTarget>()
  const text = instruction.toLowerCase()
  if (/\b(?:spec|specification)\b/i.test(text)) mentions.add('prd')
  if (/\bacceptance criteria\b|\bcriteria\b/i.test(text)) mentions.add('ac')
  if (/\b(?:build plan|implementation tasks?|build tasks?|task plan)\b/i.test(text)) {
    mentions.add('tasks')
  } else if (
    /\btasks?\b/i.test(text) &&
    /\b(?:split|break|add|remove|create|update)\b/i.test(text)
  ) {
    mentions.add('tasks')
  }
  // "design requirements" often refers to the Spec requirements, so it is
  // treated as ambiguous instead of a confident Design mention.
  const designRequirementsPhrase = /\bdesign\s+requirements?\b/i.test(text)
  if (
    !designRequirementsPhrase &&
    (/\b(?:design|screen|layout|frame)\b/i.test(text) || /\b(?:redesign|wireframe)\b/i.test(text))
  ) {
    mentions.add('design')
  }
  if (designRequirementsPhrase) {
    mentions.add('prd')
    mentions.add('design')
  }
  return mentions
}

function hasActionIntent(instruction: string): boolean {
  return /^(?:please\s+|can you\s+|could you\s+)?(?:update|change|revise|edit|rewrite|fix|clarify|add|remove|delete|split|redesign|modify|adjust|improve|align|reorganize|make)\b/i.test(
    instruction.trim(),
  )
}

export function resolveAssistantRequestTarget(input: {
  instruction: string
  activeTarget: ProjectAssistantArtifactTarget
  availableTargets: Record<ProjectAssistantArtifactTarget, boolean>
}): AssistantRoutingDecision {
  const instruction = input.instruction.trim()
  const active = input.activeTarget
  if (!instruction) return { kind: 'target', target: active, explicit: true }

  const mentions = mentionedTargets(instruction)
  const nonActive = [...mentions].filter((target) => target !== active)

  if (
    mentions.has('prd') &&
    mentions.has('design') &&
    /\bdesign\s+requirements?\b/i.test(instruction)
  ) {
    return {
      kind: 'clarify',
      message: 'Do you want to update the Spec requirements or the Design?',
      options: ['prd', 'design'],
    }
  }

  if (nonActive.length > 1) {
    const optionLabels = nonActive.map(targetLabel).join(' or ')
    return {
      kind: 'clarify',
      message: `Do you want to update the ${optionLabels}?`,
      options: nonActive,
    }
  }

  // Mentioning the active artifact alongside another artifact is a normal
  // active-workspace request (for example, comparing AC with the Spec).
  if (mentions.has(active)) {
    return { kind: 'target', target: active, explicit: false }
  }

  if (nonActive.length === 1 && hasActionIntent(instruction)) {
    const target = nonActive[0]!
    return { kind: 'target', target, explicit: true }
  }

  return { kind: 'target', target: active, explicit: false }
}

export function describeAssistantTarget(target: ProjectAssistantArtifactTarget): string {
  return targetLabel(target)
}
