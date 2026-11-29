import { Toast as BaseToast } from '@base-ui/react/toast'
import { X } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

export function ToastProvider({ children }: { children: ReactNode }) {
  return (
    <BaseToast.Provider>
      {children}
      <BaseToast.Portal>
        <BaseToast.Viewport className="fixed right-4 bottom-4 z-50 flex w-[360px] max-w-[calc(100vw-2rem)] flex-col gap-2 outline-none">
          <ToastList />
        </BaseToast.Viewport>
      </BaseToast.Portal>
    </BaseToast.Provider>
  )
}

export const useToast = BaseToast.useToastManager

function ToastList() {
  const { toasts } = BaseToast.useToastManager()

  return toasts.map((toast) => {
    const isError = toast.type === 'error'
    return (
      <BaseToast.Root
        key={toast.id}
        toast={toast}
        className={cn(
          'flex min-h-10 items-center justify-between gap-2.5 rounded-[8px] px-3.5 py-2 text-[13px] font-medium leading-[17px] shadow-[var(--shadow-composer)] transition-[transform,opacity] duration-150 data-starting-style:translate-y-2 data-starting-style:opacity-0 data-ending-style:translate-y-2 data-ending-style:opacity-0',
          isError
            ? 'border border-border bg-surface-elevated text-danger-text'
            : 'bg-[var(--toast-background)] text-[var(--toast-foreground)]',
        )}
      >
        <BaseToast.Content className="flex min-w-0 flex-1 items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            {toast.title ? (
              <BaseToast.Title className="truncate">{toast.title}</BaseToast.Title>
            ) : null}
            {toast.description ? (
              <BaseToast.Description className="mt-0.5 text-[12px] font-normal opacity-80">
                {toast.description}
              </BaseToast.Description>
            ) : null}
          </div>
          {toast.actionProps ? (
            <BaseToast.Action
              {...toast.actionProps}
              className={cn(
                'shrink-0 text-[13px] font-medium text-accent hover:underline focus-visible:outline-2 focus-visible:outline-accent',
                toast.actionProps.className,
              )}
            />
          ) : null}
          <BaseToast.Close
            aria-label="Dismiss notification"
            className="inline-flex size-5 shrink-0 items-center justify-center rounded-[4px] opacity-75 transition-opacity hover:opacity-100 focus-visible:outline-2 focus-visible:outline-accent"
          >
            <X className="size-3.5" aria-hidden="true" />
          </BaseToast.Close>
        </BaseToast.Content>
      </BaseToast.Root>
    )
  })
}
