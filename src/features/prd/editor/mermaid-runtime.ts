import { sanitizeMermaidSvg } from './mermaid-svg-sanitizer'

type DiagramTheme = 'default' | 'dark'
export type MermaidErrorStage = 'source' | 'syntax' | 'render'

export class MermaidRenderError extends Error {
  constructor(readonly stage: MermaidErrorStage) {
    super('Diagram could not be prepared')
  }
}

/** Parser and renderer share Mermaid's global configuration. Serialize both
 * operations so export validation cannot race a themed preview. */
let queue: Promise<unknown> = Promise.resolve()

function supportedSource(source: string): boolean {
  return (
    Boolean(source.trim()) &&
    source.length <= 48_000 &&
    source.split('\n').length <= 250 &&
    !/%%\s*\{|^\s*---\s*$|(?:^|;)\s*(?:click|links?|classDef|style|linkStyle)\s|@\{|<\s*(?:img|iframe|script)|url\s*\(/im.test(
      source,
    )
  )
}

function execute<T>(
  source: string,
  operation: (mermaid: typeof import('mermaid').default) => Promise<T>,
): Promise<T> {
  const task = queue.then(async () => {
    if (!supportedSource(source)) throw new MermaidRenderError('source')
    const { default: mermaid } = await import('mermaid')
    return operation(mermaid)
  })
  queue = task.catch(() => undefined)
  return task
}

const safeConfig = {
  startOnLoad: false,
  securityLevel: 'strict',
  suppressErrorRendering: true,
  htmlLabels: false,
  maxTextSize: 48_000,
  maxEdges: 120,
} as const

/** Only a successful real Mermaid parser run can authorize a diagram export.
 * A parser unavailable in a non-DOM context fails closed; the document's
 * original semantic tables/source remain available as portable text. */
export async function validatePortableMermaidSource(source: string): Promise<boolean> {
  try {
    await execute(source, async (mermaid) => {
      mermaid.initialize(safeConfig)
      if (!(await mermaid.parse(source))) throw new Error('Invalid Mermaid source')
    })
    return true
  } catch {
    return false
  }
}

export function safelyRenderMermaid(
  id: string,
  source: string,
  theme: DiagramTheme,
  onParsed: () => void,
  isCancelled: () => boolean,
  decodeStructuredLabels = false,
): Promise<string> {
  return execute(source, async (mermaid) => {
    if (isCancelled()) throw new Error('Cancelled diagram render')
    const tokens = getComputedStyle(document.documentElement)
    mermaid.initialize({
      ...safeConfig,
      theme: 'base',
      themeVariables: {
        darkMode: theme === 'dark',
        primaryColor: tokens.getPropertyValue('--canvas-node-background').trim(),
        primaryTextColor: tokens.getPropertyValue('--foreground').trim(),
        primaryBorderColor: tokens.getPropertyValue('--canvas-node-border').trim(),
        lineColor: tokens.getPropertyValue('--canvas-edge').trim(),
        background: tokens.getPropertyValue('--canvas-background').trim(),
        secondaryColor: tokens.getPropertyValue('--surface-subtle').trim(),
        tertiaryColor: tokens.getPropertyValue('--surface-secondary').trim(),
      },
      flowchart: { htmlLabels: false, nodeSpacing: 36, rankSpacing: 48 },
    })
    try {
      if (!(await mermaid.parse(source))) throw new Error('Invalid Mermaid source')
    } catch {
      throw new MermaidRenderError('syntax')
    }
    onParsed()
    if (isCancelled()) throw new Error('Cancelled diagram render')
    try {
      const result = await mermaid.render(id, source)
      return await sanitizeMermaidSvg(result.svg, decodeStructuredLabels)
    } catch {
      throw new MermaidRenderError('render')
    }
  })
}
