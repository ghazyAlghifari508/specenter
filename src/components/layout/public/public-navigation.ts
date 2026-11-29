import { BookOpen, Check, FileText, MessageSquare, Workflow, type LucideIcon } from 'lucide-react'

export type PublicInternalPath =
  | '/'
  | '/pricing'
  | '/help'
  | '/help/$slug'
  | '/changelog'
  | '/contact'
  | '/privacy'
  | '/terms'
  | '/refund'
  | '/login'
  | '/register'

export interface PublicDestination {
  to: PublicInternalPath
  params?: { slug: string }
  hash?: string
  search?: { topic: 'feedback' }
}

export interface DropdownNavItem extends PublicDestination {
  id: string
  label: string
  description: string
  icon: LucideIcon
}

export interface FooterLinkItem extends PublicDestination {
  label: string
}

export interface FooterColumn {
  id: string
  title: string
  links: readonly FooterLinkItem[]
}

/**
 * Anchor identifiers reserved on the Landing Page (owned by F04).
 */
export const LANDING_ANCHOR_IDS = {
  featureCanvas: 'feature-canvas',
  productRequirements: 'product-requirements',
  acceptanceCriteria: 'acceptance-criteria',
  taskCanvas: 'task-canvas',
  aiEditing: 'ai-editing',
  techStack: 'tech-stack',
  howItWorks: 'how-it-works',
  faq: 'faq',
} as const

/**
 * Items verified in `01 · Global Navigation` -> `Desktop Navbar / Product Dropdown`
 * (`public:23248` Light, `public:28591` Dark) and Mobile `Product Expanded`.
 */
export const PRODUCT_DROPDOWN_ITEMS: readonly DropdownNavItem[] = [
  {
    id: 'feature-canvas',
    label: 'Feature Canvas',
    description: 'Organize application modules and features.',
    icon: Workflow,
    to: '/',
    hash: LANDING_ANCHOR_IDS.featureCanvas,
  },
  {
    id: 'product-requirements',
    label: 'Product requirements',
    description: 'Define product scope and requirements.',
    icon: FileText,
    to: '/',
    hash: LANDING_ANCHOR_IDS.productRequirements,
  },
  {
    id: 'acceptance-criteria',
    label: 'Acceptance criteria',
    description: 'Specify expected application behavior.',
    icon: Check,
    to: '/',
    hash: LANDING_ANCHOR_IDS.acceptanceCriteria,
  },
  {
    id: 'task-canvas',
    label: 'Task Canvas',
    description: 'Plan tasks and implementation dependencies.',
    icon: Workflow,
    to: '/',
    hash: LANDING_ANCHOR_IDS.taskCanvas,
  },
  {
    id: 'ai-editing',
    label: 'AI-assisted editing',
    description: 'Revise and refine your specifications.',
    icon: MessageSquare,
    to: '/',
    hash: LANDING_ANCHOR_IDS.aiEditing,
  },
  {
    id: 'tech-stack',
    label: 'Tech stack selection',
    description: 'Choose technologies for your project.',
    icon: BookOpen,
    to: '/',
    hash: LANDING_ANCHOR_IDS.techStack,
  },
] as const

export const PRODUCT_FOOTER_LINK: FooterLinkItem = {
  label: 'How Specenter works',
  to: '/',
  hash: LANDING_ANCHOR_IDS.howItWorks,
}

/**
 * Items verified in `01 · Global Navigation` -> `Desktop Navbar / Resources Dropdown`
 * (`public:23343` Light, `public:28686` Dark) and Mobile `Resources Expanded`.
 */
export const RESOURCES_DROPDOWN_ITEMS: readonly DropdownNavItem[] = [
  {
    id: 'help',
    label: 'Help center',
    description: 'Guides for using Specenter.',
    icon: BookOpen,
    to: '/help',
  },
  {
    id: 'changelog',
    label: 'Changelog',
    description: 'New features and product updates.',
    icon: Workflow,
    to: '/changelog',
  },
  {
    id: 'contact',
    label: 'Contact',
    description: 'Get support or share feedback.',
    icon: MessageSquare,
    to: '/contact',
  },
] as const

export const TOP_LEVEL_AUTH_ACTIONS = {
  login: {
    label: 'Log in',
    to: '/login' as const,
  },
  getStarted: {
    label: 'Get started',
    to: '/register' as const,
  },
} as const

/**
 * Canonical Footer columns verified across `04 · Help Center`, `06 · Changelog`,
 * `07 · Contact`, `10 · Legal`, and `11 · 404 Page`.
 */
export const FOOTER_COLUMNS: readonly FooterColumn[] = [
  {
    id: 'product',
    title: 'Product',
    links: [
      { label: 'Overview', to: '/' },
      { label: 'Feature planning', to: '/', hash: LANDING_ANCHOR_IDS.featureCanvas },
      { label: 'Product requirements', to: '/', hash: LANDING_ANCHOR_IDS.productRequirements },
      { label: 'Acceptance criteria', to: '/', hash: LANDING_ANCHOR_IDS.acceptanceCriteria },
      { label: 'Task planning', to: '/', hash: LANDING_ANCHOR_IDS.taskCanvas },
      { label: 'Pricing', to: '/pricing' },
    ],
  },
  {
    id: 'resources',
    title: 'Resources',
    links: [
      {
        label: 'Getting started',
        to: '/help/$slug',
        params: { slug: 'getting-started' },
      },
      { label: 'Documentation', to: '/help' },
      { label: 'Help center', to: '/help' },
      { label: 'Changelog', to: '/changelog' },
    ],
  },
  {
    id: 'company',
    title: 'Company',
    links: [
      { label: 'About', to: '/', hash: LANDING_ANCHOR_IDS.howItWorks },
      { label: 'Contact', to: '/contact' },
      { label: 'Feedback', to: '/contact', search: { topic: 'feedback' } },
    ],
  },
  {
    id: 'legal',
    title: 'Legal',
    links: [
      { label: 'Privacy policy', to: '/privacy' },
      { label: 'Terms of service', to: '/terms' },
      { label: 'Refund policy', to: '/refund' },
    ],
  },
] as const

export const FOOTER_BRAND_COPY = 'Planning and specification for apps you have not started yet.'

export const FOOTER_COPYRIGHT = '© 2026 Specenter. All rights reserved.'

export function normalizePathname(pathname: string): string {
  if (pathname === '/') {
    return '/'
  }
  return pathname.endsWith('/') ? pathname.slice(0, -1) : pathname
}

export function isHelpPath(pathname: string): boolean {
  const path = normalizePathname(pathname)
  return path === '/help' || path.startsWith('/help/')
}

export function isResourcesActive(pathname: string): boolean {
  const path = normalizePathname(pathname)
  return isHelpPath(path) || path === '/changelog' || path === '/contact'
}

export function isPricingActive(pathname: string): boolean {
  return normalizePathname(pathname) === '/pricing'
}

export function isFaqActive(pathname: string, hash: string): boolean {
  if (normalizePathname(pathname) !== '/') {
    return false
  }
  const cleanHash = hash.startsWith('#') ? hash.slice(1) : hash
  return cleanHash === LANDING_ANCHOR_IDS.faq
}

export function isResourceItemActive(itemId: string, pathname: string): boolean {
  const path = normalizePathname(pathname)
  if (itemId === 'help') {
    return isHelpPath(path)
  }
  if (itemId === 'changelog') {
    return path === '/changelog'
  }
  if (itemId === 'contact') {
    return path === '/contact'
  }
  return false
}
