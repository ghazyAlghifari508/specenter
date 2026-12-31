import type {
  ArchitectureMode,
  BaaSCapability,
  DatabaseKind,
  DeploymentKind,
  StackCategoryDefinition,
  StackEcosystem,
  TechnologyDefinition,
  TechnologyPlatform,
  TechnologyResponsibility,
} from '@/schemas/tech-stack'

export const CORE_CATEGORY_DEFINITIONS: Record<string, StackCategoryDefinition> = {
  frontend: {
    id: 'frontend',
    name: 'Frontend',
    description: 'Select a UI library or framework for browser views.',
    required: true,
    isCustom: false,
  },
  framework: {
    id: 'framework',
    name: 'Framework',
    description: 'Select an integrated full-stack framework for routing, UI, and server logic.',
    required: true,
    isCustom: false,
  },
  'backend-runtime': {
    id: 'backend-runtime',
    name: 'Backend runtime',
    description: 'Execution runtime for server code when not already implied by the framework.',
    required: false,
    isCustom: false,
  },
  'backend-framework': {
    id: 'backend-framework',
    name: 'Backend framework',
    description: 'Independent API routing, validation, and server application framework.',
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
    name: 'Backend-as-a-Service',
    description:
      'Managed backend platform offering auth, database, storage, realtime, or functions.',
    required: false,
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
    description: 'Primary application database for user records and persistent domain data.',
    required: true,
    isCustom: false,
  },
  cache: {
    id: 'cache',
    name: 'Cache & queue store',
    description: 'Auxiliary in-memory store for caching, sessions, rate limiting, or queues.',
    required: false,
    isCustom: false,
  },
  orm: {
    id: 'orm',
    name: 'ORM',
    description: 'Data access layer compatible with your selected backend ecosystem and database.',
    required: true,
    isCustom: false,
  },
  styling: {
    id: 'styling',
    name: 'Styling',
    description: 'Styling system for layouts, spacing, and visual theming.',
    required: true,
    isCustom: false,
  },
  'ui-library': {
    id: 'ui-library',
    name: 'UI component library',
    description: 'Reusable component kit or headless primitives matching your UI ecosystem.',
    required: false,
    isCustom: false,
  },
  authentication: {
    id: 'authentication',
    name: 'Authentication',
    description: 'Sign-in, session management, OAuth, and access control when accounts are needed.',
    required: false,
    isCustom: false,
  },
  'package-manager': {
    id: 'package-manager',
    name: 'Package manager',
    description: 'Dependency resolution and script runner matching your project ecosystem.',
    required: false,
    isCustom: false,
  },
  deployment: {
    id: 'deployment',
    name: 'Deployment',
    description: 'Hosting provider, deployment target, containerization, or orchestration tool.',
    required: false,
    isCustom: false,
  },
}

export const ADDITIONAL_CATEGORIES: readonly StackCategoryDefinition[] = [
  {
    id: 'backend-service',
    name: 'Backend-as-a-Service',
    description: 'Managed backend platform for auth, database, storage, realtime, or functions.',
    required: false,
    isCustom: false,
  },
  {
    id: 'authentication',
    name: 'Authentication',
    description: 'Sign-in, session management, and access control.',
    required: false,
    isCustom: false,
  },
  {
    id: 'ui-library',
    name: 'UI component library',
    description: 'Reusable component library or headless UI primitives.',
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
    id: 'cache',
    name: 'Cache & queue store',
    description: 'Auxiliary cache, pub/sub, or queue data store such as Redis.',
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
    id: 'deployment',
    name: 'Deployment',
    description: 'Hosting provider, containerization, or orchestration setup.',
    required: false,
    isCustom: false,
  },
]

const JS_TS_ECOSYSTEMS: StackEcosystem[] = [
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
]

const WEB_MODES: ArchitectureMode[] = ['separate-frontend-backend', 'full-stack-framework']
const ALL_API_MODES: ArchitectureMode[] = [
  'separate-frontend-backend',
  'mobile-with-backend',
  'backend-only',
]
const MOBILE_MODES: ArchitectureMode[] = [
  'mobile-with-backend',
  'mobile-baas',
  'mobile-client-only',
]

const ALL_PLATFORMS: TechnologyPlatform[] = ['web', 'mobile', 'backend']

interface TechInput {
  id: string
  name: string
  categoryId: string
  supportedCategoryIds?: string[]
  shortDescription: string
  ecosystem: StackEcosystem
  responsibilities?: TechnologyResponsibility[]
  platforms?: TechnologyPlatform[]
  architectureModes?: ArchitectureMode[]
  compatibleEcosystems?: StackEcosystem[]
  requiresEcosystems?: StackEcosystem[]
  compatibleDatabases?: DatabaseKind[]
  databaseKind?: DatabaseKind
  deploymentKind?: DeploymentKind
  baasCapabilities?: BaaSCapability[]
  impliedRuntime?: string
  impliedLanguage?: string
  requiresFrameworkIds?: string[]
  logoKey?: string
  darkLogoKey?: string
  aliases?: string[]
  details?: TechnologyDefinition['details']
}

function tech(input: TechInput): TechnologyDefinition {
  return {
    ...input,
    isCustom: false,
    aliases: input.aliases ?? [],
  }
}

export const CATALOG_TECHNOLOGIES: readonly TechnologyDefinition[] = [
  // ── 6.1 Web Frontend ───────────────────────────────────────────────────
  tech({
    id: 'react',
    name: 'React',
    categoryId: 'frontend',
    shortDescription: 'Component-based UI library',
    ecosystem: 'react',
    responsibilities: ['ui'],
    platforms: ['web'],
    architectureModes: WEB_MODES,
    impliedRuntime: 'nodejs',
    logoKey: 'react',
    aliases: ['reactjs', 'react 19'],
    details: {
      whyItFits: 'Supports interactive forms, stateful dashboards, and reusable view components.',
      advantages: [
        'Component-driven architecture',
        'Broad TypeScript tooling support',
        'Pairs with Next.js, TanStack Start, React Router, or any REST/GraphQL API',
      ],
      considerations: ['Needs a companion routing or full-stack framework for SSR and APIs'],
      relevantTo: ['Interactive UI', 'Component library', 'Web views'],
    },
  }),
  tech({
    id: 'vuejs',
    name: 'Vue.js',
    categoryId: 'frontend',
    shortDescription: 'Progressive reactive UI framework',
    ecosystem: 'vue',
    responsibilities: ['ui'],
    platforms: ['web'],
    architectureModes: WEB_MODES,
    logoKey: 'vuejs',
    aliases: ['vue', 'vue 3'],
    details: {
      whyItFits: 'Declarative template syntax with built-in reactive primitives.',
      advantages: [
        'Single-file components',
        'Approachable reactive state',
        'Pairs with Nuxt or any independent backend API',
      ],
      considerations: ['In full-stack mode, pair with Vue-compatible frameworks such as Nuxt'],
      relevantTo: ['Reactive templates', 'Web UI'],
    },
  }),
  tech({
    id: 'svelte',
    name: 'Svelte',
    categoryId: 'frontend',
    shortDescription: 'Compiled reactive UI framework',
    ecosystem: 'svelte',
    responsibilities: ['ui'],
    platforms: ['web'],
    architectureModes: WEB_MODES,
    logoKey: 'svelte',
    aliases: ['svelte 5'],
    details: {
      whyItFits: 'Compiles components to lean DOM updates with minimal runtime overhead.',
      advantages: [
        'Small bundle footprint',
        'Concise component syntax',
        'Pairs with SvelteKit or any API',
      ],
      considerations: ['Smaller third-party UI library ecosystem than React'],
      relevantTo: ['Fast interactive UI', 'Lightweight web apps'],
    },
  }),
  tech({
    id: 'angular',
    name: 'Angular',
    categoryId: 'frontend',
    shortDescription: 'Structured TypeScript web platform',
    ecosystem: 'angular',
    responsibilities: ['ui', 'routing'],
    platforms: ['web'],
    architectureModes: ['separate-frontend-backend'],
    logoKey: 'angular',
    aliases: ['angularjs'],
    details: {
      whyItFits: 'Opinionated architecture with dependency injection, routing, and typed forms.',
      advantages: [
        'Batteries-included CLI and router',
        'Consistent team conventions',
        'Strong TypeScript support',
      ],
      considerations: ['Steeper initial learning curve for smaller apps'],
      relevantTo: ['Enterprise web apps', 'Complex multi-team UI'],
    },
  }),
  tech({
    id: 'solidjs',
    name: 'SolidJS',
    categoryId: 'frontend',
    shortDescription: 'Fine-grained reactive UI library',
    ecosystem: 'solid',
    responsibilities: ['ui'],
    platforms: ['web'],
    architectureModes: ['separate-frontend-backend'],
    logoKey: 'solidjs',
    aliases: ['solid'],
    details: {
      whyItFits:
        'Familiar JSX ergonomics with fine-grained signals and minimal re-render overhead.',
      advantages: ['High runtime performance', 'Signal-based reactivity', 'TypeScript-first'],
      considerations: ['Smaller ecosystem than React or Vue'],
      relevantTo: ['High-frequency updates', 'Interactive dashboards'],
    },
  }),
  tech({
    id: 'astro',
    name: 'Astro',
    categoryId: 'frontend',
    supportedCategoryIds: ['framework'],
    shortDescription: 'Content-first web framework with islands',
    ecosystem: 'astro',
    responsibilities: ['ui', 'ssr', 'routing'],
    platforms: ['web'],
    architectureModes: WEB_MODES,
    logoKey: 'astro',
    darkLogoKey: 'astro',
    aliases: ['astrojs'],
    details: {
      whyItFits: 'Ships minimal client JavaScript for marketing, docs, and content-driven sites.',
      advantages: [
        'Zero JS by default',
        'Islands architecture',
        'Multi-framework component support',
      ],
      considerations: [
        'Less suited for heavily stateful real-time dashboards without interactive islands',
      ],
      relevantTo: ['Informational websites', 'Blogs & docs', 'Marketing sites'],
    },
  }),
  tech({
    id: 'vanilla-web',
    name: 'HTML, CSS & JavaScript',
    categoryId: 'frontend',
    shortDescription: 'Standards-based web UI without a JS framework',
    ecosystem: 'vanilla',
    responsibilities: ['ui'],
    platforms: ['web'],
    architectureModes: ['separate-frontend-backend'],
    logoKey: 'html5',
    aliases: ['html', 'vanilla', 'vanilla js', 'plain html'],
    details: {
      whyItFits:
        'Zero framework overhead for simple static sites, brochures, and lightweight pages.',
      advantages: ['No bundler required', 'Fastest load times', 'Long-term browser stability'],
      considerations: ['Manual state management as interactive complexity grows'],
      relevantTo: ['Static sites', 'Landing pages', 'Simple web tools'],
    },
  }),

  // ── 6.2 Mobile Frontend ────────────────────────────────────────────────
  tech({
    id: 'flutter',
    name: 'Flutter',
    categoryId: 'mobile-framework',
    shortDescription: 'Cross-platform mobile UI toolkit (Dart)',
    ecosystem: 'flutter',
    responsibilities: ['mobile-ui'],
    platforms: ['mobile'],
    architectureModes: MOBILE_MODES,
    impliedLanguage: 'dart',
    logoKey: 'flutter',
    aliases: [],
    details: {
      whyItFits: 'Compiles a single Dart codebase to native iOS and Android interfaces.',
      advantages: [
        'Consistent cross-platform UI',
        'Rich built-in Material/Cupertino widgets',
        'Fast hot reload',
      ],
      considerations: ['Uses Dart rather than JavaScript/TypeScript'],
      relevantTo: ['iOS & Android', 'Cross-platform mobile'],
    },
  }),
  tech({
    id: 'react-native',
    name: 'React Native',
    categoryId: 'mobile-framework',
    shortDescription: 'Native mobile UI built with React',
    ecosystem: 'react',
    responsibilities: ['mobile-ui'],
    platforms: ['mobile'],
    architectureModes: MOBILE_MODES,
    impliedLanguage: 'typescript',
    logoKey: 'react',
    aliases: ['rn'],
    details: {
      whyItFits:
        'Reuses React patterns and TypeScript to render real native iOS and Android components.',
      advantages: [
        'Shared JS/TS skills with web',
        'Large native module ecosystem',
        'Native platform widgets',
      ],
      considerations: ['Often paired with Expo to streamline builds, routing, and native tooling'],
      relevantTo: ['iOS & Android', 'TypeScript mobile teams'],
    },
  }),
  tech({
    id: 'expo',
    name: 'Expo',
    categoryId: 'mobile-framework',
    shortDescription: 'Managed tooling & framework built on React Native',
    ecosystem: 'react',
    responsibilities: ['mobile-ui', 'mobile-tooling', 'routing'],
    platforms: ['mobile'],
    architectureModes: MOBILE_MODES,
    impliedLanguage: 'typescript',
    logoKey: 'expo',
    darkLogoKey: 'expo',
    aliases: ['expo router'],
    details: {
      whyItFits:
        'Builds on top of React Native with file-based routing, native module APIs, and managed builds.',
      advantages: [
        'Simplified native setup',
        'EAS cloud builds and OTA updates',
        'Built-in SDK APIs',
      ],
      considerations: [
        'Toolchain layer on top of React Native; custom native binaries still use prebuild',
      ],
      relevantTo: ['React Native apps', 'Rapid mobile delivery'],
    },
  }),
  tech({
    id: 'swiftui',
    name: 'SwiftUI',
    categoryId: 'mobile-framework',
    shortDescription: 'Native Apple declarative UI framework',
    ecosystem: 'swift',
    responsibilities: ['mobile-ui'],
    platforms: ['mobile'],
    architectureModes: MOBILE_MODES,
    impliedLanguage: 'swift',
    logoKey: 'swift',
    aliases: ['ios native', 'swift ui'],
    details: {
      whyItFits: 'First-party declarative UI framework for iOS, iPadOS, and macOS applications.',
      advantages: [
        'Full native Apple API access',
        'Smooth system animations',
        'Zero cross-platform bridge',
      ],
      considerations: ['Targets Apple platforms only; Android requires a separate codebase'],
      relevantTo: ['Native iOS', 'Apple ecosystem'],
    },
  }),
  tech({
    id: 'kotlin-compose',
    name: 'Kotlin + Jetpack Compose',
    categoryId: 'mobile-framework',
    shortDescription: 'Native Android declarative UI toolkit',
    ecosystem: 'kotlin',
    responsibilities: ['mobile-ui'],
    platforms: ['mobile'],
    architectureModes: MOBILE_MODES,
    impliedLanguage: 'kotlin',
    logoKey: 'kotlin',
    aliases: ['jetpack compose', 'android native', 'compose'],
    details: {
      whyItFits: 'Modern first-party UI toolkit for native Android applications.',
      advantages: [
        'First-class Material 3 support',
        'Direct Android SDK access',
        'Concise Kotlin state APIs',
      ],
      considerations: ['Targets Android natively; iOS requires SwiftUI or Compose Multiplatform'],
      relevantTo: ['Native Android', 'Device hardware integrations'],
    },
  }),
  tech({
    id: 'ionic',
    name: 'Ionic',
    categoryId: 'mobile-framework',
    shortDescription: 'Hybrid mobile UI kit using web technologies',
    ecosystem: 'javascript',
    responsibilities: ['mobile-ui', 'ui-library'],
    platforms: ['mobile'],
    architectureModes: MOBILE_MODES,
    logoKey: 'ionic',
    aliases: ['ionic framework'],
    details: {
      whyItFits:
        'Provides mobile-styled web components for React, Vue, or Angular wrapped natively.',
      advantages: [
        'Reuses web frameworks',
        'Adaptive iOS/Android component styling',
        'Pairs with Capacitor',
      ],
      considerations: ['Runs inside a native WebView rather than native OS widget trees'],
      relevantTo: ['Hybrid web-to-mobile', 'Shared web codebase'],
    },
  }),
  tech({
    id: 'capacitor',
    name: 'Capacitor',
    categoryId: 'mobile-framework',
    shortDescription: 'Native runtime bridge for web apps on iOS/Android',
    ecosystem: 'javascript',
    responsibilities: ['mobile-bridge'],
    platforms: ['mobile'],
    architectureModes: MOBILE_MODES,
    logoKey: 'capacitor',
    aliases: [],
    details: {
      whyItFits:
        'Packages an existing web application into native iOS and Android shells with plugin access.',
      advantages: [
        'Direct access to camera, storage, and push APIs',
        'Web-first workflow',
        'Not tied to one UI kit',
      ],
      considerations: ['Bridge layer, not a standalone UI framework; pair with a web UI library'],
      relevantTo: ['Web-to-mobile packaging', 'PWA to native'],
    },
  }),

  // ── 6.3 Full-stack Frameworks (some also serve backend-framework) ──────
  tech({
    id: 'nextjs',
    name: 'Next.js',
    categoryId: 'framework',
    shortDescription: 'Full-stack React framework',
    ecosystem: 'react',
    responsibilities: ['full-stack', 'routing', 'ssr', 'api'],
    platforms: ['web'],
    architectureModes: ['full-stack-framework'],
    requiresEcosystems: ['react'],
    impliedRuntime: 'nodejs',
    logoKey: 'nextjs',
    darkLogoKey: 'nextjs',
    aliases: ['next', 'next.js'],
    details: {
      whyItFits: 'Combines App Router rendering, routing, and API endpoints in one workspace.',
      advantages: ['Server Actions & API routes', 'Integrated file routing', 'React ecosystem'],
      considerations: ['App Router server/client boundary conventions to learn'],
      relevantTo: ['Full-stack React', 'Server rendering', 'API routes'],
    },
  }),
  tech({
    id: 'tanstack-start',
    name: 'TanStack Start',
    categoryId: 'framework',
    shortDescription: 'Type-safe React full-stack framework',
    ecosystem: 'react',
    responsibilities: ['full-stack', 'routing', 'ssr', 'api'],
    platforms: ['web'],
    architectureModes: ['full-stack-framework'],
    requiresEcosystems: ['react'],
    impliedRuntime: 'nodejs',
    logoKey: 'tanstack',
    darkLogoKey: 'tanstack',
    aliases: ['tanstack', 'ts start'],
    details: {
      whyItFits: 'End-to-end type-safe routing and server functions tailored to React apps.',
      advantages: ['Type-safe file router', 'Server Functions', 'Full control of client router'],
      considerations: ['Fewer built-in opinionated abstractions than Next.js'],
      relevantTo: ['Type-safe routing', 'React full-stack'],
    },
  }),
  tech({
    id: 'nuxt',
    name: 'Nuxt',
    categoryId: 'framework',
    shortDescription: 'Full-stack Vue framework',
    ecosystem: 'vue',
    responsibilities: ['full-stack', 'routing', 'ssr', 'api'],
    platforms: ['web'],
    architectureModes: ['full-stack-framework'],
    requiresEcosystems: ['vue'],
    impliedRuntime: 'nodejs',
    logoKey: 'nuxt',
    aliases: ['nuxtjs', 'nuxt 3', 'nuxt 4'],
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
  }),
  tech({
    id: 'sveltekit',
    name: 'SvelteKit',
    categoryId: 'framework',
    shortDescription: 'Full-stack Svelte application framework',
    ecosystem: 'svelte',
    responsibilities: ['full-stack', 'routing', 'ssr', 'api'],
    platforms: ['web'],
    architectureModes: ['full-stack-framework'],
    requiresEcosystems: ['svelte'],
    impliedRuntime: 'nodejs',
    logoKey: 'svelte',
    aliases: ['svelte kit'],
    details: {
      whyItFits: 'Integrated routing, form actions, SSR, and API routes built around Svelte.',
      advantages: [
        'Progressive form actions',
        'Multi-platform deploy adapters',
        'Lean output bundles',
      ],
      considerations: ['Scoped to the Svelte UI ecosystem'],
      relevantTo: ['Svelte full-stack', 'Fast SSR web apps'],
    },
  }),
  tech({
    id: 'react-router',
    name: 'React Router v7',
    categoryId: 'framework',
    shortDescription: 'Full-stack React framework (Remix successor)',
    ecosystem: 'react',
    responsibilities: ['full-stack', 'routing', 'ssr', 'api'],
    platforms: ['web'],
    architectureModes: ['full-stack-framework'],
    requiresEcosystems: ['react'],
    impliedRuntime: 'nodejs',
    logoKey: 'reactrouter',
    aliases: ['remix', 'remix v2', 'react router framework mode', 'react router 7'],
    details: {
      whyItFits: 'Vite-powered Framework Mode unifying Remix loaders/actions with React Router.',
      advantages: [
        'Web-standard Request/Response APIs',
        'Nested parallel loaders',
        'SSR, SPA, or pre-render modes',
      ],
      considerations: ['Replaces standalone Remix v2 for new full-stack React projects'],
      relevantTo: ['Full-stack React', 'Nested routing', 'Progressive enhancement'],
    },
  }),
  tech({
    id: 'laravel',
    name: 'Laravel',
    categoryId: 'framework',
    supportedCategoryIds: ['backend-framework'],
    shortDescription: 'Full-stack & API PHP framework',
    ecosystem: 'php',
    responsibilities: ['full-stack', 'api', 'routing', 'ssr'],
    platforms: ['web', 'backend', 'mobile'],
    architectureModes: [
      'full-stack-framework',
      'separate-frontend-backend',
      'mobile-with-backend',
      'backend-only',
    ],
    impliedRuntime: 'php',
    impliedLanguage: 'php',
    logoKey: 'laravel',
    aliases: ['laravel 11', 'laravel 12'],
    details: {
      whyItFits:
        'Batteries-included PHP framework for integrated Blade/Inertia apps or REST API backends.',
      advantages: [
        'Eloquent ORM, queues, and auth built in',
        'Mature ecosystem (Sanctum, Horizon)',
        'Works standalone or with React/Vue/Svelte',
      ],
      considerations: ['Requires PHP runtime and Composer dependency management'],
      relevantTo: ['PHP web apps', 'REST API backends', 'CRUD & SaaS'],
    },
  }),
  tech({
    id: 'rails',
    name: 'Ruby on Rails',
    categoryId: 'framework',
    supportedCategoryIds: ['backend-framework'],
    shortDescription: 'Convention-over-configuration Ruby framework',
    ecosystem: 'ruby',
    responsibilities: ['full-stack', 'api', 'routing', 'ssr'],
    platforms: ['web', 'backend', 'mobile'],
    architectureModes: [
      'full-stack-framework',
      'separate-frontend-backend',
      'mobile-with-backend',
      'backend-only',
    ],
    impliedRuntime: 'ruby',
    impliedLanguage: 'ruby',
    logoKey: 'rails',
    aliases: ['ror', 'ruby on rails'],
    details: {
      whyItFits:
        'Productive full-stack or API-mode framework with Active Record and integrated conventions.',
      advantages: [
        'Fast domain prototyping',
        'Mature database migrations and testing',
        'Hotwire or API-only modes',
      ],
      considerations: ['Requires Ruby runtime and Bundler toolchain'],
      relevantTo: ['Full-stack MVPs', 'API backends'],
    },
  }),
  tech({
    id: 'django',
    name: 'Django',
    categoryId: 'framework',
    supportedCategoryIds: ['backend-framework'],
    shortDescription: 'Batteries-included Python web & API framework',
    ecosystem: 'python',
    responsibilities: ['full-stack', 'api', 'routing', 'ssr'],
    platforms: ['web', 'backend', 'mobile'],
    architectureModes: [
      'full-stack-framework',
      'separate-frontend-backend',
      'mobile-with-backend',
      'backend-only',
    ],
    impliedRuntime: 'python',
    impliedLanguage: 'python',
    logoKey: 'django',
    darkLogoKey: 'django',
    aliases: ['drf', 'django rest framework'],
    details: {
      whyItFits:
        'Comprehensive Python framework including ORM, admin panel, auth, and REST API support.',
      advantages: [
        'Integrated ORM & migrations',
        'Built-in auth and security defaults',
        'Strong Python data ecosystem',
      ],
      considerations: ['Heavier structure than micro-frameworks for very small APIs'],
      relevantTo: ['Python web apps', 'Data-heavy backends', 'Admin workflows'],
    },
  }),

  // ── 6.4 Backend Frameworks ─────────────────────────────────────────────
  tech({
    id: 'express',
    name: 'Express',
    categoryId: 'backend-framework',
    shortDescription: 'Minimalist Node.js HTTP API framework',
    ecosystem: 'javascript',
    responsibilities: ['api', 'routing'],
    platforms: ALL_PLATFORMS,
    architectureModes: ALL_API_MODES,
    impliedRuntime: 'nodejs',
    logoKey: 'express',
    darkLogoKey: 'express',
    aliases: ['expressjs'],
  }),
  tech({
    id: 'nestjs',
    name: 'NestJS',
    categoryId: 'backend-framework',
    shortDescription: 'Structured TypeScript backend framework',
    ecosystem: 'typescript',
    responsibilities: ['api', 'routing'],
    platforms: ALL_PLATFORMS,
    architectureModes: ALL_API_MODES,
    impliedRuntime: 'nodejs',
    logoKey: 'nestjs',
    aliases: ['nest'],
  }),
  tech({
    id: 'fastify',
    name: 'Fastify',
    categoryId: 'backend-framework',
    shortDescription: 'Schema-validated high-throughput Node.js framework',
    ecosystem: 'typescript',
    responsibilities: ['api', 'routing'],
    platforms: ALL_PLATFORMS,
    architectureModes: ALL_API_MODES,
    impliedRuntime: 'nodejs',
    logoKey: 'fastify',
    darkLogoKey: 'fastify',
    aliases: [],
  }),
  tech({
    id: 'hono',
    name: 'Hono',
    categoryId: 'backend-framework',
    shortDescription: 'Ultrafast Web-standard API framework (edge & Node)',
    ecosystem: 'typescript',
    responsibilities: ['api', 'routing'],
    platforms: ALL_PLATFORMS,
    architectureModes: ALL_API_MODES,
    logoKey: 'hono',
    aliases: [],
  }),
  tech({
    id: 'elysia',
    name: 'Elysia',
    categoryId: 'backend-framework',
    shortDescription: 'Ergonomic end-to-end typed Bun API framework',
    ecosystem: 'typescript',
    responsibilities: ['api', 'routing'],
    platforms: ALL_PLATFORMS,
    architectureModes: ALL_API_MODES,
    impliedRuntime: 'bun',
    logoKey: 'elysia',
    aliases: ['elysiajs'],
  }),
  tech({
    id: 'fastapi',
    name: 'FastAPI',
    categoryId: 'backend-framework',
    shortDescription: 'Async Python API framework with OpenAPI',
    ecosystem: 'python',
    responsibilities: ['api', 'routing'],
    platforms: ALL_PLATFORMS,
    architectureModes: ALL_API_MODES,
    impliedRuntime: 'python',
    impliedLanguage: 'python',
    logoKey: 'fastapi',
    aliases: ['fast api'],
  }),
  tech({
    id: 'flask',
    name: 'Flask',
    categoryId: 'backend-framework',
    shortDescription: 'Lightweight Python WSGI web & API framework',
    ecosystem: 'python',
    responsibilities: ['api', 'routing'],
    platforms: ALL_PLATFORMS,
    architectureModes: ALL_API_MODES,
    impliedRuntime: 'python',
    impliedLanguage: 'python',
    logoKey: 'flask',
    darkLogoKey: 'flask',
    aliases: [],
  }),
  tech({
    id: 'symfony',
    name: 'Symfony',
    categoryId: 'backend-framework',
    shortDescription: 'Modular enterprise PHP framework',
    ecosystem: 'php',
    responsibilities: ['api', 'routing'],
    platforms: ALL_PLATFORMS,
    architectureModes: ALL_API_MODES,
    impliedRuntime: 'php',
    impliedLanguage: 'php',
    logoKey: 'symfony',
    darkLogoKey: 'symfony',
    aliases: [],
  }),
  tech({
    id: 'spring-boot',
    name: 'Spring Boot',
    categoryId: 'backend-framework',
    shortDescription: 'Production-grade Java/JVM backend framework',
    ecosystem: 'java',
    responsibilities: ['api', 'routing'],
    platforms: ALL_PLATFORMS,
    architectureModes: ALL_API_MODES,
    impliedRuntime: 'jvm',
    impliedLanguage: 'java',
    logoKey: 'spring',
    aliases: ['spring', 'springboot'],
  }),
  tech({
    id: 'ktor',
    name: 'Ktor',
    categoryId: 'backend-framework',
    shortDescription: 'Asynchronous Kotlin server & API framework',
    ecosystem: 'kotlin',
    responsibilities: ['api', 'routing'],
    platforms: ALL_PLATFORMS,
    architectureModes: ALL_API_MODES,
    impliedRuntime: 'jvm',
    impliedLanguage: 'kotlin',
    logoKey: 'ktor',
    aliases: [],
  }),
  tech({
    id: 'aspnet-core',
    name: 'ASP.NET Core',
    categoryId: 'backend-framework',
    shortDescription: 'Cross-platform .NET web API framework',
    ecosystem: 'dotnet',
    responsibilities: ['api', 'routing'],
    platforms: ALL_PLATFORMS,
    architectureModes: ALL_API_MODES,
    impliedRuntime: 'dotnet',
    impliedLanguage: 'csharp',
    logoKey: 'dotnetcore',
    aliases: ['asp.net', 'dotnet', '.net core'],
  }),
  tech({
    id: 'gin',
    name: 'Gin',
    categoryId: 'backend-framework',
    shortDescription: 'Fast minimalist Go HTTP web framework',
    ecosystem: 'go',
    responsibilities: ['api', 'routing'],
    platforms: ALL_PLATFORMS,
    architectureModes: ALL_API_MODES,
    impliedRuntime: 'go',
    impliedLanguage: 'go',
    logoKey: 'gin',
    aliases: ['go gin'],
  }),
  tech({
    id: 'fiber',
    name: 'Fiber',
    categoryId: 'backend-framework',
    shortDescription: 'Express-inspired high-speed Go web framework',
    ecosystem: 'go',
    responsibilities: ['api', 'routing'],
    platforms: ALL_PLATFORMS,
    architectureModes: ALL_API_MODES,
    impliedRuntime: 'go',
    impliedLanguage: 'go',
    logoKey: 'fiber',
    darkLogoKey: 'fiber',
    aliases: ['gofiber', 'go fiber'],
  }),
  tech({
    id: 'axum',
    name: 'Axum',
    categoryId: 'backend-framework',
    shortDescription: 'Ergonomic async Rust web framework on Tokio',
    ecosystem: 'rust',
    responsibilities: ['api', 'routing'],
    platforms: ALL_PLATFORMS,
    architectureModes: ALL_API_MODES,
    impliedRuntime: 'rust',
    impliedLanguage: 'rust',
    logoKey: 'axum',
    darkLogoKey: 'axum',
    aliases: [],
  }),
  tech({
    id: 'actix-web',
    name: 'Actix Web',
    categoryId: 'backend-framework',
    shortDescription: 'High-performance actor-based Rust API framework',
    ecosystem: 'rust',
    responsibilities: ['api', 'routing'],
    platforms: ALL_PLATFORMS,
    architectureModes: ALL_API_MODES,
    impliedRuntime: 'rust',
    impliedLanguage: 'rust',
    logoKey: 'actix',
    darkLogoKey: 'actix',
    aliases: ['actix'],
  }),

  // ── 6.5 Primary Databases & Auxiliary Cache Store ──────────────────────
  tech({
    id: 'postgresql',
    name: 'PostgreSQL',
    categoryId: 'database',
    shortDescription: 'Primary relational database',
    ecosystem: 'database',
    responsibilities: ['primary-database'],
    databaseKind: 'relational',
    platforms: ALL_PLATFORMS,
    logoKey: 'postgresql',
    aliases: ['postgres', 'pg'],
    details: {
      whyItFits: 'Supports structured records, relational queries, JSONB, and ACID transactions.',
      advantages: [
        'Relational data modeling',
        'Transaction reliability',
        'Rich extension ecosystem (pgvector, PostGIS)',
      ],
      considerations: ['Requires database administration or a managed service'],
      relevantTo: ['Financial records', 'Multi-user web apps', 'Reporting'],
    },
  }),
  tech({
    id: 'mysql',
    name: 'MySQL',
    categoryId: 'database',
    shortDescription: 'Primary relational database',
    ecosystem: 'database',
    responsibilities: ['primary-database'],
    databaseKind: 'relational',
    platforms: ALL_PLATFORMS,
    logoKey: 'mysql',
    aliases: [],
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
  }),
  tech({
    id: 'mariadb',
    name: 'MariaDB',
    categoryId: 'database',
    shortDescription: 'Open-source MySQL-compatible relational database',
    ecosystem: 'database',
    responsibilities: ['primary-database'],
    databaseKind: 'relational',
    platforms: ALL_PLATFORMS,
    logoKey: 'mariadb',
    darkLogoKey: 'mariadb',
    aliases: [],
  }),
  tech({
    id: 'sqlite',
    name: 'SQLite',
    categoryId: 'database',
    supportedCategoryIds: ['local-storage'],
    shortDescription: 'Embedded relational database',
    ecosystem: 'database',
    responsibilities: ['primary-database'],
    databaseKind: 'relational',
    platforms: ALL_PLATFORMS,
    logoKey: 'sqlite',
    aliases: ['libsql', 'turso', 'sqlite-local'],
    details: {
      whyItFits:
        'Zero-config embedded SQL database ideal for local files, mobile offline stores, or simpler apps.',
      advantages: [
        'Single-file storage',
        'Single-writer ACID reliability',
        'Minimal operational setup',
      ],
      considerations: ['Concurrent write limits under heavy multi-user server traffic'],
      relevantTo: ['Local storage', 'Offline cache', 'Simpler apps'],
    },
  }),
  tech({
    id: 'mongodb',
    name: 'MongoDB',
    categoryId: 'database',
    shortDescription: 'Primary document database',
    ecosystem: 'database',
    responsibilities: ['primary-database'],
    databaseKind: 'document',
    platforms: ALL_PLATFORMS,
    logoKey: 'mongodb',
    aliases: ['mongo', 'nosql'],
    details: {
      whyItFits: 'Flexible JSON-like documents when schemas evolve rapidly.',
      advantages: ['Schema flexibility', 'Nested document storage', 'Horizontal scaling options'],
      considerations: ['Cross-collection relational joins require careful modeling'],
      relevantTo: ['Document catalogs', 'Semi-structured records'],
    },
  }),
  tech({
    id: 'sqlserver',
    name: 'Microsoft SQL Server',
    categoryId: 'database',
    shortDescription: 'Enterprise relational database',
    ecosystem: 'database',
    responsibilities: ['primary-database'],
    databaseKind: 'relational',
    platforms: ALL_PLATFORMS,
    logoKey: 'sqlserver',
    aliases: ['mssql', 'sql server'],
  }),
  tech({
    id: 'redis',
    name: 'Redis',
    categoryId: 'cache',
    shortDescription: 'In-memory cache, session, and queue store',
    ecosystem: 'database',
    responsibilities: ['cache', 'queue'],
    databaseKind: 'key-value',
    platforms: ALL_PLATFORMS,
    logoKey: 'redis',
    aliases: ['valkey'],
    details: {
      whyItFits:
        'Auxiliary high-speed store for caching, rate limiting, pub/sub, and job queues alongside a primary DB.',
      advantages: ['Sub-millisecond reads', 'TTL expiration & pub/sub', 'Mature queue backing'],
      considerations: [
        'Not recommended as the sole primary database for complex relational records',
      ],
      relevantTo: ['Caching', 'Sessions', 'Rate limiting', 'Job queues'],
    },
  }),

  // ── 6.6 Runtimes & Languages ───────────────────────────────────────────
  tech({
    id: 'nodejs',
    name: 'Node.js',
    categoryId: 'backend-runtime',
    shortDescription: 'JavaScript server runtime',
    ecosystem: 'runtime',
    responsibilities: ['runtime'],
    platforms: ALL_PLATFORMS,
    logoKey: 'nodejs',
    aliases: ['node'],
  }),
  tech({
    id: 'bun',
    name: 'Bun',
    categoryId: 'backend-runtime',
    supportedCategoryIds: ['package-manager'],
    shortDescription: 'Fast JS/TS runtime, bundler, and package manager',
    ecosystem: 'runtime',
    responsibilities: ['runtime', 'package-manager'],
    platforms: ALL_PLATFORMS,
    compatibleEcosystems: JS_TS_ECOSYSTEMS,
    logoKey: 'bun',
    aliases: ['bunjs'],
  }),
  tech({
    id: 'deno',
    name: 'Deno',
    categoryId: 'backend-runtime',
    shortDescription: 'Secure Web-standard JS/TS runtime',
    ecosystem: 'runtime',
    responsibilities: ['runtime'],
    platforms: ALL_PLATFORMS,
    logoKey: 'deno',
    darkLogoKey: 'deno',
    aliases: [],
  }),
  tech({
    id: 'python',
    name: 'Python',
    categoryId: 'programming-language',
    supportedCategoryIds: ['backend-runtime'],
    shortDescription: 'General-purpose language & runtime',
    ecosystem: 'python',
    responsibilities: ['language', 'runtime'],
    platforms: ALL_PLATFORMS,
    logoKey: 'python',
    aliases: ['py', 'python 3'],
  }),
  tech({
    id: 'php',
    name: 'PHP',
    categoryId: 'programming-language',
    supportedCategoryIds: ['backend-runtime'],
    shortDescription: 'Server-side web language & runtime',
    ecosystem: 'php',
    responsibilities: ['language', 'runtime'],
    platforms: ALL_PLATFORMS,
    logoKey: 'php',
    aliases: ['php 8'],
  }),
  tech({
    id: 'jvm',
    name: 'JVM (Java)',
    categoryId: 'backend-runtime',
    shortDescription: 'Java Virtual Machine runtime for Java & Kotlin',
    ecosystem: 'java',
    responsibilities: ['runtime'],
    platforms: ALL_PLATFORMS,
    logoKey: 'java',
    aliases: ['java', 'jdk', 'jvm'],
  }),
  tech({
    id: 'dotnet',
    name: '.NET',
    categoryId: 'backend-runtime',
    shortDescription: 'Cross-platform .NET runtime & toolchain',
    ecosystem: 'dotnet',
    responsibilities: ['runtime'],
    platforms: ALL_PLATFORMS,
    logoKey: 'dotnetcore',
    aliases: ['clr', 'csharp', 'c#'],
  }),
  tech({
    id: 'go',
    name: 'Go',
    categoryId: 'programming-language',
    supportedCategoryIds: ['backend-runtime'],
    shortDescription: 'Compiled concurrent language & toolchain',
    ecosystem: 'go',
    responsibilities: ['language', 'runtime'],
    platforms: ALL_PLATFORMS,
    logoKey: 'go',
    aliases: ['golang'],
  }),
  tech({
    id: 'rust',
    name: 'Rust',
    categoryId: 'programming-language',
    supportedCategoryIds: ['backend-runtime'],
    shortDescription: 'Memory-safe systems language & toolchain',
    ecosystem: 'rust',
    responsibilities: ['language', 'runtime'],
    platforms: ALL_PLATFORMS,
    logoKey: 'rust',
    darkLogoKey: 'rust',
    aliases: [],
  }),
  tech({
    id: 'ruby',
    name: 'Ruby',
    categoryId: 'programming-language',
    supportedCategoryIds: ['backend-runtime'],
    shortDescription: 'Dynamic expressive language & runtime',
    ecosystem: 'ruby',
    responsibilities: ['language', 'runtime'],
    platforms: ALL_PLATFORMS,
    logoKey: 'ruby',
    aliases: ['rb'],
  }),
  tech({
    id: 'dart',
    name: 'Dart',
    categoryId: 'programming-language',
    shortDescription: 'Client-optimized language for Flutter',
    ecosystem: 'flutter',
    responsibilities: ['language'],
    platforms: ['mobile'],
    logoKey: 'dart',
    aliases: [],
  }),
  tech({
    id: 'typescript',
    name: 'TypeScript',
    categoryId: 'programming-language',
    shortDescription: 'Typed superset of JavaScript',
    ecosystem: 'typescript',
    responsibilities: ['language'],
    platforms: ALL_PLATFORMS,
    logoKey: 'typescript',
    aliases: ['ts'],
  }),
  tech({
    id: 'swift',
    name: 'Swift',
    categoryId: 'programming-language',
    shortDescription: 'Native language for Apple platforms',
    ecosystem: 'swift',
    responsibilities: ['language'],
    platforms: ['mobile'],
    logoKey: 'swift',
    aliases: [],
  }),
  tech({
    id: 'kotlin',
    name: 'Kotlin',
    categoryId: 'programming-language',
    shortDescription: 'Modern language for Android & JVM services',
    ecosystem: 'kotlin',
    responsibilities: ['language'],
    platforms: ALL_PLATFORMS,
    logoKey: 'kotlin',
    aliases: [],
  }),

  // ── 6.7 ORM & Database Access ──────────────────────────────────────────
  tech({
    id: 'drizzle',
    name: 'Drizzle',
    categoryId: 'orm',
    shortDescription: 'TypeScript SQL ORM',
    ecosystem: 'orm',
    responsibilities: ['orm'],
    compatibleEcosystems: JS_TS_ECOSYSTEMS,
    compatibleDatabases: ['relational'],
    logoKey: 'drizzle',
    darkLogoKey: 'drizzle',
    aliases: ['drizzle orm'],
    details: {
      whyItFits: 'Type-safe SQL queries and straightforward schema migrations close to SQL.',
      advantages: ['TypeScript schema inference', 'Lightweight SQL builder', 'Zero binary runtime'],
      considerations: ['Works with SQL databases (PostgreSQL, MySQL, MariaDB, SQLite)'],
      relevantTo: ['SQL queries', 'Schema migrations', 'Type safety'],
    },
  }),
  tech({
    id: 'prisma',
    name: 'Prisma',
    categoryId: 'orm',
    shortDescription: 'Schema-driven TypeScript ORM',
    ecosystem: 'orm',
    responsibilities: ['orm'],
    compatibleEcosystems: JS_TS_ECOSYSTEMS,
    compatibleDatabases: ['relational', 'document'],
    logoKey: 'prisma',
    darkLogoKey: 'prisma',
    aliases: ['prisma orm'],
    details: {
      whyItFits: 'Declarative schema file with generated typed client and migration workflow.',
      advantages: [
        'Readable schema DSL',
        'Integrated migrations',
        'Supports SQL databases and MongoDB',
      ],
      considerations: ['Schema generation step required after model updates'],
      relevantTo: ['Data modeling', 'TypeScript ORM'],
    },
  }),
  tech({
    id: 'typeorm',
    name: 'TypeORM',
    categoryId: 'orm',
    shortDescription: 'Decorator-based TypeScript ORM',
    ecosystem: 'orm',
    responsibilities: ['orm'],
    compatibleEcosystems: JS_TS_ECOSYSTEMS,
    compatibleDatabases: ['relational', 'document'],
    logoKey: 'typeorm',
    aliases: [],
  }),
  tech({
    id: 'sequelize',
    name: 'Sequelize',
    categoryId: 'orm',
    shortDescription: 'Promise-based Node.js SQL ORM',
    ecosystem: 'orm',
    responsibilities: ['orm'],
    compatibleEcosystems: JS_TS_ECOSYSTEMS,
    compatibleDatabases: ['relational'],
    logoKey: 'sequelize',
    aliases: [],
  }),
  tech({
    id: 'sqlalchemy',
    name: 'SQLAlchemy',
    categoryId: 'orm',
    shortDescription: 'Python SQL toolkit and ORM',
    ecosystem: 'python',
    responsibilities: ['orm'],
    compatibleEcosystems: ['python'],
    requiresEcosystems: ['python'],
    compatibleDatabases: ['relational'],
    logoKey: 'sqlalchemy',
    aliases: ['sql alchemy'],
  }),
  tech({
    id: 'django-orm',
    name: 'Django ORM',
    categoryId: 'orm',
    shortDescription: 'Built-in active-record ORM for Django',
    ecosystem: 'python',
    responsibilities: ['orm'],
    compatibleEcosystems: ['python'],
    requiresFrameworkIds: ['django'],
    compatibleDatabases: ['relational'],
    logoKey: 'django',
    darkLogoKey: 'django',
    aliases: [],
  }),
  tech({
    id: 'eloquent',
    name: 'Eloquent',
    categoryId: 'orm',
    shortDescription: 'Active-record ORM built into Laravel',
    ecosystem: 'php',
    responsibilities: ['orm'],
    compatibleEcosystems: ['php'],
    requiresEcosystems: ['php'],
    compatibleDatabases: ['relational'],
    logoKey: 'laravel',
    aliases: ['eloquent orm'],
  }),
  tech({
    id: 'hibernate',
    name: 'Hibernate',
    categoryId: 'orm',
    shortDescription: 'JPA-compliant ORM for Java & Kotlin',
    ecosystem: 'java',
    responsibilities: ['orm'],
    compatibleEcosystems: ['java', 'kotlin'],
    requiresEcosystems: ['java', 'kotlin'],
    compatibleDatabases: ['relational'],
    logoKey: 'hibernate',
    aliases: ['jpa'],
  }),
  tech({
    id: 'ef-core',
    name: 'Entity Framework Core',
    categoryId: 'orm',
    shortDescription: 'Official .NET object-relational mapper',
    ecosystem: 'dotnet',
    responsibilities: ['orm'],
    compatibleEcosystems: ['dotnet'],
    requiresEcosystems: ['dotnet'],
    compatibleDatabases: ['relational'],
    logoKey: 'dotnetcore',
    aliases: ['ef core', 'entity framework'],
  }),
  tech({
    id: 'gorm',
    name: 'GORM',
    categoryId: 'orm',
    shortDescription: 'Developer-friendly ORM library for Go',
    ecosystem: 'go',
    responsibilities: ['orm'],
    compatibleEcosystems: ['go'],
    requiresEcosystems: ['go'],
    compatibleDatabases: ['relational'],
    logoKey: 'go',
    aliases: [],
  }),
  tech({
    id: 'diesel',
    name: 'Diesel',
    categoryId: 'orm',
    shortDescription: 'Safe, extensible ORM & query builder for Rust',
    ecosystem: 'rust',
    responsibilities: ['orm'],
    compatibleEcosystems: ['rust'],
    requiresEcosystems: ['rust'],
    compatibleDatabases: ['relational'],
    logoKey: 'rust',
    darkLogoKey: 'rust',
    aliases: [],
  }),

  // ── 6.8 Styling (Web + Mobile) ─────────────────────────────────────────
  tech({
    id: 'tailwindcss',
    name: 'Tailwind CSS',
    categoryId: 'styling',
    shortDescription: 'Utility-first CSS framework',
    ecosystem: 'styling',
    responsibilities: ['styling'],
    platforms: ['web'],
    logoKey: 'tailwindcss',
    aliases: ['tailwind'],
  }),
  tech({
    id: 'native-css',
    name: 'Native CSS',
    categoryId: 'styling',
    shortDescription: 'Standard CSS with custom properties and grid',
    ecosystem: 'styling',
    responsibilities: ['styling'],
    platforms: ['web'],
    logoKey: 'css3',
    aliases: ['css', 'vanilla css'],
  }),
  tech({
    id: 'css-modules',
    name: 'CSS Modules',
    categoryId: 'styling',
    shortDescription: 'Locally scoped modular CSS files',
    ecosystem: 'styling',
    responsibilities: ['styling'],
    platforms: ['web'],
    logoKey: 'css3',
    aliases: [],
  }),
  tech({
    id: 'sass',
    name: 'Sass',
    categoryId: 'styling',
    shortDescription: 'CSS preprocessor with variables and mixins',
    ecosystem: 'styling',
    responsibilities: ['styling'],
    platforms: ['web'],
    logoKey: 'sass',
    aliases: ['scss'],
  }),
  tech({
    id: 'bootstrap',
    name: 'Bootstrap',
    categoryId: 'styling',
    shortDescription: 'Classic responsive CSS grid & component styles',
    ecosystem: 'styling',
    responsibilities: ['styling'],
    platforms: ['web'],
    logoKey: 'bootstrap',
    aliases: [],
  }),
  tech({
    id: 'unocss',
    name: 'UnoCSS',
    categoryId: 'styling',
    shortDescription: 'Instant on-demand atomic CSS engine',
    ecosystem: 'styling',
    responsibilities: ['styling'],
    platforms: ['web'],
    logoKey: 'unocss',
    darkLogoKey: 'unocss',
    aliases: [],
  }),
  tech({
    id: 'styled-components',
    name: 'Styled Components',
    categoryId: 'styling',
    shortDescription: 'CSS-in-JS styling for React',
    ecosystem: 'react',
    responsibilities: ['styling'],
    platforms: ['web'],
    requiresEcosystems: ['react'],
    logoKey: 'styledcomponents',
    aliases: [],
  }),
  tech({
    id: 'nativewind',
    name: 'NativeWind',
    categoryId: 'styling',
    shortDescription: 'Tailwind CSS utilities for React Native & Expo',
    ecosystem: 'react',
    responsibilities: ['styling'],
    platforms: ['mobile'],
    requiresEcosystems: ['react'],
    aliases: [],
  }),
  tech({
    id: 'stylesheet-rn',
    name: 'React Native StyleSheet',
    categoryId: 'styling',
    shortDescription: 'Built-in typed mobile styling API',
    ecosystem: 'react',
    responsibilities: ['styling'],
    platforms: ['mobile'],
    requiresEcosystems: ['react'],
    aliases: ['rn stylesheet'],
  }),
  tech({
    id: 'flutter-material',
    name: 'Material 3 (Flutter Theme)',
    categoryId: 'styling',
    shortDescription: 'Built-in Material Design 3 theming for Flutter',
    ecosystem: 'flutter',
    responsibilities: ['styling'],
    platforms: ['mobile'],
    requiresEcosystems: ['flutter'],
    logoKey: 'flutter',
    aliases: ['material 3', 'flutter theme', 'material design'],
  }),
  tech({
    id: 'flutter-cupertino',
    name: 'Cupertino Widgets',
    categoryId: 'styling',
    shortDescription: 'Built-in iOS-style adaptive widgets for Flutter',
    ecosystem: 'flutter',
    responsibilities: ['styling'],
    platforms: ['mobile'],
    requiresEcosystems: ['flutter'],
    logoKey: 'flutter',
    aliases: ['cupertino'],
  }),
  tech({
    id: 'swiftui-native',
    name: 'SwiftUI Native Modifiers',
    categoryId: 'styling',
    shortDescription: 'Built-in Apple HIG styling and semantic colors',
    ecosystem: 'swift',
    responsibilities: ['styling'],
    platforms: ['mobile'],
    requiresEcosystems: ['swift'],
    logoKey: 'swift',
    aliases: ['apple hig', 'swiftui styling'],
  }),
  tech({
    id: 'material3-compose',
    name: 'Material 3 (Compose)',
    categoryId: 'styling',
    shortDescription: 'Built-in Material Design 3 theming for Jetpack Compose',
    ecosystem: 'kotlin',
    responsibilities: ['styling'],
    platforms: ['mobile'],
    requiresEcosystems: ['kotlin'],
    logoKey: 'kotlin',
    aliases: ['compose material 3', 'android styling'],
  }),

  // ── 6.9 UI Component Libraries (ecosystem-aware) ───────────────────────
  tech({
    id: 'shadcn-ui',
    name: 'shadcn/ui',
    categoryId: 'ui-library',
    shortDescription: 'Copy-paste accessible React components (Radix + Tailwind)',
    ecosystem: 'react',
    responsibilities: ['ui-library'],
    platforms: ['web'],
    requiresEcosystems: ['react'],
    logoKey: 'shadcnui',
    darkLogoKey: 'shadcnui',
    aliases: ['shadcn'],
  }),
  tech({
    id: 'radix-ui',
    name: 'Radix UI',
    categoryId: 'ui-library',
    shortDescription: 'Unstyled accessible React UI primitives',
    ecosystem: 'react',
    responsibilities: ['ui-primitives'],
    platforms: ['web'],
    requiresEcosystems: ['react'],
    logoKey: 'radixui',
    darkLogoKey: 'radixui',
    aliases: ['radix'],
  }),
  tech({
    id: 'mui',
    name: 'Material UI',
    categoryId: 'ui-library',
    shortDescription: 'Material Design component suite for React',
    ecosystem: 'react',
    responsibilities: ['ui-library'],
    platforms: ['web'],
    requiresEcosystems: ['react'],
    logoKey: 'mui',
    aliases: ['material-ui', 'material ui'],
  }),
  tech({
    id: 'chakra-ui',
    name: 'Chakra UI',
    categoryId: 'ui-library',
    shortDescription: 'Composable accessible React component library',
    ecosystem: 'react',
    responsibilities: ['ui-library'],
    platforms: ['web'],
    requiresEcosystems: ['react'],
    logoKey: 'chakraui',
    aliases: ['chakra'],
  }),
  tech({
    id: 'ant-design',
    name: 'Ant Design',
    categoryId: 'ui-library',
    shortDescription: 'Enterprise UI design system for React',
    ecosystem: 'react',
    responsibilities: ['ui-library'],
    platforms: ['web'],
    requiresEcosystems: ['react'],
    logoKey: 'antdesign',
    aliases: ['antd'],
  }),
  tech({
    id: 'mantine',
    name: 'Mantine',
    categoryId: 'ui-library',
    shortDescription: 'Full-featured React components and hooks library',
    ecosystem: 'react',
    responsibilities: ['ui-library'],
    platforms: ['web'],
    requiresEcosystems: ['react'],
    logoKey: 'mantine',
    aliases: [],
  }),
  tech({
    id: 'vuetify',
    name: 'Vuetify',
    categoryId: 'ui-library',
    shortDescription: 'Material Design component framework for Vue',
    ecosystem: 'vue',
    responsibilities: ['ui-library'],
    platforms: ['web'],
    requiresEcosystems: ['vue'],
    logoKey: 'vuetify',
    aliases: [],
  }),
  tech({
    id: 'primevue',
    name: 'PrimeVue',
    categoryId: 'ui-library',
    shortDescription: 'Rich accessible UI component suite for Vue',
    ecosystem: 'vue',
    responsibilities: ['ui-library'],
    platforms: ['web'],
    requiresEcosystems: ['vue'],
    logoKey: 'primevue',
    aliases: [],
  }),
  tech({
    id: 'shadcn-svelte',
    name: 'shadcn-svelte',
    categoryId: 'ui-library',
    shortDescription: 'Accessible copy-paste UI components for Svelte',
    ecosystem: 'svelte',
    responsibilities: ['ui-library'],
    platforms: ['web'],
    requiresEcosystems: ['svelte'],
    aliases: [],
  }),
  tech({
    id: 'skeleton-ui',
    name: 'Skeleton UI',
    categoryId: 'ui-library',
    shortDescription: 'Adaptive UI toolkit for Svelte & Tailwind CSS',
    ecosystem: 'svelte',
    responsibilities: ['ui-library'],
    platforms: ['web'],
    requiresEcosystems: ['svelte'],
    aliases: ['skeleton'],
  }),
  tech({
    id: 'daisyui',
    name: 'daisyUI',
    categoryId: 'ui-library',
    shortDescription: 'Framework-agnostic Tailwind CSS component classes',
    ecosystem: 'styling',
    responsibilities: ['ui-library'],
    platforms: ['web'],
    logoKey: 'daisyui',
    aliases: [],
  }),
  tech({
    id: 'react-native-paper',
    name: 'React Native Paper',
    categoryId: 'ui-library',
    shortDescription: 'Material Design components for React Native & Expo',
    ecosystem: 'react',
    responsibilities: ['ui-library'],
    platforms: ['mobile'],
    requiresEcosystems: ['react'],
    logoKey: 'rnpaper',
    aliases: ['rn paper'],
  }),
  tech({
    id: 'tamagui',
    name: 'Tamagui',
    categoryId: 'ui-library',
    shortDescription: 'Universal styled UI kit for React Native & web',
    ecosystem: 'react',
    responsibilities: ['ui-library'],
    platforms: ['mobile', 'web'],
    requiresEcosystems: ['react'],
    logoKey: 'tamagui',
    darkLogoKey: 'tamagui',
    aliases: [],
  }),
  tech({
    id: 'gluestack-ui',
    name: 'gluestack-ui',
    categoryId: 'ui-library',
    shortDescription: 'Accessible universal components for React Native & Expo',
    ecosystem: 'react',
    responsibilities: ['ui-library'],
    platforms: ['mobile', 'web'],
    requiresEcosystems: ['react'],
    logoKey: 'gluestack',
    darkLogoKey: 'gluestack',
    aliases: ['gluestack'],
  }),

  // ── 6.10 Deployment & Infrastructure ───────────────────────────────────
  tech({
    id: 'vercel',
    name: 'Vercel',
    categoryId: 'deployment',
    shortDescription: 'Managed frontend & serverless hosting platform',
    ecosystem: 'deployment',
    responsibilities: ['hosting', 'deployment-target'],
    deploymentKind: 'hosting',
    platforms: ALL_PLATFORMS,
    logoKey: 'vercel',
    darkLogoKey: 'vercel',
    aliases: [],
  }),
  tech({
    id: 'netlify',
    name: 'Netlify',
    categoryId: 'deployment',
    shortDescription: 'Managed web hosting, edge functions & forms',
    ecosystem: 'deployment',
    responsibilities: ['hosting', 'deployment-target'],
    deploymentKind: 'hosting',
    platforms: ALL_PLATFORMS,
    logoKey: 'netlify',
    aliases: [],
  }),
  tech({
    id: 'cloudflare',
    name: 'Cloudflare',
    categoryId: 'deployment',
    shortDescription: 'Edge hosting (Workers, Pages, R2 & D1)',
    ecosystem: 'deployment',
    responsibilities: ['hosting', 'deployment-target'],
    deploymentKind: 'hosting',
    platforms: ALL_PLATFORMS,
    logoKey: 'cloudflare',
    aliases: ['cloudflare workers', 'cloudflare pages'],
  }),
  tech({
    id: 'railway',
    name: 'Railway',
    categoryId: 'deployment',
    shortDescription: 'Managed PaaS for backends, workers & databases',
    ecosystem: 'deployment',
    responsibilities: ['hosting', 'deployment-target'],
    deploymentKind: 'hosting',
    platforms: ALL_PLATFORMS,
    logoKey: 'railway',
    darkLogoKey: 'railway',
    aliases: [],
  }),
  tech({
    id: 'render',
    name: 'Render',
    categoryId: 'deployment',
    shortDescription: 'Managed cloud hosting for web services & Postgres',
    ecosystem: 'deployment',
    responsibilities: ['hosting', 'deployment-target'],
    deploymentKind: 'hosting',
    platforms: ALL_PLATFORMS,
    logoKey: 'render',
    darkLogoKey: 'render',
    aliases: [],
  }),
  tech({
    id: 'fly-io',
    name: 'Fly.io',
    categoryId: 'deployment',
    shortDescription: 'Global edge VM & container hosting platform',
    ecosystem: 'deployment',
    responsibilities: ['hosting', 'deployment-target'],
    deploymentKind: 'hosting',
    platforms: ALL_PLATFORMS,
    logoKey: 'flydotio',
    darkLogoKey: 'flydotio',
    aliases: ['fly'],
  }),
  tech({
    id: 'google-cloud',
    name: 'Google Cloud',
    categoryId: 'deployment',
    shortDescription: 'Cloud platform (Cloud Run, GKE, Cloud SQL)',
    ecosystem: 'deployment',
    responsibilities: ['hosting', 'deployment-target'],
    deploymentKind: 'hosting',
    platforms: ALL_PLATFORMS,
    logoKey: 'googlecloud',
    aliases: ['gcp', 'cloud run'],
  }),
  tech({
    id: 'aws',
    name: 'AWS',
    categoryId: 'deployment',
    shortDescription: 'Amazon Web Services (ECS, Lambda, RDS, S3)',
    ecosystem: 'deployment',
    responsibilities: ['hosting', 'deployment-target'],
    deploymentKind: 'hosting',
    platforms: ALL_PLATFORMS,
    logoKey: 'aws',
    darkLogoKey: 'aws',
    aliases: ['amazon web services'],
  }),
  tech({
    id: 'azure',
    name: 'Microsoft Azure',
    categoryId: 'deployment',
    shortDescription: 'Cloud platform (App Service, AKS, Azure SQL)',
    ecosystem: 'deployment',
    responsibilities: ['hosting', 'deployment-target'],
    deploymentKind: 'hosting',
    platforms: ALL_PLATFORMS,
    logoKey: 'azure',
    aliases: [],
  }),
  tech({
    id: 'vps-self-hosted',
    name: 'VPS / Self-hosted',
    categoryId: 'deployment',
    shortDescription: 'Self-managed Linux server with reverse proxy',
    ecosystem: 'deployment',
    responsibilities: ['self-hosted', 'deployment-target'],
    deploymentKind: 'self-hosted',
    platforms: ALL_PLATFORMS,
    aliases: ['vps', 'self hosted', 'linux server', 'bare metal'],
  }),
  tech({
    id: 'docker',
    name: 'Docker',
    categoryId: 'deployment',
    shortDescription: 'Container packaging tool (pairs with a hosting target)',
    ecosystem: 'deployment',
    responsibilities: ['containerization'],
    deploymentKind: 'containerization',
    platforms: ALL_PLATFORMS,
    logoKey: 'docker',
    aliases: ['containers', 'dockerfile'],
  }),
  tech({
    id: 'kubernetes',
    name: 'Kubernetes',
    categoryId: 'deployment',
    shortDescription: 'Container orchestration for large-scale workloads',
    ecosystem: 'deployment',
    responsibilities: ['orchestration'],
    deploymentKind: 'orchestration',
    platforms: ALL_PLATFORMS,
    logoKey: 'kubernetes',
    aliases: ['k8s'],
  }),

  // ── 7. Backend-as-a-Service (First-Class Capability) ───────────────────
  tech({
    id: 'supabase',
    name: 'Supabase',
    categoryId: 'backend-service',
    shortDescription: 'Managed PostgreSQL, auth, storage, realtime & edge functions',
    ecosystem: 'baas',
    responsibilities: ['baas', 'database', 'auth', 'storage', 'realtime', 'functions', 'api'],
    baasCapabilities: ['database', 'auth', 'storage', 'realtime', 'functions', 'api'],
    platforms: ALL_PLATFORMS,
    logoKey: 'supabase',
    aliases: [],
    details: {
      whyItFits:
        'PostgreSQL-backed BaaS combining row-level security, auth, S3-compatible storage, realtime, and Edge Functions.',
      advantages: [
        'Standard PostgreSQL underneath',
        'Integrated auth and storage',
        'Auto-generated REST/GraphQL APIs',
      ],
      considerations: [
        'May be used alone or paired with a custom backend for complex domain logic',
      ],
      relevantTo: ['Auth', 'PostgreSQL', 'File storage', 'Realtime'],
    },
  }),
  tech({
    id: 'firebase',
    name: 'Firebase',
    categoryId: 'backend-service',
    shortDescription: 'Managed auth, Firestore, storage & cloud functions',
    ecosystem: 'baas',
    responsibilities: ['baas', 'database', 'auth', 'storage', 'realtime', 'functions'],
    baasCapabilities: ['auth', 'database', 'storage', 'realtime', 'functions'],
    platforms: ALL_PLATFORMS,
    logoKey: 'firebase',
    aliases: ['firestore'],
    details: {
      whyItFits:
        'Google-managed platform with Auth, Firestore NoSQL realtime sync, Cloud Storage, and push messaging.',
      advantages: [
        'Fast mobile SDK integration',
        'Built-in offline sync & push notifications',
        'Zero server ops',
      ],
      considerations: ['Document data model (Firestore) limits complex relational queries'],
      relevantTo: ['Mobile apps', 'Realtime sync', 'Push notifications'],
    },
  }),
  tech({
    id: 'appwrite',
    name: 'Appwrite',
    categoryId: 'backend-service',
    shortDescription: 'Open-source BaaS for auth, DB, storage & functions',
    ecosystem: 'baas',
    responsibilities: ['baas', 'database', 'auth', 'storage', 'realtime', 'functions', 'api'],
    baasCapabilities: ['auth', 'database', 'storage', 'realtime', 'functions', 'api'],
    platforms: ALL_PLATFORMS,
    logoKey: 'appwrite',
    aliases: [],
  }),
  tech({
    id: 'insforge',
    name: 'InsForge',
    categoryId: 'backend-service',
    shortDescription: 'Agent-native BaaS (PostgreSQL, auth, S3 storage, realtime & Deno functions)',
    ecosystem: 'baas',
    responsibilities: ['baas', 'database', 'auth', 'storage', 'realtime', 'functions', 'api'],
    baasCapabilities: ['database', 'auth', 'storage', 'realtime', 'functions', 'api'],
    platforms: ALL_PLATFORMS,
    logoKey: 'insforge',
    darkLogoKey: 'insforge',
    aliases: [],
    details: {
      whyItFits:
        'Open-source PostgreSQL BaaS with pgvector, JWT/OAuth auth, S3-compatible storage, WebSocket realtime, Deno Edge Functions, and an OpenAI-compatible AI gateway.',
      advantages: [
        'CLI & MCP-ready provisioning',
        'Standard PostgreSQL with RLS',
        'Built-in branching & storage',
      ],
      considerations: ['Can complement or replace a custom backend depending on domain complexity'],
      relevantTo: ['AI-assisted delivery', 'PostgreSQL BaaS', 'Edge functions'],
    },
  }),
  tech({
    id: 'pocketbase',
    name: 'PocketBase',
    categoryId: 'backend-service',
    shortDescription: 'Self-hosted single-binary BaaS on embedded SQLite',
    ecosystem: 'baas',
    responsibilities: ['baas', 'database', 'auth', 'storage', 'realtime', 'api'],
    baasCapabilities: ['auth', 'database', 'storage', 'realtime', 'api'],
    platforms: ALL_PLATFORMS,
    logoKey: 'pocketbase',
    aliases: [],
  }),
  tech({
    id: 'convex',
    name: 'Convex',
    categoryId: 'backend-service',
    shortDescription: 'Reactive TypeScript backend with database & functions',
    ecosystem: 'baas',
    responsibilities: ['baas', 'database', 'realtime', 'functions', 'api'],
    baasCapabilities: ['database', 'realtime', 'functions', 'api'],
    platforms: ['web', 'mobile'],
    aliases: [],
    details: {
      whyItFits:
        'TypeScript backend platform combining reactive queries, transactional document-relational storage, and scheduled functions.',
      advantages: [
        'Automatic realtime subscriptions',
        'End-to-end TypeScript functions',
        'Built-in crons & file storage',
      ],
      considerations: [
        'Pairs with external auth providers (e.g., Clerk, Better Auth) or Convex Auth',
      ],
      relevantTo: ['Realtime apps', 'TypeScript full-stack'],
    },
  }),

  // ── 8. Authentication (First-Class Category, NO fake "None") ───────────
  tech({
    id: 'better-auth',
    name: 'Better Auth',
    categoryId: 'authentication',
    shortDescription: 'Framework-agnostic TypeScript auth library',
    ecosystem: 'typescript',
    responsibilities: ['auth'],
    platforms: ['web', 'mobile', 'backend'],
    compatibleEcosystems: JS_TS_ECOSYSTEMS,
    logoKey: 'betterauth',
    darkLogoKey: 'betterauth',
    aliases: ['betterauth'],
  }),
  tech({
    id: 'authjs',
    name: 'Auth.js',
    categoryId: 'authentication',
    shortDescription: 'Web-standard authentication library (NextAuth successor)',
    ecosystem: 'typescript',
    responsibilities: ['auth'],
    platforms: ['web', 'backend'],
    compatibleEcosystems: JS_TS_ECOSYSTEMS,
    aliases: ['nextauth', 'next-auth', 'auth.js'],
  }),
  tech({
    id: 'clerk',
    name: 'Clerk',
    categoryId: 'authentication',
    shortDescription: 'Managed authentication & prebuilt user UI',
    ecosystem: 'auth',
    responsibilities: ['auth'],
    platforms: ALL_PLATFORMS,
    logoKey: 'clerk',
    aliases: [],
  }),
  tech({
    id: 'supabase-auth',
    name: 'Supabase Auth',
    categoryId: 'authentication',
    shortDescription: 'JWT & OAuth auth integrated with Supabase RLS',
    ecosystem: 'auth',
    responsibilities: ['auth'],
    platforms: ALL_PLATFORMS,
    logoKey: 'supabase',
    aliases: [],
  }),
  tech({
    id: 'firebase-auth',
    name: 'Firebase Authentication',
    categoryId: 'authentication',
    shortDescription: 'Managed identity service for web & mobile apps',
    ecosystem: 'auth',
    responsibilities: ['auth'],
    platforms: ALL_PLATFORMS,
    logoKey: 'firebase',
    aliases: ['firebase auth'],
  }),
  tech({
    id: 'auth0',
    name: 'Auth0',
    categoryId: 'authentication',
    shortDescription: 'Enterprise identity & SSO platform',
    ecosystem: 'auth',
    responsibilities: ['auth'],
    platforms: ALL_PLATFORMS,
    logoKey: 'auth0',
    aliases: [],
  }),
  tech({
    id: 'keycloak',
    name: 'Keycloak',
    categoryId: 'authentication',
    shortDescription: 'Self-hosted open-source IAM & OIDC server',
    ecosystem: 'auth',
    responsibilities: ['auth'],
    platforms: ALL_PLATFORMS,
    logoKey: 'keycloak',
    aliases: [],
  }),
  tech({
    id: 'laravel-sanctum',
    name: 'Laravel Sanctum',
    categoryId: 'authentication',
    shortDescription: 'Lightweight SPA & mobile API token auth for Laravel',
    ecosystem: 'php',
    responsibilities: ['auth'],
    platforms: ALL_PLATFORMS,
    requiresFrameworkIds: ['laravel'],
    logoKey: 'laravel',
    aliases: ['sanctum'],
  }),
  tech({
    id: 'laravel-passport',
    name: 'Laravel Passport',
    categoryId: 'authentication',
    shortDescription: 'Full OAuth2 server implementation for Laravel',
    ecosystem: 'php',
    responsibilities: ['auth'],
    platforms: ALL_PLATFORMS,
    requiresFrameworkIds: ['laravel'],
    logoKey: 'laravel',
    aliases: ['passport'],
  }),
  tech({
    id: 'django-auth',
    name: 'Django Authentication',
    categoryId: 'authentication',
    shortDescription: 'Built-in session, user & permissions system for Django',
    ecosystem: 'python',
    responsibilities: ['auth'],
    platforms: ALL_PLATFORMS,
    requiresFrameworkIds: ['django'],
    logoKey: 'django',
    darkLogoKey: 'django',
    aliases: ['django auth'],
  }),
  tech({
    id: 'spring-security',
    name: 'Spring Security',
    categoryId: 'authentication',
    shortDescription: 'Authentication & authorization framework for Spring Boot',
    ecosystem: 'java',
    responsibilities: ['auth'],
    platforms: ALL_PLATFORMS,
    requiresFrameworkIds: ['spring-boot'],
    logoKey: 'spring',
    aliases: [],
  }),

  // ── 9. Package Managers (First-Class Category; Bun shared above) ───────
  tech({
    id: 'pnpm',
    name: 'pnpm',
    categoryId: 'package-manager',
    shortDescription: 'Fast disk-efficient JS/TS package manager',
    ecosystem: 'package-manager',
    responsibilities: ['package-manager'],
    compatibleEcosystems: JS_TS_ECOSYSTEMS,
    platforms: ALL_PLATFORMS,
    logoKey: 'pnpm',
    aliases: [],
  }),
  tech({
    id: 'npm',
    name: 'npm',
    categoryId: 'package-manager',
    shortDescription: 'Default Node.js package manager',
    ecosystem: 'package-manager',
    responsibilities: ['package-manager'],
    compatibleEcosystems: JS_TS_ECOSYSTEMS,
    platforms: ALL_PLATFORMS,
    logoKey: 'npm',
    aliases: [],
  }),
  tech({
    id: 'yarn',
    name: 'Yarn',
    categoryId: 'package-manager',
    shortDescription: 'Workspace-ready JS/TS package manager',
    ecosystem: 'package-manager',
    responsibilities: ['package-manager'],
    compatibleEcosystems: JS_TS_ECOSYSTEMS,
    platforms: ALL_PLATFORMS,
    logoKey: 'yarn',
    aliases: ['berry'],
  }),
  tech({
    id: 'uv',
    name: 'uv',
    categoryId: 'package-manager',
    shortDescription: 'Fast Python package & project manager',
    ecosystem: 'python',
    responsibilities: ['package-manager'],
    compatibleEcosystems: ['python'],
    requiresEcosystems: ['python'],
    platforms: ALL_PLATFORMS,
    logoKey: 'uv',
    darkLogoKey: 'uv',
    aliases: [],
  }),
  tech({
    id: 'pip',
    name: 'pip',
    categoryId: 'package-manager',
    shortDescription: 'Standard Python package installer',
    ecosystem: 'python',
    responsibilities: ['package-manager'],
    compatibleEcosystems: ['python'],
    requiresEcosystems: ['python'],
    platforms: ALL_PLATFORMS,
    logoKey: 'pypi',
    aliases: ['pypi'],
  }),
  tech({
    id: 'poetry',
    name: 'Poetry',
    categoryId: 'package-manager',
    shortDescription: 'Python dependency & virtualenv manager',
    ecosystem: 'python',
    responsibilities: ['package-manager'],
    compatibleEcosystems: ['python'],
    requiresEcosystems: ['python'],
    platforms: ALL_PLATFORMS,
    logoKey: 'poetry',
    aliases: [],
  }),
  tech({
    id: 'composer',
    name: 'Composer',
    categoryId: 'package-manager',
    shortDescription: 'Dependency manager for PHP',
    ecosystem: 'php',
    responsibilities: ['package-manager'],
    compatibleEcosystems: ['php'],
    requiresEcosystems: ['php'],
    platforms: ALL_PLATFORMS,
    logoKey: 'composer',
    aliases: [],
  }),
  tech({
    id: 'cargo',
    name: 'Cargo',
    categoryId: 'package-manager',
    shortDescription: 'Package manager & build tool for Rust',
    ecosystem: 'rust',
    responsibilities: ['package-manager'],
    compatibleEcosystems: ['rust'],
    requiresEcosystems: ['rust'],
    platforms: ALL_PLATFORMS,
    logoKey: 'rust',
    darkLogoKey: 'rust',
    aliases: [],
  }),
  tech({
    id: 'gradle',
    name: 'Gradle',
    categoryId: 'package-manager',
    shortDescription: 'Build & dependency manager for Java, Kotlin & Android',
    ecosystem: 'java',
    responsibilities: ['package-manager'],
    compatibleEcosystems: ['java', 'kotlin'],
    requiresEcosystems: ['java', 'kotlin'],
    platforms: ALL_PLATFORMS,
    logoKey: 'gradle',
    darkLogoKey: 'gradle',
    aliases: ['maven'],
  }),
  tech({
    id: 'go-modules',
    name: 'Go Modules',
    categoryId: 'package-manager',
    shortDescription: 'Built-in dependency manager for Go',
    ecosystem: 'go',
    responsibilities: ['package-manager'],
    compatibleEcosystems: ['go'],
    requiresEcosystems: ['go'],
    platforms: ALL_PLATFORMS,
    logoKey: 'go',
    aliases: ['go mod'],
  }),
  tech({
    id: 'pub',
    name: 'pub',
    categoryId: 'package-manager',
    shortDescription: 'Official package manager for Dart & Flutter',
    ecosystem: 'flutter',
    responsibilities: ['package-manager'],
    compatibleEcosystems: ['flutter'],
    requiresEcosystems: ['flutter'],
    platforms: ['mobile'],
    logoKey: 'dart',
    aliases: ['pub dev'],
  }),
  tech({
    id: 'bundler',
    name: 'Bundler',
    categoryId: 'package-manager',
    shortDescription: 'Gem dependency manager for Ruby & Rails',
    ecosystem: 'ruby',
    responsibilities: ['package-manager'],
    compatibleEcosystems: ['ruby'],
    requiresEcosystems: ['ruby'],
    platforms: ALL_PLATFORMS,
    logoKey: 'ruby',
    aliases: ['gem', 'rubygems'],
  }),
  tech({
    id: 'nuget',
    name: 'NuGet',
    categoryId: 'package-manager',
    shortDescription: 'Package manager for .NET & C#',
    ecosystem: 'dotnet',
    responsibilities: ['package-manager'],
    compatibleEcosystems: ['dotnet'],
    requiresEcosystems: ['dotnet'],
    platforms: ALL_PLATFORMS,
    logoKey: 'nuget',
    aliases: [],
  }),
  tech({
    id: 'swift-pm',
    name: 'Swift Package Manager',
    categoryId: 'package-manager',
    shortDescription: 'Official dependency manager for Swift & iOS',
    ecosystem: 'swift',
    responsibilities: ['package-manager'],
    compatibleEcosystems: ['swift'],
    requiresEcosystems: ['swift'],
    platforms: ['mobile'],
    logoKey: 'swift',
    aliases: ['spm', 'swiftpm'],
  }),
]

export const CATALOG_BY_ID: Record<string, TechnologyDefinition> = Object.fromEntries(
  CATALOG_TECHNOLOGIES.map((item) => [item.id, item]),
)

/** Full-stack frameworks that include integrated server-rendered templating (Blade/Hotwire/Templates/Islands). */
export const INTEGRATED_VIEW_FULLSTACK_IDS = new Set(['laravel', 'rails', 'django', 'astro'])

/** Companion ecosystem notes clarifying tooling/bridge relationships without duplicating selections. */
export const MOBILE_COMPANION_NOTES: Record<string, string> = {
  expo: 'Expo is a managed framework and tooling layer built on top of React Native.',
  capacitor: 'Capacitor is a web-to-native runtime bridge. Pair it with a web UI framework.',
}

/**
 * Safe legacy ID mappings for persisted drafts created prior to catalog
 * deduplication (e.g., `sqlite-local` -> canonical `sqlite`).
 */
export const CATALOG_LEGACY_ALIASES: Record<string, string> = {
  'sqlite-local': 'sqlite',
  nextauth: 'authjs',
  remix: 'react-router',
}

export function supportsCategory(techDef: TechnologyDefinition, categoryId: string): boolean {
  return (
    techDef.categoryId === categoryId || Boolean(techDef.supportedCategoryIds?.includes(categoryId))
  )
}

export function resolveCatalogTechnologyId(rawIdOrAlias: string): string | null {
  const trimmed = rawIdOrAlias.trim()
  if (!trimmed) return null
  if (CATALOG_BY_ID[trimmed]) return trimmed
  const legacyTarget = CATALOG_LEGACY_ALIASES[trimmed]
  if (legacyTarget && CATALOG_BY_ID[legacyTarget]) return legacyTarget
  const lowered = trimmed.toLowerCase()
  if (CATALOG_BY_ID[lowered]) return lowered
  const aliasMatch = CATALOG_TECHNOLOGIES.find(
    (entry) =>
      entry.name.toLowerCase() === lowered ||
      entry.aliases.some((alias) => alias.toLowerCase() === lowered),
  )
  return aliasMatch?.id ?? null
}

export function resolveTechnology(
  technologyId: string | null,
  customTechnologies: Record<string, TechnologyDefinition> = {},
): TechnologyDefinition | null {
  if (!technologyId) {
    return null
  }
  const custom = customTechnologies[technologyId]
  if (custom) return custom
  const direct = CATALOG_BY_ID[technologyId]
  if (direct) return direct
  const mappedId = CATALOG_LEGACY_ALIASES[technologyId]
  return mappedId ? (CATALOG_BY_ID[mappedId] ?? null) : null
}

export function getSearchPlaceholder(categoryId: string, categoryName: string): string {
  switch (categoryId) {
    case 'frontend':
      return 'Search frontend libraries...'
    case 'framework':
      return 'Search full-stack frameworks...'
    case 'backend-framework':
      return 'Search backend frameworks...'
    case 'mobile-framework':
      return 'Search mobile frameworks...'
    case 'backend-service':
      return 'Search BaaS providers...'
    case 'database':
      return 'Search databases...'
    case 'orm':
      return 'Search ORMs...'
    case 'authentication':
      return 'Search authentication options...'
    case 'package-manager':
      return 'Search package managers...'
    case 'ui-library':
      return 'Search UI libraries...'
    case 'deployment':
      return 'Search hosting & deployment...'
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
    case 'backend-framework':
      return 'Choose a backend framework'
    case 'mobile-framework':
      return 'Choose a mobile framework'
    case 'backend-service':
      return 'Choose a Backend-as-a-Service'
    case 'database':
      return 'Choose a database'
    case 'orm':
      return 'Choose an ORM'
    case 'authentication':
      return 'Choose authentication'
    case 'package-manager':
      return 'Choose a package manager'
    case 'ui-library':
      return 'Choose a UI component library'
    case 'deployment':
      return 'Choose deployment'
    default:
      return `Choose ${categoryName.toLowerCase()}`
  }
}

export interface SearchCatalogOptions {
  /** Optional platform hint to hide clearly incompatible technologies (e.g., web styling on native mobile). */
  platform?: TechnologyPlatform
  /** Active ecosystems derived from currently selected frameworks/frontend/backend. */
  activeEcosystems?: ReadonlySet<StackEcosystem>
  /** Selected primary database kind (relational vs document) to filter incompatible ORMs. */
  databaseKind?: DatabaseKind | null
  /** Selected framework IDs to filter framework-specific options (e.g. Sanctum, Django Auth). */
  activeFrameworkIds?: ReadonlySet<string>
}

export function isTechnologyContextualMatch(
  techDef: TechnologyDefinition,
  categoryId: string,
  context?: SearchCatalogOptions,
): boolean {
  if (!context) return true

  // Platform filter for styling & UI libraries
  if (context.platform && techDef.platforms && !techDef.platforms.includes(context.platform)) {
    return false
  }

  // Contextual ORM/UI/auth/package-manager filtering when ecosystems are known
  if (
    (categoryId === 'orm' ||
      categoryId === 'ui-library' ||
      categoryId === 'authentication' ||
      categoryId === 'package-manager' ||
      categoryId === 'styling') &&
    context.activeEcosystems &&
    context.activeEcosystems.size > 0
  ) {
    if (
      techDef.requiresFrameworkIds &&
      techDef.requiresFrameworkIds.length > 0 &&
      context.activeFrameworkIds &&
      context.activeFrameworkIds.size > 0 &&
      !techDef.requiresFrameworkIds.some((id) => context.activeFrameworkIds!.has(id))
    ) {
      return false
    }
    if (
      techDef.requiresEcosystems &&
      techDef.requiresEcosystems.length > 0 &&
      !techDef.requiresEcosystems.some((eco) => context.activeEcosystems!.has(eco))
    ) {
      return false
    }
    if (
      categoryId === 'package-manager' &&
      techDef.compatibleEcosystems &&
      techDef.compatibleEcosystems.length > 0 &&
      !techDef.compatibleEcosystems.some((eco) => context.activeEcosystems!.has(eco))
    ) {
      return false
    }
    if (
      (categoryId === 'orm' || categoryId === 'authentication') &&
      techDef.compatibleEcosystems &&
      techDef.compatibleEcosystems.length > 0 &&
      !techDef.compatibleEcosystems.some((eco) => context.activeEcosystems!.has(eco))
    ) {
      return false
    }
  }

  // Database kind compatibility for ORMs
  if (
    categoryId === 'orm' &&
    context.databaseKind &&
    techDef.compatibleDatabases &&
    !techDef.compatibleDatabases.includes(context.databaseKind)
  ) {
    return false
  }

  return true
}

export function searchCatalogTechnologies(
  categoryId: string,
  query: string,
  customTechnologies: Record<string, TechnologyDefinition> = {},
  context?: SearchCatalogOptions,
): TechnologyDefinition[] {
  const normalizedQuery = query.trim().toLowerCase()
  const baseItems = CATALOG_TECHNOLOGIES.filter(
    (item) =>
      supportsCategory(item, categoryId) && isTechnologyContextualMatch(item, categoryId, context),
  )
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

  return allCategoryTechs.filter((item) => {
    if (item.name.toLowerCase().includes(normalizedQuery)) return true
    if (item.shortDescription.toLowerCase().includes(normalizedQuery)) return true
    return item.aliases.some((alias) => alias.toLowerCase().includes(normalizedQuery))
  })
}

export interface ComparisonColumn {
  technologyId: string
  name: string
  logoKey?: string
  darkLogoKey?: string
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
        { technologyId: 'nextjs', name: 'Next.js', logoKey: 'nextjs', darkLogoKey: 'nextjs' },
        {
          technologyId: 'tanstack-start',
          name: 'TanStack Start',
          logoKey: 'tanstack',
          darkLogoKey: 'tanstack',
        },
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

  if (options.categoryId === 'backend-service') {
    return {
      title: 'Compare BaaS providers',
      columns: [
        { technologyId: 'supabase', name: 'Supabase', logoKey: 'supabase' },
        { technologyId: 'firebase', name: 'Firebase', logoKey: 'firebase' },
        { technologyId: 'pocketbase', name: 'PocketBase', logoKey: 'pocketbase' },
      ],
      rows: [
        { dimension: 'Database', values: ['PostgreSQL', 'Firestore (NoSQL)', 'Embedded SQLite'] },
        {
          dimension: 'Hosting model',
          values: ['Managed or self-hosted', 'Google managed', 'Self-hosted binary'],
        },
        {
          dimension: 'Capabilities',
          values: [
            'Auth, DB, storage, realtime, functions',
            'Auth, DB, storage, realtime, functions',
            'Auth, DB, storage, realtime',
          ],
        },
      ],
    }
  }

  return null
}
