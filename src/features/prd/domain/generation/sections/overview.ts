import type { ResolvedPrdContext } from '../project-context'

/**
 * Overview: what the product is, who it serves, the problem it addresses, the
 * confirmed objectives and the scope boundaries. Goals and success criteria are
 * folded in here instead of keeping a separate top-level section.
 */

function asSentence(value: string): string {
  const normalized = value.trim().replace(/\s+/g, ' ')
  if (!normalized) {
    return ''
  }
  const capitalized = normalized.charAt(0).toLocaleUpperCase() + normalized.slice(1)
  return /[.!?]$/.test(capitalized) ? capitalized : `${capitalized}.`
}

function lowerFirst(value: string): string {
  return value ? value.charAt(0).toLocaleLowerCase() + value.slice(1) : value
}

function stripEndPunctuation(value: string): string {
  return value.trim().replace(/[.!?]+$/, '')
}

function audienceValues(context: ResolvedPrdContext): string[] {
  return Array.from(
    new Set(
      context.facts
        .filter((fact) => fact.isAudience)
        .map((fact) => stripEndPunctuation(fact.value))
        .filter(Boolean),
    ),
  )
}

function outcomeValues(context: ResolvedPrdContext): string[] {
  return Array.from(
    new Set(
      context.facts
        .filter((fact) => fact.isOutcome)
        .map((fact) => stripEndPunctuation(fact.value))
        .filter(Boolean),
    ),
  )
}

function implementationScopeSentence(context: ResolvedPrdContext): string {
  const capabilities = context.capabilities
  const platform =
    capabilities.platform === 'web'
      ? 'a web application'
      : capabilities.platform === 'mobile'
        ? 'a mobile application'
        : capabilities.platform === 'cross-platform'
          ? 'a cross-platform application'
          : null
  const persistence = capabilities.persistence
  const storageSentence =
    persistence.length === 0
      ? ''
      : `Confirmed persistence: ${persistence
          .map((item) =>
            item.technology
              ? `${item.technology.technologyName} (${item.kind.replace(/-/g, ' ')})`
              : item.kind.replace(/-/g, ' '),
          )
          .join(', ')}.`
  const serverSentence = capabilities.serverApplication
    ? 'Server-side application logic is confirmed by the selected backend technology.'
    : capabilities.managedBackend
      ? `Application services are provided by ${capabilities.managedBackend.technologyName}; no custom server layer is confirmed.`
      : ''
  const parts = [
    platform ? `${context.projectName} is built as ${platform}.` : '',
    serverSentence,
    storageSentence,
  ].filter(Boolean)
  return parts.join(' ')
}

function platformLabel(context: ResolvedPrdContext): string {
  switch (context.capabilities.platform) {
    case 'web':
      return 'web application'
    case 'mobile':
      return 'mobile application'
    case 'cross-platform':
      return 'cross-platform application'
    default:
      return ''
  }
}

export function buildOverviewContent(context: ResolvedPrdContext, sectionNumber: number): string {
  const sections: string[] = []
  const audience = audienceValues(context)
  const outcomes = outcomeValues(context)
  let subsection = 0
  const heading = (title: string) => `### ${sectionNumber}.${++subsection} ${title}`

  const summary = context.projectSummary.trim()
  const idea = context.ideaText.trim()
  const summaryAddsContext =
    summary.length > 0 &&
    summary.toLocaleLowerCase() !== idea.toLocaleLowerCase() &&
    !idea.toLocaleLowerCase().includes(summary.toLocaleLowerCase()) &&
    summary.split(/\s+/).length >= 8
  const purposeParagraph = [asSentence(idea), summaryAddsContext ? asSentence(summary) : '']
    .filter(Boolean)
    .join(' ')

  const userParagraph =
    audience.length > 0
      ? `${context.projectName} is intended for ${lowerFirst(stripEndPunctuation(audience[0]!))}.${
          audience.length > 1 ? ` ${asSentence(audience.slice(1).join('; '))}` : ''
        }`
      : ''

  const objectiveParagraph =
    outcomes.length > 0
      ? outcomes.map((outcome) => `The first release aims to ${lowerFirst(outcome)}.`).join(' ')
      : ''

  sections.push(
    [
      heading('Product summary'),
      purposeParagraph || asSentence(context.projectSummary),
      userParagraph,
      objectiveParagraph,
      implementationScopeSentence(context),
    ]
      .filter(Boolean)
      .join('\n\n'),
  )

  if (audience.length > 0 || context.discoveryAnalysis) {
    const parts: string[] = [heading('Target users and problem')]
    if (audience.length > 0) {
      parts.push(audience.map((value) => `- ${asSentence(value)}`).join('\n'))
    }
    if (context.discoveryAnalysis) {
      parts.push(`Discovery framing: ${asSentence(context.discoveryAnalysis)}`)
    }
    sections.push(parts.join('\n'))
  }

  const successCriteria = context.facts.filter(
    (fact) =>
      !fact.isAudience &&
      !fact.isOutcome &&
      /success|metric|measure|kpi/i.test(`${fact.prompt} ${fact.value}`),
  )
  if (outcomes.length > 0 || successCriteria.length > 0) {
    const parts: string[] = [heading('Objectives and success criteria')]
    if (outcomes.length > 0) {
      parts.push(
        `**Product objectives**\n${outcomes.map((value) => `- ${asSentence(value)}`).join('\n')}`,
      )
    }
    if (successCriteria.length > 0) {
      parts.push(
        `**Success criteria**\n${successCriteria.map((fact) => `- ${asSentence(fact.value)}`).join('\n')}`,
      )
    }
    sections.push(parts.join('\n\n'))
  }

  const scopeGroups =
    context.modules.length > 0
      ? context.modules
          .map((module) => {
            const count = context.features.filter(
              (feature) => feature.parentId === module.id,
            ).length
            return `- ${module.title}: ${count} confirmed feature${count === 1 ? '' : 's'}.`
          })
          .join('\n')
      : context.features.length > 0
        ? `- ${context.features.length} confirmed feature${context.features.length === 1 ? '' : 's'} outside a named group.`
        : '- No feature is confirmed for the first release.'

  const platform = platformLabel(context)
  const scopeFacts = [
    platform ? `**Platform:** ${platform}.` : '',
    context.capabilities.serverApplication
      ? '**Server-side logic:** confirmed.'
      : context.capabilities.managedBackend
        ? `**Server-side logic:** provided by ${context.capabilities.managedBackend.technologyName}.`
        : '',
    context.capabilities.persistence.length > 0
      ? `**Persistence:** ${context.capabilities.persistence
          .map((item) => item.technology?.technologyName ?? item.kind.replace(/-/g, ' '))
          .join(', ')}`
      : '',
    context.capabilities.integrations.length > 0
      ? `**External integrations:** ${context.capabilities.integrations.map((item) => item.technologyName).join(', ')}`
      : '',
  ].filter(Boolean)
  const outOfScopeList =
    context.scopeExclusions.length > 0
      ? `\n\n**Out of scope**\n${context.scopeExclusions
          .map(
            (exclusion) =>
              `- ${stripEndPunctuation(exclusion.title)}${exclusion.reason.trim() ? ` — ${stripEndPunctuation(exclusion.reason)}` : ''}.`,
          )
          .join('\n')}`
      : ''
  sections.push(
    [
      heading('Scope boundaries'),
      `**Included in the first release**\n${scopeGroups}${outOfScopeList}`,
      ...(scopeFacts.length > 0 ? [scopeFacts.join('\n')] : []),
    ].join('\n\n'),
  )

  return sections.join('\n\n')
}
