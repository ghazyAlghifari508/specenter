import { useEffect, useRef } from 'react'
import { cn } from '@/lib/cn'
import type { FeatureHierarchyNode } from '../../domain/hierarchy-schema'

export interface NodeContextMenuProps {
  node: FeatureHierarchyNode | null
  hasChildren: boolean
  isCollapsed: boolean
  anchor: { x: number; y: number } | null
  onClose: () => void
  onRename: (nodeId: string) => void
  onEditDetails: (nodeId: string) => void
  onAddChild: (node: FeatureHierarchyNode) => void
  onMove: (node: FeatureHierarchyNode) => void
  onDuplicate: (nodeId: string) => void
  onToggleCollapse: (nodeId: string) => void
  onRequestDelete: (nodeId: string) => void
}

function MenuButton({
  label,
  destructive = false,
  onClick,
}: {
  label: string
  destructive?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className={cn(
        'flex h-8 w-full items-center rounded-[6px] px-2.5 text-left text-[13px] transition-colors hover:bg-surface-hover focus-visible:bg-surface-hover focus-visible:outline-none',
        destructive ? 'text-danger-text' : 'text-foreground',
      )}
    >
      {label}
    </button>
  )
}

export function NodeContextMenu({
  node,
  hasChildren,
  isCollapsed,
  anchor,
  onClose,
  onRename,
  onEditDetails,
  onAddChild,
  onMove,
  onDuplicate,
  onToggleCollapse,
  onRequestDelete,
}: NodeContextMenuProps) {
  const menuRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!node || !anchor) {
      return undefined
    }

    function handlePointerDown(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        onClose()
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose()
      }
    }

    document.addEventListener('mousedown', handlePointerDown)
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [anchor, node, onClose])

  if (!node || !anchor) {
    return null
  }

  const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 1200
  const viewportHeight = typeof window !== 'undefined' ? window.innerHeight : 800
  const clampedX = Math.max(8, Math.min(anchor.x, viewportWidth - 204))
  const clampedY = Math.max(8, Math.min(anchor.y, viewportHeight - 250))

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label={`Actions for ${node.title}`}
      style={{ left: clampedX, top: clampedY }}
      className="fixed z-50 min-w-[192px] rounded-[10px] border border-border bg-surface-elevated p-1.5 shadow-[var(--shadow-composer)]"
    >
      <MenuButton
        label={node.kind === 'project' ? 'Rename project' : 'Rename'}
        onClick={() => {
          onClose()
          onRename(node.id)
        }}
      />

      <MenuButton
        label="Edit details"
        onClick={() => {
          onClose()
          onEditDetails(node.id)
        }}
      />

      {node.kind === 'project' ? (
        <MenuButton
          label="Add module"
          onClick={() => {
            onClose()
            onAddChild(node)
          }}
        />
      ) : null}

      {node.kind === 'module' ? (
        <MenuButton
          label="Add feature"
          onClick={() => {
            onClose()
            onAddChild(node)
          }}
        />
      ) : null}

      {node.kind === 'feature' ? (
        <MenuButton
          label="Add subfeature"
          onClick={() => {
            onClose()
            onAddChild(node)
          }}
        />
      ) : null}

      {node.kind === 'feature' || node.kind === 'subfeature' ? (
        <MenuButton
          label={node.kind === 'feature' ? 'Move to module' : 'Move to feature'}
          onClick={() => {
            onClose()
            onMove(node)
          }}
        />
      ) : null}

      {node.kind !== 'project' ? (
        <MenuButton
          label={
            node.kind === 'module'
              ? 'Duplicate module'
              : node.kind === 'feature'
                ? 'Duplicate feature'
                : 'Duplicate subfeature'
          }
          onClick={() => {
            onClose()
            onDuplicate(node.id)
          }}
        />
      ) : null}

      {(node.kind === 'module' || node.kind === 'feature') && hasChildren ? (
        <MenuButton
          label={isCollapsed ? 'Expand branch' : 'Collapse branch'}
          onClick={() => {
            onClose()
            onToggleCollapse(node.id)
          }}
        />
      ) : null}

      {node.kind !== 'project' ? (
        <>
          <div className="my-1 h-px bg-border" role="separator" />
          <MenuButton
            label={
              node.kind === 'module'
                ? 'Delete module'
                : node.kind === 'feature'
                  ? 'Delete feature'
                  : 'Delete subfeature'
            }
            destructive
            onClick={() => {
              onClose()
              onRequestDelete(node.id)
            }}
          />
        </>
      ) : null}
    </div>
  )
}
