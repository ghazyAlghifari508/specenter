import { buildFeatureGroups, type FeatureSpecification } from '../feature-spec'
import type { ResolvedPrdContext } from '../project-context'

/**
 * Core Features: the substantive feature hierarchy. Confirmed Feature Canvas
 * descriptions and subfeatures are reused; each feature keeps its own purpose,
 * capabilities, confirmed rules and pending details, and features are grouped by
 * their confirmed canvas module.
 */

function featureBlock(spec: FeatureSpecification, heading: string): string {
  const blocks: string[] = [heading, spec.purpose]

  if (spec.capabilities.length > 0) {
    blocks.push(
      `**Capabilities**\n${spec.capabilities.map((capability) => `- ${capability}`).join('\n')}`,
    )
  }

  if (spec.confirmedRules.length > 0) {
    blocks.push(
      `**Confirmed rules and decisions**\n${spec.confirmedRules
        .map((rule) => `- ${rule}`)
        .join('\n')}`,
    )
  }

  blocks.push(
    `**Proposed behaviour (pending confirmation)**\n${spec.proposedBehaviour
      .map((item) => `- ${item}`)
      .join('\n')}`,
  )

  if (spec.pending.length > 0) {
    blocks.push(`**Pending detail**\n${spec.pending.map((item) => `- ${item}`).join('\n')}`)
  }

  const metadata: string[] = []
  if (spec.priority) {
    metadata.push(`**Priority:** ${spec.priority}`)
  }
  if (spec.module) {
    metadata.push(`**Group:** ${spec.module.title}`)
  }
  if (metadata.length > 0) {
    blocks.push(metadata.join('\n'))
  }

  return blocks.join('\n\n')
}

export function buildCoreFeaturesContent(
  context: ResolvedPrdContext,
  sectionNumber: number,
): string {
  if (context.features.length === 0) {
    return 'No feature is confirmed for the first release.'
  }

  const groups = buildFeatureGroups(context)
  const intro = `The first release contains ${
    context.features.length
  } confirmed feature${context.features.length === 1 ? '' : 's'} across ${
    groups.length
  } confirmed group${groups.length === 1 ? '' : 's'}. Feature priorities are carried from the Feature Canvas; they describe importance, not an implementation sequence.`

  if (context.modules.length === 0) {
    const flat = groups.flatMap((group) => group.features)
    return [
      intro,
      ...flat.map((spec, index) =>
        featureBlock(spec, `### ${sectionNumber}.${index + 1} ${spec.node.title}`),
      ),
    ].join('\n\n')
  }

  const groupBlocks = groups.map((group, groupIndex) => {
    const groupHeading = `### ${sectionNumber}.${groupIndex + 1} ${group.title}`
    const features = group.features.map((spec, featureIndex) =>
      featureBlock(
        spec,
        `#### ${sectionNumber}.${groupIndex + 1}.${featureIndex + 1} ${spec.node.title}`,
      ),
    )
    return [groupHeading, group.description, ...features].filter(Boolean).join('\n\n')
  })

  return [intro, ...groupBlocks].join('\n\n')
}
