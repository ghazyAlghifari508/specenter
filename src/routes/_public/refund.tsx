import { createFileRoute } from '@tanstack/react-router'
import { LegalDocumentLayout } from '@/features/legal/components/legal-document-layout'
import { REFUND_DOCUMENT } from '@/features/legal/content/refund'

export const Route = createFileRoute('/_public/refund')({
  head: () => ({
    meta: [
      { title: REFUND_DOCUMENT.metaTitle },
      { name: 'description', content: REFUND_DOCUMENT.metaDescription },
    ],
  }),
  component: RefundRouteComponent,
})

function RefundRouteComponent() {
  return <LegalDocumentLayout document={REFUND_DOCUMENT} />
}
