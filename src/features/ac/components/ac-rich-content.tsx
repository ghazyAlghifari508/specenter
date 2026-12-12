import { MermaidDiagram } from '@/features/prd/editor/mermaid-code-block'
import { cn } from '@/lib/cn'
import type { AcBlock, AcListItem } from '@/schemas/ac'

/**
 * Read-only renderer for rich Acceptance Criteria content. It reuses the shared
 * `.prd-prosemirror` document styling (headings, paragraphs, lists, tables, code
 * blocks) so rich blocks look identical to the approved PRD presentation.
 */
export function AcDocumentBlocks({
  blocks,
  className,
}: {
  blocks: readonly AcBlock[]
  className?: string
}) {
  if (blocks.length === 0) return null
  return (
    <div className={cn('space-y-3', className)}>
      {blocks.map((block, index) => (
        <AcBlockView key={index} block={block} />
      ))}
    </div>
  )
}

const NUMERIC_CELL_PATTERN =
  /^-?[\d.,]+(?:\s*[-−/]\s*[\d.,]+)?\s*(%|x|days?|hours?|minutes?|seconds?)?$/i

function cellClassName(value: string): string | undefined {
  return NUMERIC_CELL_PATTERN.test(value.trim()) ? 'text-right' : undefined
}

function AcBlockView({ block }: { block: AcBlock }) {
  if (block.kind === 'paragraph') {
    return <p>{block.text}</p>
  }
  if (block.kind === 'list') {
    return <AcBlockList items={block.items} ordered={block.ordered} />
  }
  if (block.kind === 'table') {
    return (
      <>
        {block.caption ? <p>{block.caption}</p> : null}
        <div className="tableWrapper">
          <table
            className="prd-table"
            style={block.headers.length > 3 ? { minWidth: 560 } : undefined}
          >
            <thead>
              <tr>
                {block.headers.map((header, index) => (
                  <th key={index} className={cellClassName(header)}>
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, rowIndex) => (
                <tr key={rowIndex}>
                  {row.map((cell, cellIndex) => (
                    <td key={cellIndex} className={cellClassName(cell)}>
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </>
    )
  }
  if (block.kind === 'code') {
    return (
      <pre className="prd-code-block">
        <code>{block.code}</code>
      </pre>
    )
  }
  return <MermaidDiagram source={block.source} />
}

function AcBlockList({ items, ordered }: { items: readonly AcListItem[]; ordered: boolean }) {
  const content = items.map((item, index) => (
    <li key={index}>
      {item.text}
      {item.children.length > 0 ? <AcBlockList items={item.children} ordered={ordered} /> : null}
    </li>
  ))
  return ordered ? <ol>{content}</ol> : <ul>{content}</ul>
}
