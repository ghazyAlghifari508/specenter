import type { PrdDocument } from '@/schemas/prd'
import type { AcWorkspaceSource } from '@/schemas/ac'

export interface AcUpstreamDrift {
  hasDrift: boolean
  changedRequirementIds?: string[]
}

interface DriftInput {
  sourceMeaningfulPrdRevision: string
  sourcePrdRevision?: string
}

export function detectAcUpstreamDrift(
  source: DriftInput | null,
  currentPrd?: Pick<PrdDocument, 'meaningfulRevision' | 'documentRevision'> | null,
  changedRequirementIds: readonly string[] = [],
): AcUpstreamDrift {
  if (!source) {
    return { hasDrift: false }
  }

  const meaningfulChanged = currentPrd
    ? currentPrd.meaningfulRevision !== source.sourceMeaningfulPrdRevision
    : false
  const revisionChanged = currentPrd
    ? currentPrd.documentRevision !== source.sourcePrdRevision
    : false
  const hasDrift = meaningfulChanged || revisionChanged
  if (!hasDrift) {
    return { hasDrift: false }
  }
  return changedRequirementIds.length > 0
    ? { hasDrift: true, changedRequirementIds: [...changedRequirementIds] }
    : { hasDrift: true }
}

export function detectWorkspaceDrift(
  source: AcWorkspaceSource | null,
  currentPrd: Pick<PrdDocument, 'meaningfulRevision'> | null,
  affectedRequirementIds: readonly string[] = [],
): AcUpstreamDrift {
  if (!source || !currentPrd) {
    return { hasDrift: false }
  }
  if (source.sourceMeaningfulPrdRevision === currentPrd.meaningfulRevision) {
    return { hasDrift: false }
  }
  return affectedRequirementIds.length > 0
    ? { hasDrift: true, changedRequirementIds: [...affectedRequirementIds] }
    : { hasDrift: true }
}
