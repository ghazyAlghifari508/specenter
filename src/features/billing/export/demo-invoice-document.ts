import { downloadBlob } from '@/lib/download-blob'
import { formatMoney } from '@/features/billing/domain/billing-catalog'
import type { CheckoutQuote, DemoInvoice } from '@/features/billing/domain/billing-schema'
import { formatBillingDate } from '@/features/billing/domain/subscription-policy'

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

export function demoInvoiceFilename(invoiceId: string): string {
  const safe = invoiceId
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)
  return `specenter-demo-invoice-${safe || 'unknown'}.html`
}

export function buildDemoInvoiceHtml(invoice: DemoInvoice, quote: CheckoutQuote | null): string {
  const amount = invoice.amount
    ? formatMoney(invoice.amount)
    : quote?.total
      ? formatMoney(quote.total)
      : 'Confirmed'
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Specenter Demo Invoice ${escapeHtml(invoice.id)}</title>
<style>
body{font-family:ui-sans-serif,system-ui,sans-serif;color:#161616;background:#f1f0ee;margin:0;padding:32px}
main{max-width:680px;margin:0 auto;background:#fff;border:1px solid #d8d6d3;border-radius:12px;padding:32px}
h1{font-size:24px;margin:0}
.demo{margin-top:8px;color:#c62828;font-size:12px;letter-spacing:.08em;text-transform:uppercase}
hr{border:0;border-top:1px solid #e4e2df;margin:24px 0}
dl{display:grid;grid-template-columns:180px 1fr;gap:16px 24px;margin:0;font-size:14px}
dt{color:#5c5c5c}dd{margin:0;font-weight:500}
footer{margin-top:32px;font-size:12px;color:#8a8a8a}
@media print{body{background:#fff;padding:0}main{border:0}}
</style>
</head>
<body>
<main>
<h1>Invoice</h1>
<p class="demo">DEMO INVOICE — NO REAL PAYMENT</p>
<p>${escapeHtml(invoice.id)}</p>
<hr>
<dl>
<dt>Payment date</dt><dd>${escapeHtml(formatBillingDate(invoice.paymentDate) ?? invoice.paymentDate)}</dd>
<dt>Payment status</dt><dd>Paid (simulated)</dd>
<dt>Billed to</dt><dd>${escapeHtml(invoice.billedToName)}<br>${escapeHtml(invoice.billedToEmail)}</dd>
<dt>Description</dt><dd>${escapeHtml(invoice.description)}</dd>
<dt>Total paid</dt><dd>${escapeHtml(amount)}</dd>
</dl>
<footer>Specenter prototype invoice. No real financial transaction occurred. No tax registration or payment credential is represented.</footer>
</main>
</body>
</html>
`
}

export function downloadDemoInvoiceHtml(invoice: DemoInvoice, quote: CheckoutQuote | null): void {
  const blob = new Blob([buildDemoInvoiceHtml(invoice, quote)], {
    type: 'text/html;charset=utf-8',
  })
  downloadBlob(blob, demoInvoiceFilename(invoice.id))
}
