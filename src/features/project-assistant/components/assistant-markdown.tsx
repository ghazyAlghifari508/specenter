import { Fragment, memo, type ReactNode } from 'react'

/**
 * Minimal Markdown renderer for assistant responses. Supports paragraphs,
 * ordered and unordered lists, headings, **bold**, *italic* and `code` without
 * injecting HTML. Mirrors the inline token handling used by the help article
 * renderer while keeping chat-specific spacing and list structure.
 *
 * As in CommonMark, underscores only mark emphasis at word boundaries, so
 * identifiers such as `snake_case_name` keep every underscore.
 */
const INLINE_PATTERN =
  /(`[^`]+`|\*\*[^*\n]+\*\*|(?<![\p{L}\p{N}_])__[^_\n]+__(?![\p{L}\p{N}_])|\*[^*\n]+\*|(?<![\p{L}\p{N}_])_[^_\n]+_(?![\p{L}\p{N}_]))/gu

type MarkdownBlock =
  | { type: 'paragraph'; lines: string[] }
  | { type: 'unordered-list'; items: string[] }
  | { type: 'ordered-list'; items: string[] }
  | { type: 'heading'; text: string }

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  return text.split(INLINE_PATTERN).map((part, index) => {
    const key = `${keyPrefix}-${index}`
    if (index % 2 === 0) {
      return <Fragment key={key}>{part}</Fragment>
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
      return (
        <code
          key={key}
          className="rounded-[4px] border border-border bg-surface-subtle px-1 py-0.5 font-mono text-[0.9em] text-foreground"
        >
          {part.slice(1, -1)}
        </code>
      )
    }
    if (part.startsWith('**') && part.endsWith('**') && part.length >= 4) {
      return (
        <strong key={key} className="font-semibold text-foreground">
          {part.slice(2, -2)}
        </strong>
      )
    }
    if (part.startsWith('__') && part.endsWith('__') && part.length >= 4) {
      return (
        <strong key={key} className="font-semibold text-foreground">
          {part.slice(2, -2)}
        </strong>
      )
    }
    if (
      part.length >= 2 &&
      ((part.startsWith('*') && part.endsWith('*')) || (part.startsWith('_') && part.endsWith('_')))
    ) {
      return (
        <em key={key} className="italic">
          {part.slice(1, -1)}
        </em>
      )
    }
    return <Fragment key={key}>{part}</Fragment>
  })
}

function parseMarkdownBlocks(content: string): MarkdownBlock[] {
  const lines = content.replace(/\r\n/g, '\n').split('\n')
  const blocks: MarkdownBlock[] = []
  let paragraph: string[] = []
  let list: { type: 'unordered-list' | 'ordered-list'; items: string[] } | null = null

  const flushParagraph = () => {
    if (paragraph.length > 0) {
      blocks.push({ type: 'paragraph', lines: paragraph })
      paragraph = []
    }
  }
  const flushList = () => {
    if (list) {
      blocks.push(list)
      list = null
    }
  }

  for (const rawLine of lines) {
    const trimmed = rawLine.trim()
    if (!trimmed) {
      flushParagraph()
      flushList()
      continue
    }
    const heading = /^#{1,4}\s+(.+)$/.exec(trimmed)
    const headingText = heading?.[1]
    if (headingText) {
      flushParagraph()
      flushList()
      blocks.push({ type: 'heading', text: headingText })
      continue
    }
    const unorderedItem = /^[-*]\s+(.+)$/.exec(trimmed)?.[1]
    const orderedItem = /^\d+\.\s+(.+)$/.exec(trimmed)?.[1]
    if (unorderedItem !== undefined || orderedItem !== undefined) {
      flushParagraph()
      const nextType = unorderedItem !== undefined ? 'unordered-list' : 'ordered-list'
      if (list && list.type !== nextType) flushList()
      if (!list) list = { type: nextType, items: [] }
      const item = unorderedItem ?? orderedItem
      if (item !== undefined) list.items.push(item)
      continue
    }
    flushList()
    paragraph.push(rawLine)
  }
  flushParagraph()
  flushList()
  return blocks
}

// Memoized: the panel redraws on every keystroke, and a long conversation would
// otherwise parse each answer again while the user types the next message.
export const AssistantMarkdown = memo(function AssistantMarkdown({ content }: { content: string }) {
  const blocks = parseMarkdownBlocks(content)
  if (blocks.length === 0) return null
  return (
    <div
      data-testid="assistant-markdown"
      className="min-w-0 space-y-2.5 break-words text-[14px] leading-[23px] text-foreground [overflow-wrap:anywhere]"
    >
      {blocks.map((block, blockIndex) => {
        if (block.type === 'heading') {
          return (
            <p key={blockIndex} className="font-semibold leading-[22px] text-foreground">
              {renderInline(block.text, `heading-${blockIndex}`)}
            </p>
          )
        }
        if (block.type === 'unordered-list' || block.type === 'ordered-list') {
          const ListTag = block.type === 'ordered-list' ? 'ol' : 'ul'
          return (
            <ListTag
              key={blockIndex}
              className={
                block.type === 'ordered-list'
                  ? 'list-decimal space-y-1 pl-5'
                  : 'list-disc space-y-1 pl-5'
              }
            >
              {block.items.map((item, itemIndex) => (
                <li key={itemIndex} className="pl-0.5 text-foreground">
                  {renderInline(item, `item-${blockIndex}-${itemIndex}`)}
                </li>
              ))}
            </ListTag>
          )
        }
        return (
          <p key={blockIndex} className="text-foreground">
            {block.lines.map((line, lineIndex) => (
              <Fragment key={lineIndex}>
                {lineIndex > 0 ? <br /> : null}
                {renderInline(line, `p-${blockIndex}-${lineIndex}`)}
              </Fragment>
            ))}
          </p>
        )
      })}
    </div>
  )
})
