import {
  computeStackRevision,
  type CompatibilityIssue,
  type CompatibilityResult,
  type ProjectTechStackDraft,
  type StackSelectionItem,
  type TechnologyDefinition,
} from '@/schemas/tech-stack'
import { resolveTechnology } from './content/technology-catalog'

export interface ConflictResolutionOption {
  id: 'keep-frontend' | 'keep-framework' | 'choose-framework'
  title: string
  description: string
  applyChanges?: { categoryId: string; technologyId: string }[]
}

export function evaluateStackCompatibility(draft: ProjectTechStackDraft): CompatibilityResult {
  const stackRevision = computeStackRevision({
    categories: draft.categories,
    selections: draft.selections,
    customTechnologies: draft.customTechnologies,
  })

  const selectionMap = new Map(draft.selections.map((item) => [item.categoryId, item]))
  const frontendId = selectionMap.get('frontend')?.technologyId ?? null
  const frameworkId = selectionMap.get('framework')?.technologyId ?? null

  const issues: CompatibilityIssue[] = []

  // Known frontend <-> framework ecosystem conflict matrix
  if (frontendId === 'vuejs' && frameworkId === 'nextjs') {
    issues.push({
      id: 'issue_vue_nextjs',
      title: 'Compatibility issue',
      message:
        'Vue.js and Next.js belong to different frontend ecosystems. Keep Vue.js + Nuxt or restore React.',
      affectedCategoryIds: ['frontend', 'framework'],
      resolutionKind: 'frontend-framework-mismatch',
    })
  } else if (frontendId === 'vuejs' && frameworkId === 'tanstack-start') {
    issues.push({
      id: 'issue_vue_tanstack',
      title: 'Compatibility issue',
      message:
        'Vue.js and TanStack Start belong to different frontend ecosystems. Keep Vue.js + Nuxt or switch frontend to React.',
      affectedCategoryIds: ['frontend', 'framework'],
      resolutionKind: 'frontend-framework-mismatch',
    })
  } else if (frontendId === 'react' && frameworkId === 'nuxt') {
    issues.push({
      id: 'issue_react_nuxt',
      title: 'Compatibility issue',
      message:
        'React and Nuxt belong to different frontend ecosystems. Keep React + Next.js or switch frontend to Vue.js.',
      affectedCategoryIds: ['frontend', 'framework'],
      resolutionKind: 'frontend-framework-mismatch',
    })
  }

  if (issues.length > 0) {
    return {
      stackRevision,
      status: 'conflict',
      issues,
    }
  }

  // Custom technologies or custom categories cannot be proven compatible locally
  const hasCustomOrUnverified = draft.selections.some((sel) => {
    if (!sel.technologyId) {
      return false
    }
    const tech = resolveTechnology(sel.technologyId, draft.customTechnologies)
    const category = draft.categories.find((c) => c.id === sel.categoryId)
    return Boolean(tech?.isCustom || category?.isCustom)
  })

  if (hasCustomOrUnverified) {
    return {
      stackRevision,
      status: 'unverified',
      issues: [
        {
          id: 'issue_custom_unverified',
          title: 'Compatibility not verified',
          message: 'Compatibility information is unavailable for the custom technology you added.',
          affectedCategoryIds: [],
          resolutionKind: 'custom-unverified',
        },
      ],
    }
  }

  return {
    stackRevision,
    status: 'compatible',
    issues: [],
  }
}

export function buildResolutionOptions(options: {
  selections: readonly StackSelectionItem[]
  customTechnologies?: Record<string, TechnologyDefinition>
}): {
  subtitle: string
  choices: ConflictResolutionOption[]
} {
  const selMap = new Map(options.selections.map((s) => [s.categoryId, s]))
  const frontendId = selMap.get('frontend')?.technologyId
  const frameworkId = selMap.get('framework')?.technologyId
  const customMap = options.customTechnologies ?? {}

  const frontendName = resolveTechnology(frontendId ?? null, customMap)?.name ?? 'Selected frontend'
  const frameworkName =
    resolveTechnology(frameworkId ?? null, customMap)?.name ?? 'Selected framework'

  if (frontendId === 'vuejs' && frameworkId === 'nextjs') {
    return {
      subtitle: 'Vue.js requires a compatible framework choice.',
      choices: [
        {
          id: 'keep-frontend',
          title: 'Keep Vue.js',
          description: 'Replace Next.js with Nuxt.',
          applyChanges: [{ categoryId: 'framework', technologyId: 'nuxt' }],
        },
        {
          id: 'keep-framework',
          title: 'Keep Next.js',
          description: 'Restore React as the frontend.',
          applyChanges: [{ categoryId: 'frontend', technologyId: 'react' }],
        },
        {
          id: 'choose-framework',
          title: 'Choose another framework',
          description: 'Open framework selection dialog.',
        },
      ],
    }
  }

  if (frontendId === 'vuejs' && frameworkId === 'tanstack-start') {
    return {
      subtitle: 'Vue.js requires a compatible framework choice.',
      choices: [
        {
          id: 'keep-frontend',
          title: 'Keep Vue.js',
          description: 'Replace TanStack Start with Nuxt.',
          applyChanges: [{ categoryId: 'framework', technologyId: 'nuxt' }],
        },
        {
          id: 'keep-framework',
          title: 'Keep TanStack Start',
          description: 'Switch frontend to React.',
          applyChanges: [{ categoryId: 'frontend', technologyId: 'react' }],
        },
        {
          id: 'choose-framework',
          title: 'Choose another framework',
          description: 'Open framework selection dialog.',
        },
      ],
    }
  }

  return {
    subtitle: `${frontendName} requires a compatible framework choice.`,
    choices: [
      {
        id: 'keep-frontend',
        title: `Keep ${frontendName}`,
        description:
          frontendId === 'react'
            ? 'Replace Nuxt with Next.js.'
            : 'Switch framework to match frontend ecosystem.',
        applyChanges:
          frontendId === 'react'
            ? [{ categoryId: 'framework', technologyId: 'nextjs' }]
            : undefined,
      },
      {
        id: 'keep-framework',
        title: `Keep ${frameworkName}`,
        description:
          frameworkId === 'nuxt'
            ? 'Switch frontend to Vue.js.'
            : 'Switch frontend to match framework ecosystem.',
        applyChanges:
          frameworkId === 'nuxt' ? [{ categoryId: 'frontend', technologyId: 'vuejs' }] : undefined,
      },
      {
        id: 'choose-framework',
        title: 'Choose another framework',
        description: 'Open framework selection dialog.',
      },
    ],
  }
}
