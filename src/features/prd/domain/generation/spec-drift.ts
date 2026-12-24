/**
 * Maps the safe drift field names persisted with a Spec source failure to the
 * user-facing planning stage that changed. Field names are diagnostics only;
 * they never contain project content.
 */
const DRIFT_LABELS: Record<string, string> = {
  hierarchyRevision: 'Features Map',
  'canvas.hierarchyRevision': 'Features Map',
  'canvas.hierarchy': 'Features Map',
  'canvas.projectId': 'Features Map',
  'canvas.discoveryRevision': 'Features Map',
  'canvas.stackRevision': 'Features Map',
  wireframeRevision: 'Wireframe',
  'wireframe.sourceRevision': 'Wireframe',
  discoveryRevision: 'Discovery',
  'handoff.discoveryRevision': 'Discovery',
  'handoff.discovery.projectId': 'Discovery',
  stackRevision: 'Tech Stack',
  'handoff.stackRevision': 'Tech Stack',
  'techStack.discoveryRevision': 'Tech Stack',
  'handoff.categories': 'Tech Stack',
  'handoff.selections': 'Tech Stack',
  'handoff.customTechnologies': 'Tech Stack',
  handoffFingerprint: 'Scope',
  'handoff.projectId': 'Scope',
  projectId: 'Project',
  prdWriteRevision: 'Spec document',
  'result.discoveryRevision': 'Discovery',
  'result.stackRevision': 'Tech Stack',
  'result.hierarchyRevision': 'Features Map',
  // AC acceptance
  specDocumentId: 'Spec',
  prdRevision: 'Spec',
  prdMeaningfulRevision: 'Spec',
  'result.prdRevision': 'Spec',
  'result.prdMeaningfulRevision': 'Spec',
  'result.featureRevision': 'Features Map',
  featureRevision: 'Features Map',
  acWriteRevision: 'Acceptance Criteria',
  // Design acceptance
  projectRevision: 'Project',
  designWriteRevision: 'Design',
  specDocumentRevision: 'Spec',
  specMeaningfulRevision: 'Spec',
  specWriteRevision: 'Spec document',
  acDocumentId: 'Acceptance Criteria',
  acRevision: 'Acceptance Criteria',
  acSourcePrdRevision: 'Acceptance Criteria',
  acSourceMeaningfulPrdRevision: 'Acceptance Criteria',
  featureHierarchyRevision: 'Features Map',
  designDirectionId: 'Design',
  designDirectionRevision: 'Design',
  designArtifactId: 'Design',
  designVersionId: 'Design',
  designContentRevision: 'Design',
  // Build acceptance
  sourceReferences: 'Source provenance',
}

/** Human-readable names for the safe drift fields stored with a failure. */
export function describeSpecDrift(detail: string | null | undefined): string[] {
  if (!detail) return []
  const labels: string[] = []
  for (const field of detail.split(',')) {
    const label = DRIFT_LABELS[field.trim()]
    if (label && !labels.includes(label)) labels.push(label)
  }
  return labels
}

/** Concise, actionable stale-source message that names the changed stage. */
export function specDriftMessage(detail: string | null | undefined): string {
  const labels = describeSpecDrift(detail)
  return labels.length > 0
    ? `The ${labels.join(' and ')} changed after generation started. Review Scope and try again.`
    : 'The project scope changed after generation started. Review Scope and try again.'
}
