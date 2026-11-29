import { ChevronDown, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { cn } from '@/lib/cn'

export interface OutlineModule {
  id: string
  title: string
  count: number
  features: Array<{ id: string; title: string; count: number }>
}

export interface RequirementsOutlineProps {
  modules: OutlineModule[]
  selectedModuleId: string | null
  onSelectModule: (moduleId: string | null) => void
  onOpenSourceDocument: () => void
  sourceDocumentLabel?: string
  onClose?: () => void
}

export function RequirementsOutline({
  modules,
  selectedModuleId,
  onSelectModule,
  onOpenSourceDocument,
  sourceDocumentLabel,
  onClose,
}: RequirementsOutlineProps) {
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())

  function toggle(moduleId: string) {
    setCollapsed((current) => {
      const next = new Set(current)
      if (next.has(moduleId)) {
        next.delete(moduleId)
      } else {
        next.add(moduleId)
      }
      return next
    })
  }

  return (
    <div className="flex h-full flex-col" data-testid="requirements-outline">
      <div className="flex h-10 shrink-0 items-center justify-between border-b border-border px-3">
        <span className="text-[12px] font-medium text-foreground">Requirements outline</span>
        <button
          type="button"
          aria-label="Close outline"
          onClick={onClose}
          className="inline-flex size-6 items-center justify-center rounded-[5px] text-foreground-secondary hover:bg-surface-hover hover:text-foreground"
        >
          ×
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
        {modules.map((module) => {
          const isCollapsed = collapsed.has(module.id)
          const isSelected = selectedModuleId === module.id
          return (
            <div key={module.id}>
              <div
                className={cn(
                  'flex items-center gap-1 rounded-[6px] px-1.5 py-1',
                  isSelected ? 'bg-accent-soft' : 'hover:bg-surface-hover',
                )}
              >
                <button
                  type="button"
                  aria-label={`${isCollapsed ? 'Expand' : 'Collapse'} ${module.title}`}
                  onClick={() => toggle(module.id)}
                  className="inline-flex size-4 items-center justify-center text-foreground-muted"
                >
                  {isCollapsed ? (
                    <ChevronRight className="size-3" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="size-3" aria-hidden="true" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onSelectModule(isSelected ? null : module.id)}
                  className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left text-[12px] text-foreground-secondary"
                >
                  <span className="truncate">{module.title}</span>
                  <span className="font-mono text-[10px] text-foreground-muted">
                    {module.count}
                  </span>
                </button>
              </div>
              {isCollapsed ? null : (
                <div className="ml-5">
                  {module.features.map((feature) => (
                    <div
                      key={feature.id}
                      className="flex items-center justify-between gap-2 rounded-[6px] px-1.5 py-1 text-[11px] text-foreground-muted hover:bg-surface-hover"
                    >
                      <span className="truncate">{feature.title}</span>
                      <span className="font-mono text-[10px]">{feature.count}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </div>
      <div className="shrink-0 border-t border-border px-3 py-2">
        <button
          type="button"
          onClick={onOpenSourceDocument}
          className="text-[11px] text-accent hover:underline"
        >
          {sourceDocumentLabel} ↗
        </button>
      </div>
    </div>
  )
}
