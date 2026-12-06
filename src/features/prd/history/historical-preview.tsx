import { Button } from '@/components/ui/button'
import type { PrdJsonNode, PrdVersion } from '@/schemas/prd'
import { PrdDocumentFrame } from '@/features/prd/components/prd-document-frame'
import { formatVersionTimestamp } from './version-history'

export interface HistoricalPreviewProps {
  projectName: string
  version: PrdVersion
  onCompareWithCurrent: () => void
  onRestoreVersion: () => void
  onExitPreview: () => void
}

function renderInlineNodes(nodes: readonly PrdJsonNode[] | undefined) {
  if (!nodes) return null
  return nodes.map((child, idx) => {
    let content: React.ReactNode = child.text ?? ''
    if (child.marks) {
      for (const mark of child.marks) {
        if (mark.type === 'bold') content = <strong key={`b_${idx}`}>{content}</strong>
        else if (mark.type === 'italic') content = <em key={`i_${idx}`}>{content}</em>
        else if (mark.type === 'underline') content = <u key={`u_${idx}`}>{content}</u>
        else if (mark.type === 'strike') content = <s key={`s_${idx}`}>{content}</s>
        else if (mark.type === 'link' && typeof mark.attrs?.href === 'string') {
          content = (
            <a
              key={`l_${idx}`}
              href={mark.attrs.href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-accent underline underline-offset-2"
            >
              {content}
            </a>
          )
        }
      }
    }
    return <span key={idx}>{content}</span>
  })
}

function renderSnapshotBlock(node: PrdJsonNode, idx: number): React.ReactNode {
  if (node.type === 'heading') {
    const level = typeof node.attrs?.level === 'number' ? node.attrs.level : 2
    if (level === 1) return <h1 key={idx}>{renderInlineNodes(node.content)}</h1>
    if (level === 3) return <h3 key={idx}>{renderInlineNodes(node.content)}</h3>
    return <h2 key={idx}>{renderInlineNodes(node.content)}</h2>
  }
  if (node.type === 'bulletList') {
    return (
      <ul key={idx}>
        {(node.content ?? []).map((li, liIdx) => (
          <li key={liIdx}>
            {(li.content ?? []).map((sub, subIdx) => renderSnapshotBlock(sub, subIdx))}
          </li>
        ))}
      </ul>
    )
  }
  if (node.type === 'orderedList') {
    return (
      <ol key={idx}>
        {(node.content ?? []).map((li, liIdx) => (
          <li key={liIdx}>
            {(li.content ?? []).map((sub, subIdx) => renderSnapshotBlock(sub, subIdx))}
          </li>
        ))}
      </ol>
    )
  }
  if (node.type === 'horizontalRule') {
    return <hr key={idx} />
  }
  if (node.type === 'table') {
    return (
      <div key={idx} className="tableWrapper">
        <table className="prd-table">
          <tbody>
            {(node.content ?? []).map((row, rIdx) => (
              <tr key={rIdx}>
                {(row.content ?? []).map((cell, cIdx) => {
                  const CellTag = cell.type === 'tableHeader' ? 'th' : 'td'
                  return (
                    <CellTag key={cIdx}>
                      {(cell.content ?? []).map((inner, inIdx) =>
                        renderSnapshotBlock(inner, inIdx),
                      )}
                    </CellTag>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )
  }
  return <p key={idx}>{renderInlineNodes(node.content)}</p>
}

export function HistoricalPreview({
  projectName,
  version,
  onCompareWithCurrent,
  onRestoreVersion,
  onExitPreview,
}: HistoricalPreviewProps) {
  const timestamp = formatVersionTimestamp(version.createdAt)

  return (
    <div
      data-testid="prd-historical-preview"
      className="flex min-h-0 flex-1 flex-col overflow-hidden"
    >
      {/* Read-only Banner Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-subtle px-4 py-2.5 sm:px-6">
        <span className="text-[12px] font-medium text-foreground">
          Viewing version from {timestamp} (Read-only)
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" variant="secondary" onClick={onCompareWithCurrent}>
            Compare with current
          </Button>
          <Button type="button" size="sm" variant="primary" onClick={onRestoreVersion}>
            Restore this version
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={onExitPreview}>
            Return to current
          </Button>
        </div>
      </div>

      {/* Isolated Read-Only Document Surface (cannot modify live editor!) */}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-8 sm:px-8">
        <PrdDocumentFrame className="select-text">
          <div aria-readonly="true">
            <div className="mb-6 border-b border-border pb-5">
              <h1 className="!mt-0 text-[28px] font-semibold tracking-[-0.025em] text-foreground">
                {projectName}
              </h1>
              <p className="mt-1 text-[14px] text-foreground-secondary">
                Product Requirements Document
              </p>
            </div>
            {(version.content.content ?? []).map((node, idx) => renderSnapshotBlock(node, idx))}
          </div>
        </PrdDocumentFrame>
      </div>
    </div>
  )
}
