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
          : 'an application whose target platform is not confirmed yet'
  const persistence = capabilities.persistence
  const storageSentence =
    persistence.length === 0
      ? 'No persistence capability is confirmed yet.'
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
      : 'No server-side application layer is confirmed, so the product logic stays in the client.'
  const boundaryWarning =
    persistence.some((item) => item.scope === 'server') &&
    !capabilities.serverApplication &&
    !capabilities.managedBackend
      ? ' The selected server database has no confirmed application server yet, so its access boundary stays open.'
      : ''
  return `${context.projectName} is built as ${platform}. ${serverSentence} ${storageSentence}${boundaryWarning}`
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
      return 'platform not confirmed'
  }
}

export function buildOverviewContent(context: ResolvedPrdContext, sectionNumber: number): string {
  const sections: string[] = []
  const audience = audienceValues(context)
  const outcomes = outcomeValues(context)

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
      : `The confirmed feature scope does not name a specific audience yet; the target users must be confirmed before the first release is scheduled.`

  const objectiveParagraph =
    outcomes.length > 0
      ? outcomes.map((outcome) => `The first release aims to ${lowerFirst(outcome)}.`).join(' ')
      : 'No measurable objective was confirmed in Discovery, so no success target is assumed.'

  sections.push(
    [
      `### ${sectionNumber}.1 Product summary`,
      purposeParagraph || asSentence(context.projectSummary),
      userParagraph,
      objectiveParagraph,
      implementationScopeSentence(context),
    ].join('\n\n'),
  )

  sections.push(
    [
      `### ${sectionNumber}.2 Target users and problem`,
      audience.length > 0
        ? audience.map((value) => `- ${asSentence(value)}`).join('\n')
        : '- The intended users are not described in the confirmed Discovery answers.',
      context.discoveryAnalysis
        ? `\nDiscovery framing: ${asSentence(context.discoveryAnalysis)}`
        : '\nNo additional discovery framing is recorded.',
    ].join('\n'),
  )

  const successCriteria = context.facts.filter(
    (fact) =>
      !fact.isAudience &&
      !fact.isOutcome &&
      /success|metric|measure|kpi/i.test(`${fact.prompt} ${fact.value}`),
  )
  sections.push(
    [
      `### ${sectionNumber}.3 Objectives and success criteria`,
      outcomes.length > 0
        ? `**Product objectives**\n${outcomes.map((value) => `- ${asSentence(value)}`).join('\n')}`
        : '**Product objectives**\n- No explicit objective was confirmed in Discovery.',
      successCriteria.length > 0
        ? `**Success criteria**\n${successCriteria.map((fact) => `- ${asSentence(fact.value)}`).join('\n')}`
        : '**Success criteria**\n- No measurable success criterion was confirmed. Target values and measurement windows are deliberately not invented.',
    ].join('\n\n'),
  )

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

  const scopeFacts = [
    `**Platform:** ${platformLabel(context)}.`,
    `**Server-side logic:** ${
      context.capabilities.serverApplication
        ? 'confirmed.'
        : context.capabilities.managedBackend
          ? `provided by ${context.capabilities.managedBackend.technologyName}.`
          : 'not part of the confirmed scope.'
    }`,
    `**Persistence:** ${
      context.capabilities.persistence.length > 0
        ? context.capabilities.persistence
            .map((item) => item.technology?.technologyName ?? item.kind.replace(/-/g, ' '))
            .join(', ')
        : 'not confirmed.'
    }`,
    `**External integrations:** ${
      context.capabilities.integrations.length > 0
        ? context.capabilities.integrations.map((item) => item.technologyName).join(', ')
        : 'none confirmed.'
    }`,
  ]
  sections.push(
    [
      `### ${sectionNumber}.4 Scope boundaries`,
      `**Included in the first release**\n${scopeGroups}`,
      scopeFacts.join('\n'),
    ].join('\n\n'),
  )

  return sections.join('\n\n')
}
