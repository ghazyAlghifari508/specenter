import { createFileRoute } from '@tanstack/react-router'
import { PaymentPage } from '@/features/billing/components/payment-page'

export const Route = createFileRoute('/_user/settings_/billing/payments/$paymentId')({
  head: () => ({ meta: [{ title: 'Payment status — Specenter' }] }),
  component: PaymentRoute,
})

function PaymentRoute() {
  const { paymentId } = Route.useParams()
  return <PaymentPage paymentId={paymentId} />
}
