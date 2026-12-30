import { z } from 'zod'
import { buildRecommendedBaseline } from '@/features/tech-stack/content/recommendation-fixtures'
import type { SpecModelBlock } from '@/features/prd/domain/generation/model-document'
import { ConfirmedDiscoveryContextSchema } from '@/schemas/discovery'
import { AC_GENERATION_SYSTEM_PROMPT } from '@/server/ai/ac-generation'
import { BUILD_GENERATION_SYSTEM_PROMPT } from '@/server/ai/build-generation'
import {
  DESIGN_GENERATION_SYSTEM_PROMPT,
  DESIGN_SCREEN_SYSTEM_PROMPT,
} from '@/server/ai/design-generation'
import { SPEC_GENERATION_SYSTEM_PROMPT } from '@/server/ai/spec-generation'
import { SUGGESTION_SYSTEM_PROMPT } from '@/server/ai/workspace-suggestions'

/**
 * Deterministic answers of the stand-in AI provider. Each one is derived from
 * the project data in the request, so the application's own validation decides
 * whether it is acceptable, exactly as it does for a real model.
 */

function tagged(prompt: string, tag: 'project_data' | 'feature_data'): unknown {
  const match = new RegExp(`<${tag}>\\s*([\\s\\S]*?)\\s*</${tag}>`).exec(prompt)
  if (!match?.[1]) throw new Error(`The request has no <${tag}>`)
  return JSON.parse(match[1])
}

const NodeSchema = z.object({ id: z.string(), kind: z.string(), title: z.string() })
const NamedSchema = z.object({ id: z.string(), title: z.string() })

function features(nodes: z.infer<typeof NodeSchema>[]) {
  return nodes.filter((node) => node.kind === 'feature')
}

function discoveryAnswer(prompt: string): unknown {
  if (prompt.includes('Analyze this project idea')) {
    const { ideaText } = z.object({ ideaText: z.string() }).parse(tagged(prompt, 'project_data'))
    return {
      categoryKey: 'generic',
      inferredName: ideaText.split(/\s+/).slice(0, 2).join(' '),
      analysisSummary: `A focused product for this idea: ${ideaText}`.slice(0, 320),
    }
  }
  // The six basic answers are enough for these projects.
  if (prompt.includes('Prepare the complete follow-up question batch')) return { questions: [] }
  throw new Error('No stand-in answer for this Discovery request')
}

function stackAnswer(prompt: string): unknown {
  const data = z
    .object({
      projectName: z.string(),
      platform: z.enum(['web', 'mobile']),
      confirmedDiscovery: ConfirmedDiscoveryContextSchema,
      categories: z.array(z.object({ id: z.string() })),
    })
    .parse(tagged(prompt, 'project_data'))
  const { items } = buildRecommendedBaseline(data)
  return {
    summary: 'A conventional stack for the confirmed scope.',
    selections: data.categories.map(({ id }) => ({
      categoryId: id,
      technologyId: items.find((item) => item.categoryId === id)?.technologyId ?? null,
      rationale: 'Fits the confirmed scope.',
    })),
  }
}

const SCOPE_ANSWER = {
  nodes: [
    ['equipment', null, 'module', 'Equipment catalog'],
    ['browse', 'equipment', 'feature', 'Browse equipment'],
    ['browse-available', 'browse', 'subfeature', 'Show available equipment'],
    ['reservations', null, 'module', 'Reservations'],
    ['reserve', 'reservations', 'feature', 'Reserve equipment'],
    ['reserve-slot', 'reserve', 'subfeature', 'Choose a weekly slot'],
  ].map(([ref, parentRef, kind, title]) => ({
    ref,
    parentRef,
    kind,
    title,
    description: `${title} for the people who use this product.`,
  })),
}

function specAnswer(prompt: string): unknown {
  const { project, capabilities } = z
    .object({ project: z.object({ name: z.string() }), capabilities: z.array(NodeSchema) })
    .parse(tagged(prompt, 'project_data'))
  return {
    title: `${project.name} specification`,
    summary: `What ${project.name} does and for whom.`,
    sections: [
      {
        heading: 'Product overview',
        level: 2,
        featureRefs: [],
        blocks: [
          { kind: 'paragraph', text: `${project.name} covers the confirmed scope and no more.` },
        ],
      },
      ...features(capabilities).map(({ id, title }) => ({
        heading: `${title} requirements`,
        level: 2,
        featureRefs: [id],
        blocks: [{ kind: 'paragraph', text: `${title} shows the saved records of the project.` }],
      })),
    ],
  }
}

function acAnswer(prompt: string): unknown {
  const data = z.object({ features: z.array(NodeSchema) }).parse(tagged(prompt, 'project_data'))
  return {
    criteria: features(data.features).map(({ id, title }) => ({
      title: `${title} works`,
      criterionKind: 'scenario',
      statement: null,
      givenText: 'The workspace is open.',
      whenText: `The user opens ${title}.`,
      thenText: `${title} shows the saved records.`,
      scenarioType: 'happy-path',
      featureRef: id,
      requirementRefs: [],
    })),
  }
}

/** The screens of every generated Design. */
export const DESIGN_SCREENS = [
  { key: 'overview', name: 'Overview', purpose: 'See the saved records at a glance.' },
  { key: 'record-details', name: 'Record details', purpose: 'Read and change one saved record.' },
] as const

function designPlanAnswer(prompt: string): unknown {
  const data = z
    .object({
      project: z.object({ platform: z.string() }),
      capabilities: z.array(NodeSchema),
      criteria: z.array(NamedSchema),
    })
    .parse(tagged(prompt, 'project_data'))
  return {
    screens: DESIGN_SCREENS.map(({ key, name, purpose }) => ({
      key,
      name,
      purpose,
      screenType: 'application',
      featureIds: features(data.capabilities).map(({ id }) => id),
      acceptanceCriterionIds: data.criteria.map(({ id }) => id),
      device: data.project.platform === 'mobile' ? 'mobile' : 'desktop',
      interactions: ['Open a record'],
    })),
    sharedVisualDirection: 'Calm and neutral.',
  }
}

function designScreenAnswer(prompt: string): unknown {
  const { screen } = z
    .object({ screen: z.object({ name: z.string(), purpose: z.string() }) })
    .parse(tagged(prompt, 'project_data'))
  return {
    html: `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${screen.name}</title><style>.content{padding:24px}</style></head><body><main class="content"><h1>${screen.name}</h1><p>${screen.purpose}</p><button type="button">Open record</button></main></body></html>`,
  }
}

function buildAnswer(prompt: string): unknown {
  const data = z
    .object({
      parentsWithoutTasks: z.array(z.string()),
      parents: z.array(NamedSchema),
      criteria: z.array(NamedSchema),
      designScreens: z.array(z.object({ id: z.string() })),
    })
    .parse(tagged(prompt, 'feature_data'))
  return {
    tasks: data.parentsWithoutTasks.map((parentId, index) => {
      const title = data.parents.find((parent) => parent.id === parentId)?.title ?? parentId
      return {
        key: `task-${index + 1}`,
        parentId,
        title: `Implement: ${title}`,
        objective: `${title} works for the people who use this product.`,
        implementationScope: [`Build ${title}.`],
        verificationRequirements: [`Check ${title} against its criterion.`],
        priority: 'high',
        requirementIds: [],
        criterionIds: data.criteria.map(({ id }) => id),
        designScreenIds: data.designScreens.map(({ id }) => id),
        dependsOn: [],
      }
    }),
  }
}

const SUGGESTION_ANSWER = {
  suggestions: [
    ['Add harvest reminders', 'Remind people before a harvest is due.'],
    ['Show weekly summary', 'Summarize what changed during the week.'],
    ['Export plot history', 'Let people download the history of one plot.'],
    ['Highlight late entries', 'Mark entries that were recorded after their date.'],
    ['Add quick filters', 'Let people narrow the list with one tap.'],
    ['Support bulk edits', 'Let people change several entries together.'],
  ].map(([label, prompt]) => ({ label, prompt, icon: 'add' })),
}

const EditorNodeSchema = z.object({
  type: z.string(),
  text: z.string().optional(),
  attrs: z.object({ level: z.number().optional(), blockId: z.string().nullish() }).optional(),
  get content() {
    return z.array(EditorNodeSchema).optional()
  },
})
type EditorNode = z.infer<typeof EditorNodeSchema>

function plainText(node: EditorNode): string {
  return node.text ?? (node.content ?? []).map(plainText).join('')
}

/** The section a proposal adds, named after what the user asked for. */
export const PROPOSED_SECTION = 'Requested change'

/** Returns the complete Spec with one section added, as a real revision does. */
function assistantAnswer(prompt: string): unknown {
  const data = z
    .object({
      instruction: z.string(),
      artifact: z.object({
        target: z.literal('prd'),
        content: EditorNodeSchema,
        sectionMappings: z.array(
          z.object({ sectionId: z.string(), featureNodeId: z.string().nullish() }),
        ),
      }),
    })
    .parse(tagged(prompt, 'project_data'))
  const sections: {
    heading: string
    level: number
    featureRefs: string[]
    blocks: SpecModelBlock[]
  }[] = []
  for (const node of data.artifact.content.content ?? []) {
    if (node.type === 'heading' && (node.attrs?.level ?? 2) > 1) {
      sections.push({
        heading: plainText(node),
        level: node.attrs?.level ?? 2,
        featureRefs: data.artifact.sectionMappings.flatMap((mapping) =>
          mapping.sectionId === node.attrs?.blockId && mapping.featureNodeId
            ? [mapping.featureNodeId]
            : [],
        ),
        blocks: [],
      })
    } else if (node.type === 'bulletList' || node.type === 'orderedList') {
      sections.at(-1)?.blocks.push({
        kind: 'list',
        ordered: node.type === 'orderedList',
        items: (node.content ?? []).map(plainText),
      })
    } else if (plainText(node)) {
      sections.at(-1)?.blocks.push({ kind: 'paragraph', text: plainText(node) })
    }
  }
  sections.push({
    heading: PROPOSED_SECTION,
    level: 2,
    featureRefs: [],
    blocks: [{ kind: 'paragraph', text: data.instruction }],
  })
  return {
    assistantMessage: 'I prepared the change for your review.',
    proposal: {
      kind: 'prd',
      prd: { document: { title: 'Specification', summary: 'Revised.', sections } },
    },
  }
}

export function answerFor(system: string, prompt: string): unknown {
  if (system.includes(SPEC_GENERATION_SYSTEM_PROMPT)) return specAnswer(prompt)
  if (system.includes(AC_GENERATION_SYSTEM_PROMPT)) return acAnswer(prompt)
  if (system.includes(DESIGN_GENERATION_SYSTEM_PROMPT)) return designPlanAnswer(prompt)
  if (system.includes(DESIGN_SCREEN_SYSTEM_PROMPT)) return designScreenAnswer(prompt)
  if (system.includes(BUILD_GENERATION_SYSTEM_PROMPT)) return buildAnswer(prompt)
  if (system.includes(SUGGESTION_SYSTEM_PROMPT)) return SUGGESTION_ANSWER
  if (system.includes('Workspace Assistant')) return assistantAnswer(prompt)
  if (system.includes('Discovery planning assistant')) return discoveryAnswer(prompt)
  if (system.startsWith('Decompose the confirmed project scope')) return SCOPE_ANSWER
  if (prompt.startsWith('Recommend a focused')) return stackAnswer(prompt)
  throw new Error(`No stand-in answer for: ${system.slice(0, 120)}`)
}
