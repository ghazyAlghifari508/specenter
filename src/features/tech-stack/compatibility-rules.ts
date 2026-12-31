import {
  computeStackRevision,
  type CompatibilityIssue,
  type CompatibilityResult,
  type ProjectTechStackDraft,
  type StackEcosystem,
  type StackSelectionItem,
  type TechnologyDefinition,
} from '@/schemas/tech-stack'
import { INTEGRATED_VIEW_FULLSTACK_IDS, resolveTechnology } from './content/technology-catalog'
import { isRuntimeCompatibleWithFramework } from './domain/architecture'

export interface ConflictResolutionOption {
  id:
    | 'keep-frontend'
    | 'keep-framework'
    | 'choose-framework'
    | 'clear-secondary'
    | 'switch-runtime'
    | 'switch-language'
  title: string
  description: string
  applyChanges?: { categoryId: string; technologyId: string | null }[]
}

// Conflict messages name ecosystems the way their projects write them.
const ECOSYSTEM_NAMES: Record<StackEcosystem, string> = {
  react: 'React',
  vue: 'Vue',
  svelte: 'Svelte',
  angular: 'Angular',
  solid: 'SolidJS',
  astro: 'Astro',
  vanilla: 'plain web',
  javascript: 'JavaScript',
  typescript: 'TypeScript',
  flutter: 'Flutter',
  swift: 'Swift',
  kotlin: 'Kotlin',
  python: 'Python',
  php: 'PHP',
  java: 'Java',
  dotnet: '.NET',
  go: 'Go',
  rust: 'Rust',
  ruby: 'Ruby',
  database: 'database',
  orm: 'ORM',
  runtime: 'runtime',
  styling: 'styling',
  ui: 'UI',
  baas: 'backend service',
  auth: 'authentication',
  'package-manager': 'package manager',
  deployment: 'deployment',
  utility: 'utility',
  custom: 'custom',
}

function ecosystemList(ecosystems: readonly StackEcosystem[]): string {
  return ecosystems.map((ecosystem) => ECOSYSTEM_NAMES[ecosystem]).join('/')
}

const JS_FRAMEWORK_FOR_UI: Record<string, { id: string; name: string }> = {
  react: { id: 'nextjs', name: 'Next.js' },
  vuejs: { id: 'nuxt', name: 'Nuxt' },
  svelte: { id: 'sveltekit', name: 'SvelteKit' },
  astro: { id: 'astro', name: 'Astro' },
}

const UI_FOR_FRAMEWORK_ECOSYSTEM: Record<string, { id: string; name: string }> = {
  react: { id: 'react', name: 'React' },
  vue: { id: 'vuejs', name: 'Vue.js' },
  svelte: { id: 'svelte', name: 'Svelte' },
  astro: { id: 'astro', name: 'Astro' },
}

const JS_TS_ECOSYSTEM_SET = new Set<StackEcosystem>([
  'javascript',
  'typescript',
  'react',
  'vue',
  'svelte',
  'angular',
  'solid',
  'astro',
  'vanilla',
  'runtime',
])

export function collectActiveEcosystems(
  draft: Pick<ProjectTechStackDraft, 'selections' | 'customTechnologies'>,
  options?: { includeUi?: boolean; includeBackend?: boolean },
): Set<StackEcosystem> {
  const includeUi = options?.includeUi ?? true
  const includeBackend = options?.includeBackend ?? true
  const ecosystems = new Set<StackEcosystem>()

  for (const sel of draft.selections) {
    if (!sel.technologyId) continue
    const tech = resolveTechnology(sel.technologyId, draft.customTechnologies)
    if (!tech || tech.isCustom) continue

    const isUiCat =
      sel.categoryId === 'frontend' ||
      sel.categoryId === 'mobile-framework' ||
      sel.categoryId === 'framework'
    const isBackendCat =
      sel.categoryId === 'backend-framework' ||
      sel.categoryId === 'backend-runtime' ||
      sel.categoryId === 'programming-language' ||
      sel.categoryId === 'framework'

    if ((includeUi && isUiCat) || (includeBackend && isBackendCat)) {
      ecosystems.add(tech.ecosystem)
      if (
        tech.impliedRuntime === 'nodejs' ||
        tech.impliedRuntime === 'bun' ||
        tech.impliedRuntime === 'deno'
      ) {
        ecosystems.add('javascript')
        ecosystems.add('typescript')
      }
      if (tech.impliedLanguage === 'typescript') {
        ecosystems.add('typescript')
        ecosystems.add('javascript')
      } else if (tech.impliedLanguage === 'dart') {
        ecosystems.add('flutter')
      } else if (tech.impliedLanguage === 'csharp') {
        ecosystems.add('dotnet')
      } else if (tech.impliedLanguage === 'php') {
        ecosystems.add('php')
      } else if (tech.impliedLanguage === 'python') {
        ecosystems.add('python')
      } else if (tech.impliedLanguage === 'go') {
        ecosystems.add('go')
      } else if (tech.impliedLanguage === 'rust') {
        ecosystems.add('rust')
      } else if (tech.impliedLanguage === 'ruby') {
        ecosystems.add('ruby')
      } else if (tech.impliedLanguage === 'java') {
        ecosystems.add('java')
      } else if (tech.impliedLanguage === 'kotlin') {
        ecosystems.add('kotlin')
      } else if (tech.impliedLanguage === 'swift') {
        ecosystems.add('swift')
      }
    }
  }

  return ecosystems
}

/** Categories whose selection dictates which language the application code is written in. */
const APPLICATION_FRAMEWORK_CATEGORY_IDS = [
  'mobile-framework',
  'backend-framework',
  'framework',
  'frontend',
] as const

function languageFamily(language: string): string {
  if (language === 'javascript' || language === 'typescript') return 'javascript'
  if (language === 'java' || language === 'kotlin') return 'jvm'
  return language
}

/**
 * Returns the conflict between the selected programming language and the selected
 * frameworks, or null when the language is used by at least one of them or the
 * choice cannot be judged (custom or unclassified technology).
 */
function findLanguageMismatch(
  resolveSelection: (categoryId: string) => TechnologyDefinition | null,
) {
  const language = resolveSelection('programming-language')
  if (!language || language.isCustom) return null

  const frameworks = APPLICATION_FRAMEWORK_CATEGORY_IDS.flatMap((categoryId) => {
    const technology = resolveSelection(categoryId)
    if (!technology) return []
    const usedLanguage = technology.isCustom
      ? null
      : (technology.impliedLanguage ??
        (JS_TS_ECOSYSTEM_SET.has(technology.ecosystem) ? 'typescript' : null))
    return [{ name: technology.name, usedLanguage }]
  })

  const usedFamilies: string[] = []
  for (const { usedLanguage } of frameworks) {
    if (!usedLanguage) return null
    usedFamilies.push(languageFamily(usedLanguage))
  }
  const primaryLanguage = frameworks[0]?.usedLanguage
  if (!primaryLanguage || usedFamilies.includes(languageFamily(language.id))) return null

  return {
    language,
    frameworks,
    // Some frameworks use a language the catalog does not offer (for example C#).
    expected: resolveTechnology(primaryLanguage),
  }
}

function hasAnyEcosystemOverlap(
  required: readonly StackEcosystem[],
  active: ReadonlySet<StackEcosystem>,
): boolean {
  return required.some((eco) => {
    if (active.has(eco)) return true
    if (eco === 'javascript' || eco === 'typescript') {
      return [...JS_TS_ECOSYSTEM_SET].some((jsEco) => active.has(jsEco))
    }
    return false
  })
}

export function evaluateStackCompatibility(draft: ProjectTechStackDraft): CompatibilityResult {
  const stackRevision = computeStackRevision({
    categories: draft.categories,
    selections: draft.selections,
    customTechnologies: draft.customTechnologies,
  })

  const selectionMap = new Map(draft.selections.map((item) => [item.categoryId, item]))
  const resolveSel = (catId: string) => {
    const id = selectionMap.get(catId)?.technologyId ?? null
    return id ? resolveTechnology(id, draft.customTechnologies) : null
  }

  const frontend = resolveSel('frontend')
  const framework = resolveSel('framework')
  const mobileFramework = resolveSel('mobile-framework')
  const backendFramework = resolveSel('backend-framework')
  const backendRuntime = resolveSel('backend-runtime')
  const database = resolveSel('database')
  const orm = resolveSel('orm')
  const uiLibrary = resolveSel('ui-library')
  const authentication = resolveSel('authentication')
  const packageManager = resolveSel('package-manager')
  const baas = resolveSel('backend-service')

  const hardIssues: CompatibilityIssue[] = []
  const advisories: CompatibilityIssue[] = []

  // 1. Web frontend <-> full-stack framework ecosystem check (hard conflict)
  if (
    frontend &&
    !frontend.isCustom &&
    framework &&
    !framework.isCustom &&
    framework.requiresEcosystems &&
    framework.requiresEcosystems.length > 0 &&
    !framework.requiresEcosystems.includes(frontend.ecosystem)
  ) {
    const preferredFramework = JS_FRAMEWORK_FOR_UI[frontend.id]
    const preferredUi = UI_FOR_FRAMEWORK_ECOSYSTEM[framework.ecosystem]
    const suggestion =
      preferredFramework && preferredUi
        ? `Keep ${frontend.name} + ${preferredFramework.name} or switch frontend to ${preferredUi.name}.`
        : `Choose a framework compatible with ${frontend.name}, or switch frontend.`
    hardIssues.push({
      id: `issue_${frontend.id}_${framework.id}`,
      title: 'Compatibility issue',
      message: `${frontend.name} and ${framework.name} belong to different frontend ecosystems. ${suggestion}`,
      affectedCategoryIds: ['frontend', 'framework'],
      severity: 'hard',
      resolutionKind: 'frontend-framework-mismatch',
    })
  }

  // 2. Platform check: web full-stack framework accidentally assigned to mobile-framework
  if (mobileFramework && !mobileFramework.isCustom) {
    if (mobileFramework.platforms && !mobileFramework.platforms.includes('mobile')) {
      hardIssues.push({
        id: `issue_platform_${mobileFramework.id}`,
        title: 'Platform incompatibility',
        message: `${mobileFramework.name} is not a mobile UI framework. Choose React Native, Expo, Flutter, SwiftUI, Kotlin + Jetpack Compose, or Ionic/Capacitor.`,
        affectedCategoryIds: ['mobile-framework'],
        severity: 'hard',
        resolutionKind: 'platform-mismatch',
      })
    }
  }

  // 3. Backend runtime <-> backend/full-stack framework check (hard conflict)
  const runtimeOwner =
    backendFramework && !backendFramework.isCustom
      ? backendFramework
      : framework && !framework.isCustom
        ? framework
        : null
  if (
    backendRuntime &&
    !backendRuntime.isCustom &&
    runtimeOwner?.impliedRuntime &&
    !isRuntimeCompatibleWithFramework(
      backendRuntime.id,
      runtimeOwner.id,
      runtimeOwner.impliedRuntime,
    )
  ) {
    const impliedName =
      resolveTechnology(runtimeOwner.impliedRuntime)?.name ?? runtimeOwner.impliedRuntime
    hardIssues.push({
      id: `issue_runtime_${backendRuntime.id}_${runtimeOwner.id}`,
      title: 'Incompatible backend runtime',
      message: `${backendRuntime.name} does not match ${runtimeOwner.name} (expected ${impliedName}). Clear Backend runtime or switch it to ${impliedName}.`,
      affectedCategoryIds: [
        'backend-runtime',
        backendFramework ? 'backend-framework' : 'framework',
      ],
      severity: 'hard',
      resolutionKind: 'ecosystem-mismatch',
    })
  }

  // Programming language <-> application framework (hard conflict)
  const languageMismatch = findLanguageMismatch(resolveSel)
  if (languageMismatch) {
    const { language, frameworks, expected } = languageMismatch
    const frameworkNames = frameworks.map((entry) => entry.name).join(' or ')
    const remedy = expected ? `Choose ${expected.name}` : 'Clear the language'
    hardIssues.push({
      id: `issue_language_${language.id}`,
      title: 'Incompatible programming language',
      message: `${language.name} is not used by ${frameworkNames}. ${remedy} or change the framework.`,
      // Only the language is marked: the framework is the choice the language has to follow.
      affectedCategoryIds: ['programming-language'],
      severity: 'hard',
      resolutionKind: 'ecosystem-mismatch',
    })
  }

  const backendEcosystems = collectActiveEcosystems(draft, {
    includeUi: false,
    includeBackend: true,
  })
  const uiEcosystems = collectActiveEcosystems(draft, { includeUi: true, includeBackend: false })
  const activeFrameworkIds = new Set<string>(
    [frontend?.id, framework?.id, mobileFramework?.id, backendFramework?.id].filter(
      (id): id is string => Boolean(id),
    ),
  )

  // 4. ORM <-> backend/full-stack ecosystem compatibility (hard conflict)
  if (orm && !orm.isCustom) {
    if (
      orm.requiresFrameworkIds &&
      orm.requiresFrameworkIds.length > 0 &&
      activeFrameworkIds.size > 0 &&
      !orm.requiresFrameworkIds.some((id) => activeFrameworkIds.has(id))
    ) {
      hardIssues.push({
        id: `issue_orm_framework_${orm.id}`,
        title: 'Incompatible ORM selection',
        message: `${orm.name} requires ${orm.requiresFrameworkIds.join(' or ')} and cannot run with the selected backend.`,
        affectedCategoryIds: ['orm', ...(backendFramework ? ['backend-framework'] : ['framework'])],
        severity: 'hard',
        resolutionKind: 'ecosystem-mismatch',
      })
    } else if (
      orm.compatibleEcosystems &&
      orm.compatibleEcosystems.length > 0 &&
      backendEcosystems.size > 0 &&
      !hasAnyEcosystemOverlap(orm.compatibleEcosystems, backendEcosystems)
    ) {
      const backendLabel = backendFramework?.name ?? framework?.name ?? 'selected backend'
      hardIssues.push({
        id: `issue_orm_ecosystem_${orm.id}`,
        title: 'Incompatible ORM selection',
        message: `${orm.name} does not match the ecosystem of ${backendLabel}. Choose an ORM built for your backend language.`,
        affectedCategoryIds: ['orm', ...(backendFramework ? ['backend-framework'] : ['framework'])],
        severity: 'hard',
        resolutionKind: 'ecosystem-mismatch',
      })
    }

    // 5. ORM <-> database kind compatibility (hard conflict)
    if (
      database &&
      !database.isCustom &&
      database.databaseKind &&
      orm.compatibleDatabases &&
      orm.compatibleDatabases.length > 0 &&
      !orm.compatibleDatabases.includes(database.databaseKind)
    ) {
      hardIssues.push({
        id: `issue_orm_db_${orm.id}_${database.id}`,
        title: 'Incompatible ORM and database',
        message: `${orm.name} targets ${orm.compatibleDatabases.join('/')} databases and does not support ${database.name} (${database.databaseKind}).`,
        affectedCategoryIds: ['orm', 'database'],
        severity: 'hard',
        resolutionKind: 'database-orm-mismatch',
      })
    }
  }

  // 6. UI Component Library <-> UI ecosystem compatibility (hard conflict)
  if (
    uiLibrary &&
    !uiLibrary.isCustom &&
    uiLibrary.requiresEcosystems &&
    uiLibrary.requiresEcosystems.length > 0 &&
    uiEcosystems.size > 0 &&
    !hasAnyEcosystemOverlap(uiLibrary.requiresEcosystems, uiEcosystems)
  ) {
    const uiLabel = frontend?.name ?? mobileFramework?.name ?? framework?.name ?? 'selected UI'
    hardIssues.push({
      id: `issue_ui_${uiLibrary.id}`,
      title: 'Incompatible UI library',
      message: `${uiLibrary.name} is built for ${ecosystemList(uiLibrary.requiresEcosystems)} and is incompatible with ${uiLabel}.`,
      affectedCategoryIds: [
        'ui-library',
        ...(frontend ? ['frontend'] : mobileFramework ? ['mobile-framework'] : ['framework']),
      ],
      severity: 'hard',
      resolutionKind: 'ecosystem-mismatch',
    })
  }

  // 7. Framework-coupled Authentication compatibility (hard conflict)
  if (authentication && !authentication.isCustom) {
    if (
      authentication.requiresFrameworkIds &&
      authentication.requiresFrameworkIds.length > 0 &&
      activeFrameworkIds.size > 0 &&
      !authentication.requiresFrameworkIds.some((id) => activeFrameworkIds.has(id))
    ) {
      hardIssues.push({
        id: `issue_auth_framework_${authentication.id}`,
        title: 'Incompatible authentication option',
        message: `${authentication.name} requires ${authentication.requiresFrameworkIds.join(' or ')}.`,
        affectedCategoryIds: [
          'authentication',
          ...(backendFramework ? ['backend-framework'] : ['framework']),
        ],
        severity: 'hard',
        resolutionKind: 'ecosystem-mismatch',
      })
    } else if (
      authentication.compatibleEcosystems &&
      authentication.compatibleEcosystems.length > 0 &&
      backendEcosystems.size > 0 &&
      uiEcosystems.size > 0
    ) {
      // A dedicated backend runs the server side of auth, so the UI's language
      // does not make a TypeScript auth library usable in a PHP or Python API.
      const serverEcosystems = backendFramework
        ? backendEcosystems
        : new Set<StackEcosystem>([...backendEcosystems, ...uiEcosystems])
      if (!hasAnyEcosystemOverlap(authentication.compatibleEcosystems, serverEcosystems)) {
        hardIssues.push({
          id: `issue_auth_eco_${authentication.id}`,
          title: 'Incompatible authentication option',
          message: `${authentication.name} is designed for ${ecosystemList(authentication.compatibleEcosystems.slice(0, 3))} projects.`,
          affectedCategoryIds: ['authentication'],
          severity: 'hard',
          resolutionKind: 'ecosystem-mismatch',
        })
      }
    }
  }

  // 8. Package manager <-> active project ecosystems (hard conflict)
  const combinedEcosystems = new Set<StackEcosystem>([...backendEcosystems, ...uiEcosystems])
  if (
    packageManager &&
    !packageManager.isCustom &&
    packageManager.requiresEcosystems &&
    packageManager.requiresEcosystems.length > 0 &&
    combinedEcosystems.size > 0 &&
    !hasAnyEcosystemOverlap(packageManager.requiresEcosystems, combinedEcosystems)
  ) {
    hardIssues.push({
      id: `issue_pm_${packageManager.id}`,
      title: 'Incompatible package manager',
      message: `${packageManager.name} manages ${ecosystemList(packageManager.requiresEcosystems)} dependencies and does not match the selected stack.`,
      affectedCategoryIds: ['package-manager'],
      severity: 'hard',
      resolutionKind: 'ecosystem-mismatch',
    })
  }

  if (hardIssues.length > 0) {
    return {
      stackRevision,
      status: 'conflict',
      issues: hardIssues,
    }
  }

  // 9. Context-dependent BaaS advisories (valid overrides, never blocking)
  if (baas && !baas.isCustom && baas.baasCapabilities && baas.baasCapabilities.length > 0) {
    if (backendFramework && !backendFramework.isCustom) {
      advisories.push({
        id: `context_baas_backend_${baas.id}`,
        title: 'Combined BaaS and custom backend',
        message: `${baas.name} already provides managed backend capabilities. Keeping ${backendFramework.name} alongside it is valid when custom server logic is needed.`,
        affectedCategoryIds: ['backend-service', 'backend-framework'],
        severity: 'context',
        resolutionKind: 'baas-overlap',
      })
    }
    if (
      authentication &&
      !authentication.isCustom &&
      baas.baasCapabilities.includes('auth') &&
      authentication.id !== `${baas.id}-auth`
    ) {
      advisories.push({
        id: `context_baas_auth_${baas.id}_${authentication.id}`,
        title: 'Overlapping authentication providers',
        message: `${baas.name} includes built-in authentication. Keep ${authentication.name} if you intend to override it with a separate identity provider.`,
        affectedCategoryIds: ['backend-service', 'authentication'],
        severity: 'context',
        resolutionKind: 'baas-overlap',
      })
    }
  }

  // Integrated server-rendered frameworks note (informational, non-blocking)
  if (framework && INTEGRATED_VIEW_FULLSTACK_IDS.has(framework.id) && !frontend) {
    advisories.push({
      id: `context_integrated_view_${framework.id}`,
      title: 'Integrated server-rendered views',
      message: `${framework.name} renders views directly without requiring a separate JS frontend library.`,
      affectedCategoryIds: ['framework', 'frontend'],
      severity: 'context',
      resolutionKind: 'baas-overlap',
    })
  }

  // 10. Custom technologies or custom categories cannot be proven compatible locally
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
          severity: 'context',
          resolutionKind: 'custom-unverified',
        },
        ...advisories,
      ],
    }
  }

  return {
    stackRevision,
    status: 'compatible',
    issues: advisories,
  }
}

export function buildResolutionOptions(options: {
  selections: readonly StackSelectionItem[]
  customTechnologies?: Record<string, TechnologyDefinition>
  issues?: readonly CompatibilityIssue[]
}): {
  subtitle: string
  choices: ConflictResolutionOption[]
} {
  const selMap = new Map(options.selections.map((s) => [s.categoryId, s]))
  const frontendId = selMap.get('frontend')?.technologyId
  const frameworkId = selMap.get('framework')?.technologyId
  const backendFrameworkId = selMap.get('backend-framework')?.technologyId
  const customMap = options.customTechnologies ?? {}

  const frontend = resolveTechnology(frontendId ?? null, customMap)
  const framework = resolveTechnology(frameworkId ?? null, customMap)
  const backendFramework = resolveTechnology(backendFrameworkId ?? null, customMap)
  const primaryIssue = options.issues?.find((issue) => (issue.severity ?? 'hard') === 'hard')

  if (
    primaryIssue &&
    primaryIssue.resolutionKind !== 'frontend-framework-mismatch' &&
    primaryIssue.affectedCategoryIds.length > 0
  ) {
    const firstAffected = primaryIssue.affectedCategoryIds[0]!
    const affectedTech = resolveTechnology(
      selMap.get(firstAffected)?.technologyId ?? null,
      customMap,
    )
    const choices: ConflictResolutionOption[] = [
      {
        id: 'clear-secondary',
        title: `Clear ${affectedTech?.name ?? firstAffected}`,
        description: `Remove ${affectedTech?.name ?? 'the conflicting selection'} and keep the rest of your stack intact.`,
        applyChanges: [{ categoryId: firstAffected, technologyId: null }],
      },
    ]

    if (firstAffected === 'backend-runtime') {
      const owner = backendFramework ?? framework
      if (owner?.impliedRuntime) {
        const impliedTech = resolveTechnology(owner.impliedRuntime)
        if (impliedTech) {
          choices.push({
            id: 'switch-runtime',
            title: `Switch runtime to ${impliedTech.name}`,
            description: `Match the runtime expected by ${owner.name}.`,
            applyChanges: [{ categoryId: 'backend-runtime', technologyId: impliedTech.id }],
          })
        }
      }
    }

    if (firstAffected === 'programming-language') {
      const expected = findLanguageMismatch((categoryId) =>
        resolveTechnology(selMap.get(categoryId)?.technologyId ?? null, customMap),
      )?.expected
      if (expected) {
        choices.push({
          id: 'switch-language',
          title: `Switch language to ${expected.name}`,
          description: 'Match the language of your selected framework.',
          applyChanges: [{ categoryId: 'programming-language', technologyId: expected.id }],
        })
      }
    }

    choices.push({
      id: 'choose-framework',
      title: 'Choose a compatible option',
      description: `Open selection for ${firstAffected.replace(/-/g, ' ')}.`,
    })

    return {
      subtitle: primaryIssue.message,
      choices,
    }
  }

  const frontendName = frontend?.name ?? 'Selected frontend'
  const frameworkName = framework?.name ?? 'Selected framework'
  const preferredFramework = frontendId ? JS_FRAMEWORK_FOR_UI[frontendId] : undefined
  const preferredUi = framework ? UI_FOR_FRAMEWORK_ECOSYSTEM[framework.ecosystem] : undefined

  return {
    subtitle: `${frontendName} requires a compatible framework choice.`,
    choices: [
      {
        id: 'keep-frontend',
        title: `Keep ${frontendName}`,
        description: preferredFramework
          ? `Replace ${frameworkName} with ${preferredFramework.name}.`
          : 'Switch framework to match frontend ecosystem.',
        applyChanges: preferredFramework
          ? [{ categoryId: 'framework', technologyId: preferredFramework.id }]
          : undefined,
      },
      {
        id: 'keep-framework',
        title: `Keep ${frameworkName}`,
        description: preferredUi
          ? `Switch frontend to ${preferredUi.name}.`
          : 'Switch frontend to match framework ecosystem.',
        applyChanges: preferredUi
          ? [{ categoryId: 'frontend', technologyId: preferredUi.id }]
          : undefined,
      },
      {
        id: 'choose-framework',
        title: 'Choose another framework',
        description: 'Open framework selection dialog.',
      },
    ],
  }
}
