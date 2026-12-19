import { buildFeatureSpecifications, type FeatureSpecification } from '../feature-spec'
import type { ResolvedPrdContext } from '../project-context'

/**
 * User Flow: actual interaction rather than a feature list. Steps are derived
 * from the confirmed features and their action type, and only confirmed rules
 * become decision points.
 */

function safeDiagramLabel(value: string): string {
  return (
    value
      .replace(/[\r\n"<>[\]{}|\\`]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 52) || 'Confirmed step'
  )
}

function stepFor(spec: FeatureSpecification): string {
  const inputs = spec.children.map((child) => child.title)
  const inputClause = inputs.length > 0 ? ` with the confirmed inputs (${inputs.join('; ')})` : ''
  switch (spec.action) {
    case 'capture':
      return `${spec.node.title}: the user provides the confirmed input${inputClause}, then submits the result.`
    case 'configure':
      return `${spec.node.title}: the user adjusts the confirmed configuration${inputClause}, then saves it.`
    case 'review':
      return `${spec.node.title}: the user opens the confirmed view and inspects the confirmed content.`
    case 'produce':
      return `${spec.node.title}: the user requests the derived output from the confirmed records.`
    case 'coordinate':
      return `${spec.node.title}: the user reviews the record state and applies a supported transition.`
    case 'interact':
      return `${spec.node.title}: the user performs the confirmed interaction against the client state.`
    case 'persistence':
      return `${spec.node.title}: the confirmed state is written to and restored from the confirmed device storage.`
    default:
      return `${spec.node.title}: the confirmed interaction is not sequenced in the feature canvas yet.`
  }
}

const SCREEN_BY_ACTION: Record<FeatureSpecification['action'], string> = {
  capture: 'input screen',
  configure: 'configuration screen',
  review: 'reading view',
  produce: 'output action',
  coordinate: 'review and state-change view',
  interact: 'interactive view',
  persistence: 'state persistence flow',
  unspecified: 'screen to be confirmed',
}

export function buildUserFlowContent(context: ResolvedPrdContext, sectionNumber: number): string {
  const specs = buildFeatureSpecifications(context)
  const rules = context.facts.filter(
    (fact) =>
      fact.isRule &&
      !fact.isAudience &&
      !fact.isOutcome &&
      !fact.isIntegration &&
      !fact.isExclusion,
  )
  const sections: string[] = []

  const guestStatement = context.facts.find((fact) =>
    /\bwithout (?:creating|requiring) an account\b|\bguest (?:booking|checkout)\b/i.test(
      fact.value,
    ),
  )
  const entry = context.capabilities.authentication
    ? guestStatement
      ? `Visitors start on ${context.projectName} without an account for the confirmed guest path, while administrators sign in before they reach the restricted surfaces.`
      : `The user signs in to ${context.projectName} and reaches the confirmed application surfaces.`
    : `The user opens ${context.projectName}; no sign-in step is part of the confirmed scope.`
  const steps = specs.slice(0, 6).map((spec) => stepFor(spec))
  const flowNarrative = [entry, '', ...steps.map((step, index) => `${index + 1}. ${step}`)].join(
    '\n',
  )
  const completion = specs.some((spec) => spec.action === 'review')
    ? 'The flow completes when the confirmed records are stored and the reading views show the updated state.'
    : 'The flow completes when the last confirmed step has produced its record or configuration change and the confirmed verification step, if any, accepts it.'

  const diagramLines = [
    'flowchart TD',
    `  open["${safeDiagramLabel(`Open ${context.projectName}`)}"]`,
  ]
  if (steps.length === 0) {
    diagramLines.push(
      `  open --> pending["${safeDiagramLabel('Confirmed interaction awaits feature detail')}"]`,
    )
  } else {
    const stepSpecs = specs.slice(0, steps.length)
    const labels = stepSpecs.map((spec) => safeDiagramLabel(spec.node.title))
    const captureWithRules = stepSpecs.findIndex(
      (spec) => spec.action === 'capture' && spec.confirmedRules.length > 0,
    )
    const decisionIndex =
      captureWithRules >= 0
        ? captureWithRules
        : stepSpecs.findIndex((spec) => spec.confirmedRules.length > 0)
    let cursor = 'open'
    for (let index = 0; index < labels.length; index += 1) {
      const nodeId = `step${index + 1}`
      if (cursor === 'rules') {
        diagramLines.push(`  ${cursor} -->|Yes| ${nodeId}["${labels[index] ?? 'Confirmed step'}"]`)
      } else {
        diagramLines.push(`  ${cursor} --> ${nodeId}["${labels[index] ?? 'Confirmed step'}"]`)
      }
      if (index === decisionIndex) {
        diagramLines.push(
          `  ${nodeId} --> rules{"${safeDiagramLabel('Confirmed rules satisfied?')}"}`,
        )
        diagramLines.push(
          '  rules -->|No| retry["Keep the entered values and show the rule that failed"]',
        )
        diagramLines.push(`  retry --> ${nodeId}`)
        cursor = 'rules'
      } else {
        cursor = nodeId
      }
    }
    diagramLines.push(`  ${cursor} --> done["${safeDiagramLabel('Confirmed outcome available')}"]`)
  }

  sections.push(
    [
      `### ${sectionNumber}.1 Primary flow`,
      flowNarrative,
      '```mermaid',
      diagramLines.join('\n'),
      '```',
      completion,
    ].join('\n\n'),
  )

  const alternativeLines: string[] = []
  if (rules.length > 0) {
    alternativeLines.push(
      `- Validation path: when a confirmed rule fails (${rules
        .slice(0, 2)
        .map((rule) => rule.value.replace(/[.!?]+$/, ''))
        .join(
          '; ',
        )}), the entered values are kept and the failing rule is explained instead of saving the record.`,
    )
  }
  if (specs.some((spec) => spec.action === 'review')) {
    alternativeLines.push(
      '- Empty state: a reading view shows an explicit empty state when no confirmed record matches the current scope.',
    )
  }
  for (const fact of context.facts) {
    if (fact.isAudience || fact.isOutcome || fact.isIntegration || fact.isExclusion) {
      continue
    }
    if (
      /\b(owners?|administrators?|admins?|operators?|staff|managers?)\b[^.]{0,24}\b(review|reviews|verify|verifies|confirm|confirms|approve|approves|manage|manages|update|updates|publish|publishes|resolve|resolves)\b/i.test(
        fact.value,
      )
    ) {
      alternativeLines.push(`- Additional confirmed path: ${fact.value.replace(/[.!?]+$/, '')}.`)
    }
  }
  sections.push(
    [
      `### ${sectionNumber}.2 Alternative and completion paths`,
      alternativeLines.length > 0
        ? alternativeLines.join('\n')
        : '- No alternative path is confirmed beyond the primary flow described above.',
    ].join('\n'),
  )

  const screenLines =
    context.modules.length > 0
      ? context.modules.flatMap((module) => {
          const moduleSpecs = specs.filter((spec) => spec.node.parentId === module.id)
          if (moduleSpecs.length === 0) {
            return []
          }
          return [
            `- **${module.title}:** ${moduleSpecs
              .map((spec) => `${spec.node.title} (${SCREEN_BY_ACTION[spec.action]})`)
              .join(', ')}.`,
          ]
        })
      : specs.map((spec) => `- ${spec.node.title} (${SCREEN_BY_ACTION[spec.action]}).`)
  sections.push(
    [
      `### ${sectionNumber}.3 Entry points and screens`,
      screenLines.length > 0 ? screenLines.join('\n') : '- No product surface is confirmed yet.',
    ].join('\n'),
  )

  if (context.wireframeScreens.length > 0) {
    const savedScreenLines = context.wireframeScreens.map((screen) => {
      const sectionTitles = screen.sections.map((section) => section.title).filter(Boolean)
      const sectionsCopy =
        sectionTitles.length > 0 ? sectionTitles.join(', ') : 'no sections confirmed'
      return `- **${screen.name}** (${screen.pageId}): ${sectionsCopy}.`
    })
    sections.push(
      [
        `### ${sectionNumber}.4 Saved wireframe screens`,
        'The saved Wireframe structure for this project defines these screens and their sections:',
        '',
        savedScreenLines.join('\n'),
      ].join('\n'),
    )
  }

  return sections.join('\n\n')
}
