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
  let subsection = 0
  const heading = (title: string) => `### ${sectionNumber}.${++subsection} ${title}`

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
  if (functional.length > 0) {
    sections.push([heading('Functional requirements'), functional.join('\n')].join('\n'))
  }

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
    if (fact.isRule || !fact.isConstraint) {
      const normalized = sentence(fact.value)
      if (normalized) {
        ruleStatements.add(normalized)
      }
    }
  }
  if (ruleStatements.size > 0) {
    sections.push(
      [
        heading('Business rules and validation'),
        Array.from(ruleStatements)
          .map((statement) => `- ${statement}`)
          .join('\n'),
      ].join('\n'),
    )
  }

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
  if (constraints.size > 0) {
    sections.push(
      [
        heading('Non-functional and technical constraints'),
        Array.from(constraints)
          .map((statement) => `- ${statement}`)
          .join('\n'),
      ].join('\n'),
    )
  }

  const integrationLines: string[] = []
  for (const integration of capabilities.integrations) {
    integrationLines.push(
      `- ${integration.technologyName}: ${sentence(
        integration.description || integration.rationale || 'confirmed external integration',
      )}`,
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
  if (integrationLines.length > 0) {
    sections.push([heading('Integrations'), integrationLines.join('\n')].join('\n'))
  }

  const exclusionLines = [
    ...context.exclusions.map((value) => `- ${sentence(value)}`),
    ...context.excludedFeatures.map(
      (feature) =>
        `- ${feature.title} is not part of the first release; it stays excluded until a later decision confirms it.`,
    ),
  ]
  if (exclusionLines.length > 0) {
    sections.push(
      [heading('Confirmed exclusions'), Array.from(new Set(exclusionLines)).join('\n')].join('\n'),
    )
  }

  if (context.unresolved.length > 0) {
    sections.push(
      [heading('Open questions'), context.unresolved.map((value) => `- ${value}`).join('\n')].join(
        '\n',
      ),
    )
  }

  return sections.join('\n\n')
}
