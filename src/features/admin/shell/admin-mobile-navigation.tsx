import { Dialog as BaseDialog } from '@base-ui/react/dialog'
import { X } from 'lucide-react'
import { BrandMark } from '@/components/shared/brand-mark'
import { AdminAccountDropdown } from './admin-account-dropdown'
import { AdminSidebarNav } from './admin-sidebar'

interface AdminMobileNavigationProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

/**
 * Tablet/Mobile administrative navigation drawer. It reuses the shared
 * navigation inventory and account dropdown; the transient open state is never
 * persisted as the Desktop collapsed preference.
 */
export function AdminMobileNavigation({ open, onOpenChange }: AdminMobileNavigationProps) {
  return (
    <BaseDialog.Root open={open} onOpenChange={onOpenChange}>
      <BaseDialog.Portal>
        <BaseDialog.Backdrop className="fixed inset-0 z-40 bg-black/35 transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0 lg:hidden" />
        <BaseDialog.Popup
          aria-label="Administrative navigation"
          className="fixed inset-y-0 left-0 z-50 flex w-[280px] max-w-[85vw] flex-col border-r border-border bg-background text-foreground shadow-[var(--shadow-composer)] outline-none transition-transform duration-150 data-ending-style:-translate-x-full data-starting-style:-translate-x-full lg:hidden"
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

          <div className="min-h-0 flex-1 overflow-y-auto py-4">
            <AdminSidebarNav collapsed={false} onNavigate={() => onOpenChange(false)} />
          </div>

          <div className="border-t border-border p-3">
            <AdminAccountDropdown onNavigate={() => onOpenChange(false)} />
          </div>
        </BaseDialog.Popup>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  )
}
