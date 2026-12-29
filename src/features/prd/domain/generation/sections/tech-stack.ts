import type { ResolvedPrdContext, ResolvedSelection } from '../project-context'

/**
 * Tech Stack: every confirmed technology with an explanation of its actual role
 * in this project. The section never recommends replacements and never claims a
 * capability the confirmed configuration does not use.
 */

function roleFor(selection: ResolvedSelection, context: ResolvedPrdContext): string {
  switch (selection.categoryId) {
    case 'frontend':
    case 'mobile-framework':
      return 'Renders the confirmed product surfaces and holds the client-side interaction state described in Core Features.'
    case 'framework':
      return context.capabilities.serverApplication
        ? 'Provides routing and application rendering, and hosts the integration point for the confirmed server application.'
        : 'Provides routing and application rendering for the confirmed surfaces. No server-side responsibility is confirmed for it.'
    case 'backend-framework':
    case 'backend-runtime':
      return 'Handles the confirmed application requests, validation, and business rules that must run outside the client.'
    case 'database': {
      const persistence = context.capabilities.persistence.find(
        (item) => item.technology?.technologyId === selection.technologyId,
      )
      if (persistence?.kind === 'document') {
        return 'Stores the confirmed records as documents and collections, without assuming relational tables or foreign keys.'
      }
      if (persistence?.kind === 'relational') {
        return 'Stores the confirmed records in related tables with explicit keys, constraints, and transactional integrity.'
      }
      return 'Is the confirmed database selection; its modeling style still has to be confirmed against the product data.'
    }
    case 'local-storage': {
      const persistence = context.capabilities.persistence.find(
        (item) => item.technology?.technologyId === selection.technologyId,
      )
      switch (persistence?.kind) {
        case 'browser-indexeddb':
          return 'Persists the confirmed client state in IndexedDB object stores on the device.'
        case 'native-local-database':
          return 'Persists the confirmed records in a local device database rather than a server.'
        default:
          return 'Persists the confirmed client state in browser storage so it survives a page refresh.'
      }
    }
    case 'backend-service':
      return selection.baasCapabilities && selection.baasCapabilities.length > 0
        ? `Provides the confirmed managed backend capabilities (${selection.baasCapabilities.join(', ')}); product-specific contracts remain scoped to the confirmed requirements.`
        : 'Provides the confirmed managed backend capability; the product-specific contract still has to be confirmed for each capability that uses it.'
    case 'authentication':
      return 'Owns sign-in, session handling, and credential storage for the confirmed account boundary; the product must not duplicate credential storage.'
    case 'orm':
      return 'Maps the confirmed database records into typed application queries.'
    case 'styling':
      return 'Defines the styling approach for the confirmed surfaces, including responsive layout behavior.'
    case 'ui-library':
      return 'Supplies reusable UI components or accessible primitives for the confirmed client ecosystem.'
    case 'cache':
      return 'Provides auxiliary in-memory caching, session, or queue storage alongside the primary database.'
    case 'deployment':
      return 'Runs the confirmed application in its target environment.'
    case 'file-storage':
      return 'Stores confirmed uploads outside the application database.'
    case 'programming-language':
      return 'Provides the implementation language for the confirmed application logic.'
    case 'background-jobs':
      return 'Runs the confirmed asynchronous work outside the request path.'
    case 'testing':
      return 'Verifies the confirmed application behavior.'
    case 'package-manager':
      return 'Resolves dependencies and runs the project scripts.'
    default:
      return 'Serves the role confirmed by its technology selection; no additional responsibility is assumed.'
  }
}

export function buildTechStackContent(context: ResolvedPrdContext, sectionNumber: number): string {
  if (context.selections.length === 0) {
    return [
      `### ${sectionNumber}.1 Confirmed technology choices`,
      'No technology has been confirmed. Select the target platform, framework, and persistence choices before the architecture can be finalized, and do not assume a default stack.',
    ].join('\n\n')
  }

  const architectureLabel = context.capabilities.architectureMode.replace(/-/g, ' ')
  const blocks = [
    `**Application architecture:** ${architectureLabel}.`,
    ...context.selections.map((selection, index) => {
      const facts = [
        `**Role in this project:** ${roleFor(selection, context)}`,
        selection.rationale
          ? `**Confirmed rationale:** ${selection.rationale.replace(/[.!?]+$/, '')}.`
          : '',
        selection.description
          ? `**Capability:** ${selection.description.replace(/[.!?]+$/, '')}.`
          : '',
      ].filter(Boolean)
      return [
        `### ${sectionNumber}.${index + 1} ${selection.categoryName} — ${selection.technologyName}`,
        ...facts,
      ].join('\n\n')
    }),
  ]

  const pendingLines: string[] = []
  if (context.unconfirmedCategoryNames.length > 0) {
    pendingLines.push(`- Not selected yet: ${context.unconfirmedCategoryNames.join(', ')}.`)
  }
  if (!context.capabilities.deployment) {
    pendingLines.push('- Deployment has not been confirmed; no hosting provider is assumed.')
  }
  return [
    ...blocks,
    ...(pendingLines.length > 0
      ? [
          `### ${sectionNumber}.${context.selections.length + 1} Pending stack decisions`,
          pendingLines.join('\n'),
        ]
      : []),
  ].join('\n\n')
}
