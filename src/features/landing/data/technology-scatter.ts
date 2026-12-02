import techAngularLogo from '@/assets/logos/tech-angular.svg'
import techAstroLogo from '@/assets/logos/tech-astro.svg'
import techDartLogo from '@/assets/logos/tech-dart.svg'
import techDockerLogo from '@/assets/logos/tech-docker.svg'
import techFastapiLogo from '@/assets/logos/tech-fastapi.svg'
import techFlutterLogo from '@/assets/logos/tech-flutter.svg'
import techGoLogo from '@/assets/logos/tech-go.svg'
import techLaravelLogo from '@/assets/logos/tech-laravel.svg'
import techMongodbLogo from '@/assets/logos/tech-mongodb.svg'
import techMysqlLogo from '@/assets/logos/tech-mysql.svg'
import techNextjsLogo from '@/assets/logos/tech-nextjs.svg'
import techNodejsLogo from '@/assets/logos/tech-nodejs.svg'
import techPhpLogo from '@/assets/logos/tech-php.svg'
import techPostgresqlLogo from '@/assets/logos/tech-postgresql.svg'
import techPythonLogo from '@/assets/logos/tech-python.svg'
import techReactLogo from '@/assets/logos/tech-react.svg'
import techRedisLogo from '@/assets/logos/tech-redis.svg'
import techRustLogo from '@/assets/logos/tech-rust.svg'
import techSupabaseLogo from '@/assets/logos/tech-supabase.svg'
import techSvelteLogo from '@/assets/logos/tech-svelte.svg'
import techTailwindLogo from '@/assets/logos/tech-tailwindcss.svg'
import techTypescriptLogo from '@/assets/logos/tech-typescript.svg'
import techViteLogo from '@/assets/logos/tech-vite.svg'
import techVuejsLogo from '@/assets/logos/tech-vuejs.svg'

/** Brand marks are single-path SVG masks, so the mark colour is a theme token. */
export interface TechnologyScatterItem {
  id: string
  name: string
  logoSrc: string
  /** Tile edge length in px at the widest breakpoint. */
  size: number
  /** Tile centre, as a percentage of the artwork stage. */
  x: number
  y: number
  /** Persistent initial rotation in degrees (-10..10). */
  rotation: number
  /** Displacement in px once the section has scrolled fully, outward from centre. */
  scatterX: number
  scatterY: number
  /** Extra rotation in degrees gained across the scroll range. */
  scatterRotation: number
  /** Parallax layer: foreground anchors travel farthest, background marks subtly. */
  depth: number
  brandColor: string
  /** Light variant for near-black brand marks; defaults to the brand colour. */
  brandColorDark?: string
}

/** Neutral light replacement for brand marks that are black by definition. */
const INVERTED_MARK = 'var(--foreground)'

/**
 * Curated asymmetric composition. Positions are literals, never generated, so the
 * artwork is identical on every render, theme change, resize and scroll frame.
 * Mask marks stay outside the protected central copy zone at both ends of the
 * scroll range; `landing-technology-scatter.test.ts` enforces that geometry.
 */
export const TECHNOLOGY_SCATTER_ITEMS: readonly TechnologyScatterItem[] = [
  // upper band, y = 6%
  {
    id: 'vite',
    name: 'Vite',
    logoSrc: techViteLogo,
    size: 46,
    x: 8,
    y: 6,
    rotation: -6,
    scatterX: -8,
    scatterY: -2,
    scatterRotation: -4,
    depth: 0.5,
    brandColor: '#9135FF',
  },
  {
    id: 'typescript',
    name: 'TypeScript',
    logoSrc: techTypescriptLogo,
    size: 48,
    x: 29,
    y: 6,
    rotation: 5,
    scatterX: -4,
    scatterY: -3,
    scatterRotation: 5,
    depth: 0.6,
    brandColor: '#3178C6',
  },
  {
    id: 'svelte',
    name: 'Svelte',
    logoSrc: techSvelteLogo,
    size: 46,
    x: 50,
    y: 6,
    rotation: -9,
    scatterX: 2,
    scatterY: -3,
    scatterRotation: -8,
    depth: 0.5,
    brandColor: '#FF3E00',
  },
  {
    id: 'astro',
    name: 'Astro',
    logoSrc: techAstroLogo,
    size: 48,
    x: 71,
    y: 6,
    rotation: 6,
    scatterX: 6,
    scatterY: -3,
    scatterRotation: 5,
    depth: 0.6,
    brandColor: '#BC52EE',
  },
  {
    id: 'tailwindcss',
    name: 'Tailwind CSS',
    logoSrc: techTailwindLogo,
    size: 44,
    x: 92,
    y: 6,
    rotation: -8,
    scatterX: 8,
    scatterY: -2,
    scatterRotation: -6,
    depth: 0.45,
    brandColor: '#06B6D4',
  },
  // upper band, y = 22%
  {
    id: 'react',
    name: 'React',
    logoSrc: techReactLogo,
    size: 84,
    x: 14,
    y: 22,
    rotation: -5,
    scatterX: -16,
    scatterY: -14,
    scatterRotation: -5,
    depth: 1,
    brandColor: '#61DAFB',
  },
  {
    id: 'nextjs',
    name: 'Next.js',
    logoSrc: techNextjsLogo,
    size: 84,
    x: 36,
    y: 22,
    rotation: 4,
    scatterX: -8,
    scatterY: -16,
    scatterRotation: 4,
    depth: 1,
    brandColor: '#000000',
    brandColorDark: INVERTED_MARK,
  },
  {
    id: 'vue',
    name: 'Vue',
    logoSrc: techVuejsLogo,
    size: 68,
    x: 58,
    y: 22,
    rotation: -4,
    scatterX: 10,
    scatterY: -16,
    scatterRotation: -4,
    depth: 0.8,
    brandColor: '#4FC08D',
  },
  {
    id: 'angular',
    name: 'Angular',
    logoSrc: techAngularLogo,
    size: 56,
    x: 80,
    y: 22,
    rotation: 7,
    scatterX: 16,
    scatterY: -12,
    scatterRotation: 6,
    depth: 0.55,
    brandColor: '#0F0F11',
    brandColorDark: INVERTED_MARK,
  },
  // flank band, y = 38%
  {
    id: 'nodejs',
    name: 'Node.js',
    logoSrc: techNodejsLogo,
    size: 68,
    x: 9.5,
    y: 38,
    rotation: -3,
    scatterX: -18,
    scatterY: -18,
    scatterRotation: -4,
    depth: 0.8,
    brandColor: '#5FA04E',
  },
  {
    id: 'postgresql',
    name: 'PostgreSQL',
    logoSrc: techPostgresqlLogo,
    size: 68,
    x: 90.5,
    y: 38,
    rotation: 4,
    scatterX: 18,
    scatterY: -18,
    scatterRotation: 4,
    depth: 0.8,
    brandColor: '#4169E1',
  },
  // flank band, y = 54%
  {
    id: 'python',
    name: 'Python',
    logoSrc: techPythonLogo,
    size: 68,
    x: 9.5,
    y: 54,
    rotation: 5,
    scatterX: -20,
    scatterY: 14,
    scatterRotation: 5,
    depth: 0.8,
    brandColor: '#3776AB',
  },
  {
    id: 'mysql',
    name: 'MySQL',
    logoSrc: techMysqlLogo,
    size: 60,
    x: 90.5,
    y: 54,
    rotation: -6,
    scatterX: 16,
    scatterY: 16,
    scatterRotation: -6,
    depth: 0.6,
    brandColor: '#4479A1',
  },
  // flank band, y = 70%
  {
    id: 'php',
    name: 'PHP',
    logoSrc: techPhpLogo,
    size: 48,
    x: 9.5,
    y: 70,
    rotation: 7,
    scatterX: -12,
    scatterY: 16,
    scatterRotation: 6,
    depth: 0.45,
    brandColor: '#777BB4',
  },
  {
    id: 'fastapi',
    name: 'FastAPI',
    logoSrc: techFastapiLogo,
    size: 52,
    x: 90.5,
    y: 70,
    rotation: -8,
    scatterX: 12,
    scatterY: 14,
    scatterRotation: -6,
    depth: 0.5,
    brandColor: '#009688',
  },
  // lower band, y = 77%
  {
    id: 'flutter',
    name: 'Flutter',
    logoSrc: techFlutterLogo,
    size: 84,
    x: 24,
    y: 77,
    rotation: -4,
    scatterX: -20,
    scatterY: 18,
    scatterRotation: -4,
    depth: 1,
    brandColor: '#02569B',
  },
  {
    id: 'laravel',
    name: 'Laravel',
    logoSrc: techLaravelLogo,
    size: 84,
    x: 49,
    y: 77,
    rotation: 5,
    scatterX: -6,
    scatterY: 20,
    scatterRotation: 5,
    depth: 1,
    brandColor: '#FF2D20',
  },
  {
    id: 'mongodb',
    name: 'MongoDB',
    logoSrc: techMongodbLogo,
    size: 68,
    x: 76,
    y: 77,
    rotation: -3,
    scatterX: 8,
    scatterY: 18,
    scatterRotation: -3,
    depth: 0.8,
    brandColor: '#47A248',
  },
  // lower band, y = 93.5%
  {
    id: 'docker',
    name: 'Docker',
    logoSrc: techDockerLogo,
    size: 52,
    x: 8,
    y: 93.5,
    rotation: -5,
    scatterX: -8,
    scatterY: 4,
    scatterRotation: -4,
    depth: 0.5,
    brandColor: '#6172FF',
  },
  {
    id: 'dart',
    name: 'Dart',
    logoSrc: techDartLogo,
    size: 48,
    x: 26,
    y: 93.5,
    rotation: 8,
    scatterX: -6,
    scatterY: 6,
    scatterRotation: 7,
    depth: 0.45,
    brandColor: '#0175C2',
  },
  {
    id: 'supabase',
    name: 'Supabase',
    logoSrc: techSupabaseLogo,
    size: 52,
    x: 44,
    y: 93.5,
    rotation: -6,
    scatterX: 0,
    scatterY: 6,
    scatterRotation: -5,
    depth: 0.5,
    brandColor: '#3FCF8E',
  },
  {
    id: 'redis',
    name: 'Redis',
    logoSrc: techRedisLogo,
    size: 48,
    x: 62,
    y: 93.5,
    rotation: 7,
    scatterX: 6,
    scatterY: 4,
    scatterRotation: 5,
    depth: 0.45,
    brandColor: '#FF4438',
  },
  {
    id: 'rust',
    name: 'Rust',
    logoSrc: techRustLogo,
    size: 52,
    x: 80,
    y: 93.5,
    rotation: -9,
    scatterX: 10,
    scatterY: 6,
    scatterRotation: -7,
    depth: 0.5,
    brandColor: '#000000',
    brandColorDark: INVERTED_MARK,
  },
  {
    id: 'go',
    name: 'Go',
    logoSrc: techGoLogo,
    size: 56,
    x: 94,
    y: 93.5,
    rotation: 6,
    scatterX: 12,
    scatterY: 6,
    scatterRotation: 5,
    depth: 0.7,
    brandColor: '#00ADD8',
  },
]

/**
 * Phone composition: fewer, smaller marks grouped above and below the copy
 * instead of a scaled-down desktop artwork.
 */
export const TECHNOLOGY_SCATTER_ITEMS_COMPACT: readonly TechnologyScatterItem[] = [
  {
    id: 'compact-react',
    name: 'React',
    logoSrc: techReactLogo,
    size: 46,
    x: 16,
    y: 8,
    rotation: -6,
    scatterX: -8,
    scatterY: -10,
    scatterRotation: -4,
    depth: 0.7,
    brandColor: '#61DAFB',
  },
  {
    id: 'compact-python',
    name: 'Python',
    logoSrc: techPythonLogo,
    size: 54,
    x: 50,
    y: 8,
    rotation: 4,
    scatterX: 0,
    scatterY: -12,
    scatterRotation: 4,
    depth: 0.6,
    brandColor: '#3776AB',
  },
  {
    id: 'compact-tailwindcss',
    name: 'Tailwind CSS',
    logoSrc: techTailwindLogo,
    size: 42,
    x: 84,
    y: 8,
    rotation: -8,
    scatterX: 8,
    scatterY: -8,
    scatterRotation: -6,
    depth: 0.45,
    brandColor: '#06B6D4',
  },
  {
    id: 'compact-typescript',
    name: 'TypeScript',
    logoSrc: techTypescriptLogo,
    size: 40,
    x: 30,
    y: 21,
    rotation: 5,
    scatterX: -12,
    scatterY: -14,
    scatterRotation: 5,
    depth: 0.4,
    brandColor: '#3178C6',
  },
  {
    id: 'compact-vite',
    name: 'Vite',
    logoSrc: techViteLogo,
    size: 50,
    x: 70,
    y: 21,
    rotation: -3,
    scatterX: 12,
    scatterY: -16,
    scatterRotation: -3,
    depth: 0.6,
    brandColor: '#9135FF',
  },
  {
    id: 'compact-postgresql',
    name: 'PostgreSQL',
    logoSrc: techPostgresqlLogo,
    size: 52,
    x: 16,
    y: 79,
    rotation: 5,
    scatterX: -12,
    scatterY: 14,
    scatterRotation: 4,
    depth: 0.65,
    brandColor: '#4169E1',
  },
  {
    id: 'compact-mongodb',
    name: 'MongoDB',
    logoSrc: techMongodbLogo,
    size: 44,
    x: 46,
    y: 79,
    rotation: -6,
    scatterX: -4,
    scatterY: 18,
    scatterRotation: -4,
    depth: 0.5,
    brandColor: '#47A248',
  },
  {
    id: 'compact-docker',
    name: 'Docker',
    logoSrc: techDockerLogo,
    size: 50,
    x: 80,
    y: 79,
    rotation: 4,
    scatterX: 8,
    scatterY: 16,
    scatterRotation: 4,
    depth: 0.6,
    brandColor: '#6172FF',
  },
  {
    id: 'compact-redis',
    name: 'Redis',
    logoSrc: techRedisLogo,
    size: 38,
    x: 26,
    y: 92,
    rotation: 7,
    scatterX: -8,
    scatterY: 8,
    scatterRotation: 5,
    depth: 0.35,
    brandColor: '#FF4438',
  },
  {
    id: 'compact-laravel',
    name: 'Laravel',
    logoSrc: techLaravelLogo,
    size: 40,
    x: 60,
    y: 92,
    rotation: -5,
    scatterX: 0,
    scatterY: 8,
    scatterRotation: -4,
    depth: 0.4,
    brandColor: '#FF2D20',
  },
  {
    id: 'compact-flutter',
    name: 'Flutter',
    logoSrc: techFlutterLogo,
    size: 46,
    x: 88,
    y: 92,
    rotation: -4,
    scatterX: 8,
    scatterY: 8,
    scatterRotation: -3,
    depth: 0.45,
    brandColor: '#02569B',
  },
]

/**
 * Reference stage boxes the curated percentages were composed against. The
 * geometry test evaluates every one, so the artwork cannot drift into the copy,
 * clip a logo or overflow the page at a real breakpoint.
 */
export const TECHNOLOGY_STAGE_SAMPLES = [
  { id: 'desktop-wide', width: 1160, height: 600, composition: 'desktop' },
  { id: 'desktop-narrow', width: 896, height: 600, composition: 'desktop' },
  { id: 'tablet', width: 688, height: 600, composition: 'desktop' },
  { id: 'phone', width: 350, height: 560, composition: 'compact' },
  { id: 'phone-narrow', width: 280, height: 560, composition: 'compact' },
] as const

/**
 * Protected copy zone, in percentage of the stage. It contains the heading and
 * description at every sampled width and must stay clear across the scroll range.
 */
export const TECHNOLOGY_COPY_ZONE = {
  desktop: { left: 18, right: 82, top: 32, bottom: 68 },
  compact: { left: 0, right: 100, top: 32, bottom: 68 },
} as const

export type TechnologyComposition = keyof typeof TECHNOLOGY_COPY_ZONE

export function scatterItemsFor(composition: TechnologyComposition) {
  return composition === 'desktop' ? TECHNOLOGY_SCATTER_ITEMS : TECHNOLOGY_SCATTER_ITEMS_COMPACT
}
