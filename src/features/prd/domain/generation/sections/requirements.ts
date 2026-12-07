import { buildFeatureSpecifications } from '../feature-spec'
import type { ResolvedPrdContext } from '../project-context'

/**
 * Requirements: concrete product needs (functional behaviour, business rules,
 * validation, technical constraints, integrations, exclusions) rather than
 * generic quality statements.
 */

function sentence(value: string): string {
  const normalized = value
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[.!?]+$/, '')
  return normalized ? `${normalized.charAt(0).toLocaleUpperCase()}${normalized.slice(1)}.` : ''
}

function lowerFirst(value: string): string {
  return value ? value.charAt(0).toLocaleLowerCase() + value.slice(1) : value
}

export function buildRequirementsContent(
  context: ResolvedPrdContext,
  sectionNumber: number,
): string {
  const specs = buildFeatureSpecifications(context)
  const sections: string[] = []

  const functional = specs.map((spec) => {
    const description = spec.node.description.trim()
    const userAction = description.match(/^(?:the\s+)?users?\s+(.+)$/i)
    const statement = userAction
      ? `The product must let users ${lowerFirst(userAction[1]!.replace(/[.!?]+$/, ''))}.`
      : description
        ? `${sentence(description)}`
        : `The product must provide ${lowerFirst(spec.node.title)} within the ${spec.moduleTitle} group.`
    const inputs =
      spec.children.length > 0
        ? ` Confirmed inputs and steps: ${spec.children.map((child) => child.title.toLowerCase()).join(', ')}.`
        : ''
    return `- **${spec.node.title}:** ${statement}${inputs}`
  })

  sections.push(
    [
      `### ${sectionNumber}.1 Functional requirements`,
      functional.length > 0
        ? functional.join('\n')
        : '- No functional behaviour is confirmed for the first release.',
    ].join('\n'),
  )

  const ruleStatements = new Set<string>()
  for (const spec of specs) {
    const description = `${spec.node.description} ${spec.children.map((child) => child.description).join(' ')}`
    for (const statement of description.split(/(?<=[.!?])\s+/)) {
      if (
        /\b(must|should|only|cannot|never|reject|prevent|greater than|at least|required|unique)\b/i.test(
          statement,
        )
      ) {
        const normalized = sentence(statement)
        if (normalized) {
          ruleStatements.add(normalized)
        }
      }
    }
  }
  for (const fact of context.facts) {
    if (fact.isAudience || fact.isOutcome || fact.isExclusion || fact.isIntegration) {
      continue
    }
    // A confirmed Discovery decision is a product rule even when it is not phrased
    // as a validation rule; anything already reported as a constraint stays there.
    if (fact.isRule || !fact.isConstraint) {
      const normalized = sentence(fact.value)
      if (normalized) {
        ruleStatements.add(normalized)
      }
    }
  }

  sections.push(
    [
      `### ${sectionNumber}.2 Business rules and validation`,
      ruleStatements.size > 0
        ? Array.from(ruleStatements)
            .map((statement) => `- ${statement}`)
            .join('\n')
        : '- No explicit business rule or validation requirement is confirmed. Confirm required inputs, allowed values, and failure handling before implementation.',
    ].join('\n'),
  )

  const constraints = new Set<string>()
  for (const fact of context.facts) {
    if (!fact.isConstraint || fact.isIntegration) {
      continue
    }
    const normalized = sentence(fact.value)
    if (normalized && !ruleStatements.has(normalized)) {
      constraints.add(normalized)
    }
  }
  const capabilities = context.capabilities
  if (!capabilities.serverApplication && !capabilities.managedBackend) {
    constraints.add(
      'All application logic runs in the confirmed client application; no server-side execution is part of the confirmed scope.',
    )
  }
  if (capabilities.platform === 'web' || capabilities.platform === 'cross-platform') {
    constraints.add(
      'The confirmed surfaces must remain usable across the responsive viewport range supported by the selected client technology.',
    )
  }
  if (capabilities.persistence.some((item) => item.kind === 'browser-local-storage')) {
    constraints.add(
      'Confirmed persisted state must survive a page refresh and be readable after the application reloads.',
    )
  }
  if (capabilities.authentication) {
    constraints.add(
      'Product data must be scoped to the confirmed signed-in account before it is read or written.',
    )
  }
  if (!capabilities.authentication) {
    constraints.add(
      'No account boundary is confirmed for the first release; do not add sign-in or credential handling to the scope.',
    )
  }

  sections.push(
    [
      `### ${sectionNumber}.3 Non-functional and technical constraints`,
      Array.from(constraints)
        .map((statement) => `- ${statement}`)
        .join('\n') ||
        '- No measurable non-functional target is confirmed. Define privacy, security, reliability, and performance targets before release.',
    ].join('\n'),
  )

  const integrationLines: string[] = []
  for (const integration of capabilities.integrations) {
    integrationLines.push(
      `- ${integration.technologyName}: ${sentence(
        integration.description || integration.rationale || 'confirmed external integration',
      )} The request and response contract must be confirmed before implementation.`,
    )
  }
  if (capabilities.fileStorage) {
    integrationLines.push(
      `- ${capabilities.fileStorage.technologyName}: confirmed external file storage. Upload rules, ownership, and retention must follow the confirmed product scope.`,
    )
  }
  for (const fact of context.facts.filter((candidate) => candidate.isIntegration)) {
    const normalized = sentence(fact.value)
    if (normalized && !integrationLines.some((line) => line.includes(normalized))) {
      integrationLines.push(`- ${normalized}`)
    }
  }
  sections.push(
    [
      `### ${sectionNumber}.4 Integrations`,
      integrationLines.length > 0
        ? integrationLines.join('\n')
        : '- No external integration is included in the confirmed first-release scope.',
    ].join('\n'),
  )

  const exclusionLines = [
    ...context.exclusions.map((value) => `- ${sentence(value)}`),
    ...context.excludedFeatures.map(
      (feature) =>
        `- ${feature.title} is not part of the first release; it stays excluded until a later decision confirms it.`,
    ),
  ]
  sections.push(
    [
      `### ${sectionNumber}.5 Confirmed exclusions`,
      exclusionLines.length > 0
        ? Array.from(new Set(exclusionLines)).join('\n')
        : '- No capability was explicitly excluded from the confirmed first-release scope.',
    ].join('\n'),
  )

  sections.push(
    [
      `### ${sectionNumber}.6 Unresolved decisions`,
      context.unresolved.length > 0
        ? context.unresolved.map((value) => `- ${value}`).join('\n')
        : '- Every confirmed requirement is resolved against the selected planning artifacts.',
    ].join('\n'),
  )

  return sections.join('\n\n')
}
