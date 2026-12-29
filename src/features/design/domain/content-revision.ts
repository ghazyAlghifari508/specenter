import type {
  DesignHistoryEntry,
  DesignProposal,
  DesignProposalStatus,
  DesignScreen,
  ProjectDesignArtifact,
  ProjectDesignDirection,
} from '@/schemas/design'
import { validateDesignScreenHtml } from './html-safety'

function parseVersionNumber(versionId: string): number {
  const match = /_(\d+)$/.exec(versionId)
  const parsed = match ? Number.parseInt(match[1]!, 10) : Number.NaN
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1
}

/** FNV-1a 64-bit-style digest (two independent 32-bit lanes) for semantic ids. */
function stableDigest(value: string): string {
  let low = 0x811c9dc5
  let high = 0x01000193
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index)
    low = Math.imul(low ^ code, 0x01000193) >>> 0
    high = Math.imul(high ^ (code + index), 0x85ebca6b) >>> 0
  }
  return `${low.toString(16).padStart(8, '0')}${high.toString(16).padStart(8, '0')}`
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`
  if (value !== null && typeof value === 'object') {
    return `{${Object.keys(value as Record<string, unknown>)
      .sort()
      .map(
        (key) =>
          `${JSON.stringify(key)}:${stableStringify((value as Record<string, unknown>)[key])}`,
      )
      .join(',')}}`
  }
  return JSON.stringify(value) ?? 'null'
}

/**
 * Semantic identity of the canonical screen content. Layout fields (position,
 * device) and timestamps are presentation and are excluded, so a frame move or
 * device switch never changes the content revision.
 */
export function computeDesignContentRevision(screens: readonly DesignScreen[]): string {
  return `dc_${stableDigest(
    stableStringify(
      [...screens]
        .sort((left, right) => left.id.localeCompare(right.id))
        .map((screen) => ({
          id: screen.id,
          name: screen.name,
          description: screen.description ?? '',
          featureIds: [...screen.featureIds],
          acceptanceCriterionIds: [...screen.acceptanceCriterionIds],
          screenType: screen.screenType,
          viewport: screen.viewport,
          html: screen.html ?? '',
        })),
    ),
  )}`
}

/** Semantic identity of a Design Direction (id included: it names the preset). */
/** Identity of one screen document, to tell which content an edit was made on. */
export function computeDesignHtmlRevision(html: string): string {
  return `dh_${stableDigest(html)}`
}

export function computeDesignDirectionRevision(direction: ProjectDesignDirection): string {
  return `dd_${stableDigest(
    stableStringify({
      id: direction.id,
      source: direction.source,
      designSystemPreset: direction.designSystemPreset,
      websiteTemplate: direction.websiteTemplate,
      typography: direction.typography,
      colorPalette: direction.colorPalette,
      tokens: direction.tokens,
      guidelines: direction.guidelines,
    }),
  )}`
}

export function nextDesignVersionId(projectId: string, currentVersionId: string): string {
  return `designver_${projectId}_${parseVersionNumber(currentVersionId) + 1}`
}

function cloneScreensForHistory(artifact: ProjectDesignArtifact): DesignHistoryEntry['screens'] {
  return artifact.screens.map((screen) => ({
    ...screen,
    featureIds: [...screen.featureIds],
    acceptanceCriterionIds: [...screen.acceptanceCriterionIds],
    viewport: { ...screen.viewport },
    ...(screen.position ? { position: { ...screen.position } } : {}),
  }))
}

export function archiveDesignHistoryEntry(
  artifact: ProjectDesignArtifact,
  nowIso: string,
): DesignHistoryEntry {
  const number = parseVersionNumber(artifact.versionId)
  const hasHistory = (artifact.history?.length ?? 0) > 0
  return {
    id: `dhist_${artifact.versionId}_${nowIso}`,
    versionId: artifact.versionId,
    title: hasHistory ? `Version ${number}` : 'Initial version',
    source: hasHistory ? 'manual' : 'generated',
    createdAt: artifact.updatedAt || nowIso,
    screens: cloneScreensForHistory(artifact),
    sourceReferences: { ...artifact.sourceReferences },
    designDirection: {
      ...artifact.designDirection,
      typography: { ...artifact.designDirection.typography },
      colorPalette: { ...artifact.designDirection.colorPalette },
      tokens: { ...artifact.designDirection.tokens },
      guidelines: [...artifact.designDirection.guidelines],
    },
  }
}

export interface DesignContentPatchInput {
  screens: readonly { id: string; html: string }[]
  title: string
  source: 'manual' | 'ai-assisted' | 'restored'
  proposalId?: string
}

export function applyDesignContentPatch(
  artifact: ProjectDesignArtifact,
  input: DesignContentPatchInput,
  nowIso: string,
): ProjectDesignArtifact {
  if (input.screens.length === 0) {
    throw new Error('No screen content was provided for this design change.')
  }
  const patchById = new Map(input.screens.map((patch) => [patch.id, patch]))
  for (const patch of input.screens) {
    if (!artifact.screens.some((screen) => screen.id === patch.id)) {
      throw new Error('The edited screen no longer exists in this design.')
    }
    const validation = validateDesignScreenHtml(patch.html)
    if (!validation.ok) {
      throw new Error(validation.error)
    }
  }
  const archived = archiveDesignHistoryEntry(artifact, nowIso)
  const screens = artifact.screens.map((screen) => {
    const patch = patchById.get(screen.id)
    if (!patch) return screen
    return {
      ...screen,
      html: patch.html,
      updatedAt: nowIso,
    }
  })
  const proposals = (artifact.proposals ?? []).map((proposal) => {
    if (proposal.id === input.proposalId) {
      return { ...proposal, status: 'applied' as const }
    }
    if (proposal.status === 'ready') {
      return { ...proposal, status: 'outdated' as const }
    }
    return proposal
  })
  return {
    ...artifact,
    versionId: nextDesignVersionId(artifact.projectId, artifact.versionId),
    screens,
    history: [...(artifact.history ?? []), archived],
    proposals,
    updatedAt: nowIso,
  }
}

export function attachDesignProposal(
  artifact: ProjectDesignArtifact,
  proposal: DesignProposal,
): ProjectDesignArtifact {
  return {
    ...artifact,
    proposals: [
      ...(artifact.proposals ?? []).filter((candidate) => candidate.id !== proposal.id),
      proposal,
    ],
  }
}

export function setDesignProposalStatus(
  artifact: ProjectDesignArtifact,
  proposalId: string,
  status: DesignProposalStatus,
): ProjectDesignArtifact {
  return {
    ...artifact,
    proposals: (artifact.proposals ?? []).map((proposal) =>
      proposal.id === proposalId ? { ...proposal, status } : proposal,
    ),
  }
}

export type ApplyDesignProposalOutcome =
  | { kind: 'applied'; artifact: ProjectDesignArtifact }
  | { kind: 'outdated'; artifact: ProjectDesignArtifact }
  | { kind: 'failed'; artifact: ProjectDesignArtifact }

export function applyDesignProposalToArtifact(
  artifact: ProjectDesignArtifact,
  proposal: DesignProposal,
  nowIso: string,
): ApplyDesignProposalOutcome {
  if (proposal.status !== 'ready') {
    return { kind: 'failed', artifact }
  }
  if (proposal.baseVersionId !== artifact.versionId) {
    return {
      kind: 'outdated',
      artifact: setDesignProposalStatus(artifact, proposal.id, 'outdated'),
    }
  }
  const targetScreen = artifact.screens.find((screen) => screen.id === proposal.screenId)
  const proposedScreen = proposal.proposedScreens.find((screen) => screen.id === proposal.screenId)
  if (!targetScreen || !proposedScreen) {
    return {
      kind: 'failed',
      artifact: setDesignProposalStatus(artifact, proposal.id, 'apply-failed'),
    }
  }
  const validation = validateDesignScreenHtml(proposedScreen.html)
  if (!validation.ok) {
    return {
      kind: 'failed',
      artifact: setDesignProposalStatus(artifact, proposal.id, 'apply-failed'),
    }
  }
  try {
    const next = applyDesignContentPatch(
      artifact,
      {
        screens: [{ id: proposal.screenId, html: proposedScreen.html }],
        title: proposal.assistantSummary,
        source: 'ai-assisted',
        proposalId: proposal.id,
      },
      nowIso,
    )
    return { kind: 'applied', artifact: next }
  } catch {
    return {
      kind: 'failed',
      artifact: setDesignProposalStatus(artifact, proposal.id, 'apply-failed'),
    }
  }
}
