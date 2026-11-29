import type { PrdJsonNode } from '@/schemas/prd'
import { extractPlainText } from '../domain/document-identity'
import type { DiffSectionItem } from './document-diff'

export interface SideBySideDiffProps {
  changedSections: readonly DiffSectionItem[]
  activeSectionId: string | null
  originalLabel?: string
  proposedLabel?: string
}

function ReadOnlyBlocks({ blocks }: { blocks: readonly PrdJsonNode[] }) {
  if (blocks.length === 0) {
    return <p className="italic text-[12px] text-foreground-muted">Not present in this version.</p>
  }

  return (
    <div className="space-y-2.5 text-[13px] leading-[19px] text-foreground">
      {blocks.map((block, idx) => {
        if (block.type === 'heading') {
          return (
            <h4 key={idx} className="font-semibold text-foreground">
              {extractPlainText(block)}
            </h4>
          )
        }
        if (block.type === 'bulletList' || block.type === 'orderedList') {
          return (
            <ul key={idx} className="list-disc space-y-1 pl-4 text-foreground-secondary">
              {(block.content ?? []).map((li, liIdx) => (
                <li key={liIdx}>{extractPlainText(li)}</li>
              ))}
            </ul>
          )
        }
        if (block.type === 'table') {
          return (
            <div key={idx} className="overflow-x-auto rounded border border-border">
              <table className="w-full border-collapse text-[12px]">
                <tbody>
                  {(block.content ?? []).map((row, rIdx) => (
                    <tr key={rIdx} className="border-b border-border last:border-b-0">
                      {(row.content ?? []).map((cell, cIdx) => (
                        <td key={cIdx} className="border-r border-border px-2 py-1 last:border-r-0">
                          {extractPlainText(cell)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        }
        return (
          <p key={idx} className="text-foreground-secondary">
            {extractPlainText(block)}
          </p>
        )
      })}
    </div>
  )
}

export function SideBySideDiff({
  changedSections,
  activeSectionId,
  originalLabel = 'Original document',
  proposedLabel = 'Proposed document',
}: SideBySideDiffProps) {
  const ordered = activeSectionId
    ? [
        ...changedSections.filter((s) => s.sectionId === activeSectionId),
        ...changedSections.filter((s) => s.sectionId !== activeSectionId),
      ]
    : changedSections

  return (
    <div className="space-y-4">
      {ordered.map((sec) => (
        <div
          key={sec.sectionId}
          data-diff-section={sec.sectionId}
          className="overflow-hidden rounded-[10px] border border-border bg-surface"
        >
          <div className="border-b border-border bg-surface-subtle px-3.5 py-2 text-[13px] font-medium text-foreground">
            {sec.heading}
          </div>
          <div className="grid grid-cols-1 divide-y divide-border md:grid-cols-2 md:divide-x md:divide-y-0">
            <div className="p-3.5">
              <p className="mb-2 text-[11px] font-medium uppercase tracking-wide text-foreground-muted">
                {originalLabel}
              </p>
              <ReadOnlyBlocks blocks={sec.originalBlocks} />
            </div>
            <div className="p-3.5">
              <p className="mb-2 text-[11px] font-medium uppercase tracking-wide text-foreground-muted">
                {proposedLabel}
              </p>
              <ReadOnlyBlocks blocks={sec.proposedBlocks} />
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}
