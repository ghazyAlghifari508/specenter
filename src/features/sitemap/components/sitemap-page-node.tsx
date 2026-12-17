import { Handle, type Node, type NodeProps, Position } from '@xyflow/react'
import { FileText, MoreHorizontal } from 'lucide-react'
import { memo, useState } from 'react'
import { cn } from '@/lib/cn'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { SITEMAP_NODE_WIDTH, SITEMAP_SECTION_ROW_HEIGHT } from '../layout/sitemap-layout'

export interface SitemapNodeActions {
  onAddChildPage: (pageId: string) => void
  onAddSection: (pageId: string) => void
  onRenamePage: (pageId: string) => void
  onRenameSection: (pageId: string, sectionId: string) => void
  onReorderPage: (pageId: string, direction: 'up' | 'down') => void
  onReorderSection: (pageId: string, sectionId: string, direction: 'up' | 'down') => void
  onMovePageTo: (pageId: string) => void
  onDeletePage: (pageId: string) => void
  onDeleteSection: (pageId: string, sectionId: string) => void
}

export interface SitemapPageNodeData extends Record<string, unknown> {
  pageId: string
  name: string
  slug: string
  sections: readonly { id: string; title: string }[]
  isSelected: boolean
  editable: boolean
  canReorderUp: boolean
  canReorderDown: boolean
  canReparent: boolean
  canDelete: boolean
  isEditingName: boolean
  editingSectionId: string | null
  actions: SitemapNodeActions
  onStartEditPage: () => void
  onStartEditSection: (sectionId: string) => void
  onCommitPageName: (value: string) => string | undefined
  onCommitSectionTitle: (sectionId: string, value: string) => string | undefined
  onCancelEdit: () => void
  onError: (message: string) => void
}

export type SitemapFlowNode = Node<SitemapPageNodeData, 'sitemapPage'>

export const SitemapPageCanvasNode = memo(function SitemapPageCanvasNode({
  data,
}: NodeProps<SitemapFlowNode>) {
  const { actions, editable } = data
  return (
    <div
      data-testid={`sitemap-node-${data.pageId}`}
      data-page-slug={data.slug}
      title={`${data.name} · ${data.slug}`}
      style={{ width: SITEMAP_NODE_WIDTH }}
      className={cn(
        'group overflow-hidden rounded-[7px] border bg-surface text-foreground transition-colors duration-100',
        data.isSelected ? 'border-accent' : 'border-border hover:border-border-strong',
      )}
    >
      <Handle
        type="target"
        position={Position.Top}
        isConnectable={false}
        className="!top-0 !left-1/2 !h-px !w-px !border-0 !bg-transparent !opacity-0"
      />

      <div className="flex h-[34px] items-center gap-1.5 border-b border-border-subtle px-2.5">
        <FileText className="size-3.5 shrink-0 text-foreground-muted" aria-hidden="true" />
        {data.isEditingName ? (
          <InlineRenameInput
            initialValue={data.name}
            ariaLabel={`Page name for ${data.name}`}
            onCommit={data.onCommitPageName}
            onCancel={data.onCancelEdit}
            onError={data.onError}
          />
        ) : (
          <span
            className="min-w-0 flex-1 truncate text-[12px] font-semibold leading-[16px] text-foreground"
            onDoubleClick={(event) => {
              if (!editable) return
              event.stopPropagation()
              data.onStartEditPage()
            }}
          >
            {data.name}
          </span>
        )}
        {editable ? (
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label={`Page actions for ${data.name}`}
              className="nodrag nopan inline-flex size-5 shrink-0 items-center justify-center rounded-[4px] text-foreground-muted transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
            >
              <MoreHorizontal className="size-3.5" aria-hidden="true" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" sideOffset={4}>
              <DropdownMenuItem onClick={() => actions.onRenamePage(data.pageId)}>
                Rename page
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => actions.onAddChildPage(data.pageId)}>
                Add child page
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => actions.onAddSection(data.pageId)}>
                Add section
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                disabled={!data.canReorderUp}
                onClick={() => actions.onReorderPage(data.pageId, 'up')}
              >
                Move page up
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={!data.canReorderDown}
                onClick={() => actions.onReorderPage(data.pageId, 'down')}
              >
                Move page down
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={!data.canReparent}
                onClick={() => actions.onMovePageTo(data.pageId)}
              >
                Move under page…
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                destructive
                disabled={!data.canDelete}
                onClick={() => actions.onDeletePage(data.pageId)}
              >
                Delete page
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>

      {data.sections.length === 0 ? (
        <div
          data-testid={`sitemap-section-empty-${data.pageId}`}
          style={{ height: 30 }}
          className="flex items-center px-2.5 text-[11px] text-foreground-muted"
        >
          No sections
        </div>
      ) : (
        <ul>
          {data.sections.map((section, index) => (
            <li
              key={section.id}
              data-testid={`sitemap-section-${section.id}`}
              style={{ height: SITEMAP_SECTION_ROW_HEIGHT }}
              className={cn(
                'flex items-center justify-between gap-1 px-2.5 text-[11.5px] leading-[15px] text-foreground-secondary',
                index > 0 ? 'border-t border-border-subtle' : '',
              )}
            >
              {data.editingSectionId === section.id ? (
                <InlineRenameInput
                  initialValue={section.title}
                  ariaLabel={`Section title for ${section.title}`}
                  onCommit={(value) => data.onCommitSectionTitle(section.id, value)}
                  onCancel={data.onCancelEdit}
                  onError={data.onError}
                />
              ) : (
                <span
                  className="min-w-0 flex-1 truncate"
                  title={section.title}
                  onDoubleClick={(event) => {
                    if (!editable) return
                    event.stopPropagation()
                    data.onStartEditSection(section.id)
                  }}
                >
                  {section.title}
                </span>
              )}
              {editable ? (
                <SectionActions
                  actions={actions}
                  pageId={data.pageId}
                  sectionId={section.id}
                  sectionTitle={section.title}
                  canMoveUp={index > 0}
                  canMoveDown={index < data.sections.length - 1}
                />
              ) : null}
            </li>
          ))}
        </ul>
      )}

      <Handle
        type="source"
        position={Position.Bottom}
        isConnectable={false}
        className="!bottom-0 !left-1/2 !h-px !w-px !border-0 !bg-transparent !opacity-0"
      />
    </div>
  )
})

function InlineRenameInput({
  initialValue,
  ariaLabel,
  onCommit,
  onCancel,
  onError,
}: {
  initialValue: string
  ariaLabel: string
  onCommit: (value: string) => string | undefined
  onCancel: () => void
  onError: (message: string) => void
}) {
  const [value, setValue] = useState(initialValue)
  const commit = () => {
    const error = onCommit(value)
    if (error) {
      onError(error)
      return
    }
  }
  return (
    <input
      autoFocus
      aria-label={ariaLabel}
      value={value}
      onChange={(event) => setValue(event.target.value)}
      onFocus={(event) => event.currentTarget.select()}
      onClick={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        event.stopPropagation()
        if (event.key === 'Enter') {
          event.preventDefault()
          commit()
        } else if (event.key === 'Escape') {
          event.preventDefault()
          onCancel()
        }
      }}
      onBlur={() => commit()}
      className="nodrag nopan nowheel h-[22px] min-w-0 flex-1 rounded-[4px] border border-border-input bg-surface px-1.5 text-[12px] leading-[16px] text-foreground focus-visible:border-accent focus-visible:outline-none"
    />
  )
}

function SectionActions({
  actions,
  pageId,
  sectionId,
  sectionTitle,
  canMoveUp,
  canMoveDown,
}: {
  actions: SitemapNodeActions
  pageId: string
  sectionId: string
  sectionTitle: string
  canMoveUp: boolean
  canMoveDown: boolean
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Section actions for ${sectionTitle}`}
        className="nodrag nopan inline-flex size-4 shrink-0 items-center justify-center rounded-[3px] text-foreground-muted opacity-70 transition hover:bg-surface-hover hover:text-foreground hover:opacity-100 focus-visible:outline-2 focus-visible:outline-accent"
      >
        <MoreHorizontal className="size-3" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={4} className="min-w-[150px]">
        <DropdownMenuItem onClick={() => actions.onRenameSection(pageId, sectionId)}>
          Rename
        </DropdownMenuItem>
        <DropdownMenuItem
          disabled={!canMoveUp}
          onClick={() => actions.onReorderSection(pageId, sectionId, 'up')}
        >
          Move up
        </DropdownMenuItem>
        <DropdownMenuItem
          disabled={!canMoveDown}
          onClick={() => actions.onReorderSection(pageId, sectionId, 'down')}
        >
          Move down
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem destructive onClick={() => actions.onDeleteSection(pageId, sectionId)}>
          Delete section
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
