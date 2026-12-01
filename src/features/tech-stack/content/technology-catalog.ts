import techDartLogo from '@/assets/logos/tech-dart.svg'
import techDockerLogo from '@/assets/logos/tech-docker.svg'
import techDrizzleLogo from '@/assets/logos/tech-drizzle.svg'
import techFastapiLogo from '@/assets/logos/tech-fastapi.svg'
import techFirebaseLogo from '@/assets/logos/tech-firebase.svg'
import techFlutterLogo from '@/assets/logos/tech-flutter.svg'
import techMongodbLogo from '@/assets/logos/tech-mongodb.svg'
import techMysqlLogo from '@/assets/logos/tech-mysql.svg'
import techNextjsLogo from '@/assets/logos/tech-nextjs.svg'
import techNodejsLogo from '@/assets/logos/tech-nodejs.svg'
import techNuxtLogo from '@/assets/logos/tech-nuxt.png'
import techPostgresqlLogo from '@/assets/logos/tech-postgresql.svg'
import techPrismaLogo from '@/assets/logos/tech-prisma.svg'
import techPythonLogo from '@/assets/logos/tech-python.svg'
import techReactLogo from '@/assets/logos/tech-react.svg'
import techSqliteLogo from '@/assets/logos/tech-sqlite.svg'
import techTailwindLogo from '@/assets/logos/tech-tailwindcss.svg'
import techTanstackLogo from '@/assets/logos/tech-tanstack.svg'
import techVuejsLogo from '@/assets/logos/tech-vuejs.svg'
import type { StackCategoryDefinition, TechnologyDefinition } from '@/schemas/tech-stack'

export const TECH_LOGO_MAP: Record<string, string> = {
  react: techReactLogo,
  nextjs: techNextjsLogo,
  nodejs: techNodejsLogo,
  postgresql: techPostgresqlLogo,
  drizzle: techDrizzleLogo,
  tailwindcss: techTailwindLogo,
  vuejs: techVuejsLogo,
  nuxt: techNuxtLogo,
  tanstack: techTanstackLogo,
  mysql: techMysqlLogo,
  sqlite: techSqliteLogo,
  mongodb: techMongodbLogo,
  prisma: techPrismaLogo,
  flutter: techFlutterLogo,
  dart: techDartLogo,
  firebase: techFirebaseLogo,
  python: techPythonLogo,
  fastapi: techFastapiLogo,
  docker: techDockerLogo,
}

export const CORE_CATEGORY_DEFINITIONS: Record<string, StackCategoryDefinition> = {
  frontend: {
    id: 'frontend',
    name: 'Frontend',
    description: 'Select a UI library for interactive web views.',
    required: true,
    isCustom: false,
  },
  framework: {
    id: 'framework',
    name: 'Framework',
    description: 'Select an application framework for routing and rendering.',
    required: true,
    isCustom: false,
  },
  'backend-runtime': {
    id: 'backend-runtime',
    name: 'Backend runtime',
    description: 'Runtime environment for server handlers and background jobs.',
    required: true,
    isCustom: false,
  },
  'backend-framework': {
    id: 'backend-framework',
    name: 'Backend framework',
    description: 'API routing, validation, and request handling framework.',
    required: true,
    isCustom: false,
  },
  'programming-language': {
    id: 'programming-language',
    name: 'Programming language',
    description: 'Primary implementation language for core application logic.',
    required: true,
    isCustom: false,
  },
  'mobile-framework': {
    id: 'mobile-framework',
    name: 'Mobile framework',
    description: 'Cross-platform or native mobile UI toolkit.',
    required: true,
    isCustom: false,
  },
  'backend-service': {
    id: 'backend-service',
    name: 'Backend service',
    description: 'Managed authentication, data sync, or backend infrastructure.',
    required: true,
    isCustom: false,
  },
  'local-storage': {
    id: 'local-storage',
    name: 'Local storage',
    description: 'On-device offline cache and persistent local data store.',
    required: true,
    isCustom: false,
  },
  database: {
    id: 'database',
    name: 'Database',
    description: 'Required for storing user accounts, records, and app data.',
    required: true,
    isCustom: false,
  },
  orm: {
    id: 'orm',
    name: 'ORM',
    description: 'Select a data access layer after choosing your database.',
    required: true,
    isCustom: false,
  },
  styling: {
    id: 'styling',
    name: 'Styling',
    description: 'Select a CSS approach for responsive layouts.',
    required: true,
    isCustom: false,
  },
  deployment: {
    id: 'deployment',
    name: 'Deployment',
    description: 'Container or hosting workflow for shipping services.',
    required: false,
    isCustom: false,
  },
}

export const ADDITIONAL_CATEGORIES: readonly StackCategoryDefinition[] = [
  {
    id: 'authentication',
    name: 'Authentication',
    description: 'Sign-in, session management, and access control.',
    required: false,
    isCustom: false,
  },
  {
    id: 'testing',
    name: 'Testing',
    description: 'Unit, integration, and browser verification tools.',
    required: false,
    isCustom: false,
  },
  {
    id: 'file-storage',
    name: 'File storage',
    description: 'Object storage for uploads, receipts, and media.',
    required: false,
    isCustom: false,
  },
  {
    id: 'background-jobs',
    name: 'Background jobs',
    description: 'Scheduled tasks, reminders, and asynchronous queues.',
    required: false,
    isCustom: false,
  },
  {
    id: 'package-manager',
    name: 'Package manager',
    description: 'Dependency resolution and workspace script runner.',
    required: false,
    isCustom: false,
  },
  {
    id: 'deployment',
    name: 'Deployment',
    description: 'Container or cloud hosting configuration.',
    required: false,
    isCustom: false,
  },
]

export const CATALOG_TECHNOLOGIES: readonly TechnologyDefinition[] = [
  {
    id: 'react',
    name: 'React',
    categoryId: 'frontend',
    shortDescription: 'Component-based UI library',
    ecosystem: 'react',
    logoKey: 'react',
    isCustom: false,
    aliases: ['reactjs'],
    details: {
      whyItFits: 'Supports interactive forms, stateful dashboards, and reusable view components.',
      advantages: [
        'Component-driven architecture',
        'Broad TypeScript tooling support',
        'Pairs with React frameworks',
      ],
      considerations: ['Requires a companion routing or full-stack framework for SSR and APIs'],
      relevantTo: ['Interactive UI', 'Component library', 'Web views'],
    },
  },
  {
    id: 'vuejs',
    name: 'Vue.js',
    categoryId: 'frontend',
    shortDescription: 'Progressive UI framework',
    ecosystem: 'vue',
    logoKey: 'vuejs',
    isCustom: false,
    aliases: ['vue', 'vue 3'],
    details: {
      whyItFits: 'Declarative template syntax with built-in reactive primitives.',
      advantages: [
        'Single-file components',
        'Approachable reactive state',
        'First-class Nuxt pairing',
      ],
      considerations: ['Requires a Vue-compatible full-stack framework such as Nuxt'],
      relevantTo: ['Reactive templates', 'Web UI'],
    },
  },
  {
    id: 'nextjs',
    name: 'Next.js',
    categoryId: 'framework',
    shortDescription: 'Full-stack React framework',
    ecosystem: 'react',
    logoKey: 'nextjs',
    isCustom: false,
    aliases: ['next'],
    details: {
      whyItFits: 'Combines App Router rendering, routing, and API endpoints in one workspace.',
      advantages: ['Server Actions & API routes', 'Integrated file routing', 'React ecosystem'],
      considerations: ['App Router server/client boundary conventions to learn'],
      relevantTo: ['Full-stack React', 'Server rendering', 'API routes'],
    },
  },
  {
    id: 'tanstack-start',
    name: 'TanStack Start',
    categoryId: 'framework',
    shortDescription: 'Type-safe React framework',
    ecosystem: 'react',
    logoKey: 'tanstack',
    isCustom: false,
    aliases: ['tanstack', 'ts start'],
    details: {
      whyItFits: 'End-to-end type-safe routing and server functions tailored to React apps.',
      advantages: ['Type-safe file router', 'Server Functions', 'Full control of client router'],
      considerations: ['Fewer built-in opinionated abstractions than Next.js'],
      relevantTo: ['Type-safe routing', 'React full-stack'],
    },
  },
  {
    id: 'nuxt',
    name: 'Nuxt',
    categoryId: 'framework',
    shortDescription: 'Full-stack Vue framework',
    ecosystem: 'vue',
    logoKey: 'nuxt',
    isCustom: false,
    aliases: ['nuxtjs', 'nuxt 3'],
    details: {
      whyItFits: 'File-based routing and Nitro server endpoints designed for Vue applications.',
      advantages: [
        'Nitro server routes',
        'Auto-imported Vue composables',
        'Vue SSR out of the box',
      ],
      considerations: ['Scoped to the Vue.js ecosystem rather than React components'],
      relevantTo: ['Vue full-stack', 'Server routes'],
    },
  },
  {
    id: 'nodejs',
    name: 'Node.js',
    categoryId: 'backend-runtime',
    shortDescription: 'JavaScript runtime',
    ecosystem: 'runtime',
    logoKey: 'nodejs',
    isCustom: false,
    aliases: ['node'],
  },
  {
    id: 'postgresql',
    name: 'PostgreSQL',
    categoryId: 'database',
    shortDescription: 'Relational database',
    ecosystem: 'database',
    logoKey: 'postgresql',
    isCustom: false,
    aliases: ['postgres', 'pg'],
    details: {
      whyItFits:
        'Supports structured financial records, relational queries, and transactional operations.',
      advantages: ['Relational data modeling', 'Transaction support', 'Rich querying capabilities'],
      considerations: [
        'Requires database administration or a managed service',
        'More setup than an embedded database',
      ],
      relevantTo: ['Financial records', 'Transactions', 'Reporting'],
    },
  },
  {
    id: 'mysql',
    name: 'MySQL',
    categoryId: 'database',
    shortDescription: 'Relational database',
    ecosystem: 'database',
    logoKey: 'mysql',
    isCustom: false,
    aliases: ['mariadb'],
    details: {
      whyItFits: 'Proven relational schema and transactional support for multi-user web apps.',
      advantages: [
        'Full ACID transactions',
        'Widely supported hosting',
        'Predictable schema modeling',
      ],
      considerations: ['Requires managed DB provisioning and server setup'],
      relevantTo: ['Multi-user web app', 'Relational records'],
    },
  },
  {
    id: 'sqlite',
    name: 'SQLite',
    categoryId: 'database',
    shortDescription: 'Embedded relational database',
    ecosystem: 'database',
    logoKey: 'sqlite',
    isCustom: false,
    aliases: ['libsql'],
    details: {
      whyItFits: 'Zero-config embedded SQL database ideal for local files or simpler deployments.',
      advantages: [
        'Single-file storage',
        'Single-writer ACID reliability',
        'Minimal operational setup',
      ],
      considerations: ['Concurrent write limits under heavy multi-user server traffic'],
      relevantTo: ['Local storage', 'Offline cache', 'Simpler apps'],
    },
  },
  {
    id: 'sqlite-local',
    name: 'SQLite',
    categoryId: 'local-storage',
    shortDescription: 'Embedded relational storage',
    ecosystem: 'database',
    logoKey: 'sqlite',
    isCustom: false,
    aliases: ['sqlite'],
  },
  {
    id: 'mongodb',
    name: 'MongoDB',
    categoryId: 'database',
    shortDescription: 'Document database',
    ecosystem: 'database',
    logoKey: 'mongodb',
    isCustom: false,
    aliases: ['mongo', 'nosql'],
    details: {
      whyItFits: 'Flexible JSON-like documents when schemas evolve rapidly.',
      advantages: ['Schema flexibility', 'Nested document storage', 'Horizontal scaling options'],
      considerations: ['Cross-collection relational joins require careful modeling'],
      relevantTo: ['Document catalogs', 'Semi-structured records'],
    },
  },
  {
    id: 'drizzle',
    name: 'Drizzle',
    categoryId: 'orm',
    shortDescription: 'TypeScript SQL ORM',
    ecosystem: 'orm',
    logoKey: 'drizzle',
    isCustom: false,
    aliases: ['drizzle orm'],
    details: {
      whyItFits: 'Type-safe SQL queries and straightforward schema migrations close to SQL.',
      advantages: ['TypeScript schema inference', 'Lightweight SQL builder', 'Zero binary runtime'],
      considerations: ['Works with SQL databases (PostgreSQL, MySQL, SQLite)'],
      relevantTo: ['SQL queries', 'Schema migrations', 'Type safety'],
    },
  },
  {
    id: 'prisma',
    name: 'Prisma',
    categoryId: 'orm',
    shortDescription: 'Schema-driven TypeScript ORM',
    ecosystem: 'orm',
    logoKey: 'prisma',
    isCustom: false,
    aliases: ['prisma orm'],
    details: {
      whyItFits: 'Declarative schema file with generated typed client and migration workflow.',
      advantages: ['Readable schema DSL', 'Integrated migrations', 'Generated typed queries'],
      considerations: ['Schema generation step required after model updates'],
      relevantTo: ['Data modeling', 'TypeScript ORM'],
    },
  },
  {
    id: 'tailwindcss',
    name: 'Tailwind CSS',
    categoryId: 'styling',
    shortDescription: 'Utility-first CSS',
    ecosystem: 'styling',
    logoKey: 'tailwindcss',
    isCustom: false,
    aliases: ['tailwind'],
  },
  {
    id: 'flutter',
    name: 'Flutter',
    categoryId: 'mobile-framework',
    shortDescription: 'Cross-platform UI toolkit',
    ecosystem: 'flutter',
    logoKey: 'flutter',
    isCustom: false,
    aliases: [],
  },
  {
    id: 'dart',
    name: 'Dart',
    categoryId: 'programming-language',
    shortDescription: 'Client-optimized language',
    ecosystem: 'flutter',
    logoKey: 'dart',
    isCustom: false,
    aliases: [],
  },
  {
    id: 'firebase',
    name: 'Firebase',
    categoryId: 'backend-service',
    shortDescription: 'Managed backend & auth',
    ecosystem: 'utility',
    logoKey: 'firebase',
    isCustom: false,
    aliases: ['firestore'],
  },
  {
    id: 'python',
    name: 'Python',
    categoryId: 'programming-language',
    shortDescription: 'General-purpose language',
    ecosystem: 'python',
    logoKey: 'python',
    isCustom: false,
    aliases: ['py'],
  },
  {
    id: 'fastapi',
    name: 'FastAPI',
    categoryId: 'backend-framework',
    shortDescription: 'Async Python API framework',
    ecosystem: 'python',
    logoKey: 'fastapi',
    isCustom: false,
    aliases: [],
  },
  {
    id: 'docker',
    name: 'Docker',
    categoryId: 'deployment',
    shortDescription: 'Container runtime',
    ecosystem: 'deployment',
    logoKey: 'docker',
    isCustom: false,
    aliases: ['containers'],
  },
]

export const CATALOG_BY_ID: Record<string, TechnologyDefinition> = Object.fromEntries(
  CATALOG_TECHNOLOGIES.map((item) => [item.id, item]),
)

export function resolveTechnology(
  technologyId: string | null,
  customTechnologies: Record<string, TechnologyDefinition> = {},
): TechnologyDefinition | null {
  if (!technologyId) {
    return null
  }
  return customTechnologies[technologyId] ?? CATALOG_BY_ID[technologyId] ?? null
}

export function getSearchPlaceholder(categoryId: string, categoryName: string): string {
  switch (categoryId) {
    case 'frontend':
      return 'Search frontend libraries...'
    case 'framework':
      return 'Search frameworks...'
    case 'database':
      return 'Search databases...'
    case 'orm':
      return 'Search ORMs...'
    default:
      return `Search ${categoryName.toLowerCase()}...`
  }
}

export function getSelectorDialogTitle(categoryId: string, categoryName: string): string {
  switch (categoryId) {
    case 'frontend':
      return 'Choose a frontend'
    case 'framework':
      return 'Choose a framework'
    case 'database':
      return 'Choose a database'
    case 'orm':
      return 'Choose an ORM'
    default:
      return `Choose ${categoryName.toLowerCase()}`
  }
}

export function searchCatalogTechnologies(
  categoryId: string,
  query: string,
  customTechnologies: Record<string, TechnologyDefinition> = {},
): TechnologyDefinition[] {
  const normalizedQuery = query.trim().toLowerCase()
  const baseItems = CATALOG_TECHNOLOGIES.filter((item) => item.categoryId === categoryId)
  const customItems = Object.values(customTechnologies).filter(
    (item) => item.categoryId === categoryId,
  )

  const deduped = new Map<string, TechnologyDefinition>()
  for (const item of [...baseItems, ...customItems]) {
    if (!deduped.has(item.id)) {
      deduped.set(item.id, item)
    }
  }

  const allCategoryTechs = Array.from(deduped.values())
  if (normalizedQuery.length === 0) {
    return allCategoryTechs
  }

  return allCategoryTechs.filter((tech) => {
    if (tech.name.toLowerCase().includes(normalizedQuery)) return true
    if (tech.shortDescription.toLowerCase().includes(normalizedQuery)) return true
    return tech.aliases.some((alias) => alias.toLowerCase().includes(normalizedQuery))
  })
}

export interface ComparisonColumn {
  technologyId: string
  name: string
  logoKey?: string
}

export interface ComparisonRow {
  dimension: string
  values: string[]
}

export interface CategoryComparisonTable {
  title: string
  columns: ComparisonColumn[]
  rows: ComparisonRow[]
}

export function getCategoryComparisonTable(options: {
  categoryId: string
  isFintrackProject: boolean
}): CategoryComparisonTable | null {
  if (options.categoryId === 'database') {
    return {
      title: 'Compare databases',
      columns: [
        { technologyId: 'postgresql', name: 'PostgreSQL', logoKey: 'postgresql' },
        { technologyId: 'mysql', name: 'MySQL', logoKey: 'mysql' },
        { technologyId: 'sqlite', name: 'SQLite', logoKey: 'sqlite' },
      ],
      rows: [
        { dimension: 'Data model', values: ['Relational', 'Relational', 'Relational'] },
        {
          dimension: 'Deployment',
          values: ['Server / managed', 'Server / managed', 'Embedded file'],
        },
        {
          dimension: 'Transactions',
          values: ['Full ACID', 'Full ACID', 'Single-writer ACID'],
        },
        {
          dimension: 'Project fit',
          values: [
            options.isFintrackProject ? 'Multi-user finance' : 'Relational web apps',
            'Multi-user web app',
            'Local / simpler apps',
          ],
        },
        {
          dimension: 'Considerations',
          values: ['Managed DB setup', 'Managed DB setup', 'Concurrent write limits'],
        },
      ],
    }
  }

  if (options.categoryId === 'framework') {
    return {
      title: 'Compare frameworks',
      columns: [
        { technologyId: 'nextjs', name: 'Next.js', logoKey: 'nextjs' },
        { technologyId: 'tanstack-start', name: 'TanStack Start', logoKey: 'tanstack' },
        { technologyId: 'nuxt', name: 'Nuxt', logoKey: 'nuxt' },
      ],
      rows: [
        { dimension: 'UI ecosystem', values: ['React', 'React', 'Vue.js'] },
        {
          dimension: 'Routing',
          values: ['App Router', 'Type-safe file router', 'File-based router'],
        },
        {
          dimension: 'Full-stack',
          values: ['Server Actions & API', 'Server Functions', 'Nitro server routes'],
        },
        {
          dimension: 'Project fit',
          values: [
            options.isFintrackProject ? 'Recommended for Fintrack' : 'Full-stack React apps',
            'Type-safe alternative',
            'Vue-based projects',
          ],
        },
      ],
    }
  }

  return null
}
