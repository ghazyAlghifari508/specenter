import { Dialog as BaseDialog } from '@base-ui/react/dialog'
import { X } from 'lucide-react'
import { useEffect } from 'react'
import { BrandMark } from '@/components/shared/brand-mark'
import type { ProjectService } from '@/services/projects'
import { DashboardSidebarBody } from './dashboard-sidebar'

interface MobileNavigationDrawerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  projectService?: ProjectService
}

export function MobileNavigationDrawer({
  open,
  onOpenChange,
  projectService,
}: MobileNavigationDrawerProps) {
  useEffect(() => {
    if (!open || typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return
    }
    const desktopQuery = window.matchMedia('(min-width: 1024px)')
    const handleChange = () => {
      if (desktopQuery.matches) {
        onOpenChange(false)
      }
    }
    handleChange()
    desktopQuery.addEventListener('change', handleChange)
    return () => desktopQuery.removeEventListener('change', handleChange)
  }, [onOpenChange, open])

  return (
    <BaseDialog.Root open={open} onOpenChange={onOpenChange}>
      <BaseDialog.Portal>
        <BaseDialog.Backdrop className="fixed inset-0 z-40 bg-black/35 transition-opacity duration-150 data-starting-style:opacity-0 data-ending-style:opacity-0 lg:hidden" />
        <BaseDialog.Popup
          aria-label="Mobile navigation"
          className="fixed inset-y-0 left-0 z-50 flex w-[280px] max-w-[85vw] flex-col border-r border-border bg-background text-foreground shadow-[var(--shadow-composer)] outline-none transition-transform duration-150 data-starting-style:-translate-x-full data-ending-style:-translate-x-full lg:hidden"
        >
          <div className="flex h-[52px] shrink-0 items-center justify-between border-b border-border px-4">
            <div className="flex items-center gap-2">
              <BrandMark size={22} />
              <BaseDialog.Title className="text-[15px] font-medium text-foreground">
                Specenter
              </BaseDialog.Title>
            </div>

            <BaseDialog.Close
              aria-label="Close navigation menu"
              className="inline-flex size-7 items-center justify-center rounded-[6px] text-foreground-secondary transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
            >
              <X className="size-4" aria-hidden="true" />
            </BaseDialog.Close>
          </div>

          <div className="flex flex-1 flex-col overflow-y-auto">
            <DashboardSidebarBody
              onNavigate={() => onOpenChange(false)}
              projectService={projectService}
            />
          </div>
        </BaseDialog.Popup>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  )
}
