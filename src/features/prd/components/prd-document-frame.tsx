import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

export function PrdDocumentFrame({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <div
      data-testid="prd-document-frame"
      className={cn('prd-prosemirror mx-auto w-full max-w-[880px]', className)}
    >
      {children}
    </div>
  )
}
