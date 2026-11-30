import { createFileRoute } from '@tanstack/react-router'
import { InvoicePage } from '@/features/billing/components/invoice-page'

export const Route = createFileRoute('/_user/settings_/billing/invoices/$invoiceId')({
  head: () => ({ meta: [{ title: 'Invoice — Specenter' }] }),
  component: InvoiceRoute,
})

function InvoiceRoute() {
  const { invoiceId } = Route.useParams()
  return <InvoicePage invoiceId={invoiceId} />
}
