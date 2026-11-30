# F20 — Checkout, Simulated Payments, Fulfillment, History & Invoices Handoff

Status: implemented against the F19 billing domain. Type, lint, format, unit, and production-build checks pass. Comprehensive browser/device QA and real download verification remain F26. All payment operations are local simulations; no Midtrans request, payment token, checkout session, credential collection, or real charge exists.

## Routes

| Route                                   | Component                  | Notes                                                                        |
| --------------------------------------- | -------------------------- | ---------------------------------------------------------------------------- |
| `/settings/billing`                     | F19 `BillingPage`          | Unchanged summary; now links to F20 history, invoice, and payment recovery.  |
| `/settings/billing/plans`               | F19 `PlanSelectionPage`    | Unchanged; writes the validated F19 intent.                                  |
| `/settings/billing/checkout`            | `checkout-page.tsx`        | Reads the account-scoped stored intent; no intent ID in the URL.             |
| `/settings/billing/payments/$paymentId` | `payment-page.tsx`         | Pending, activating, success, failed, expired, review, and not-found states. |
| `/settings/billing/history`             | `billing-history-page.tsx` | `page` search value, default 1, page size 5.                                 |
| `/settings/billing/invoices/$invoiceId` | `invoice-page.tsx`         | Immutable invoice snapshot and download.                                     |
| `/settings/billing/payment-method`      | redirect                   | Compatibility redirect to `/settings/billing`; updates use the F20 dialog.   |

Opening checkout never submits a payment. Opening a payment route reads the existing attempt and never creates a transaction. Opening an invoice grants nothing.

## FigCraft coverage

Inspected `design/figcraft/user.figcraft`, page `46460` (“10 · Plan & Billing”). Implemented the nine F20 Light/Dark pairs: `46961/65500`, `66097/66196`, `46999/65538`, `47016/65555`, `47041/65580`, `47072/65610`, `47099/65637`, `47332/65869`, `47353/65890`, plus shared components `46382`, `46425`, `46546`, `46557`, `46559`, `47158`, `47189`, `47201`. Copy, spacing, and Light/Dark treatment follow the inspected frames; no pixel-perfect claim is made.

Topbar copy was verified against the archive's visible characters, not node names. Subscription checkout uses `Back to plans`, extra usage checkout uses `Back to billing`, payment result pages (pending, activation, failed, expired, success) use the Settings topbar with `Back to projects` (`/app`) while their cards keep `Back to billing`, and Invoice Detail uses `Back to billing`. The inspected extra-usage topbar node is named `← Back to plans` but its visible text is `← Back to billing`; visible copy was followed. No arbitrary external return URL is used.

## Checkout intent and quote

- Reuses the F19 `CheckoutIntent` (`sessionStorage`, `specenter.checkout-intent.v1`) and validates account, purpose, target plan, interval, package, subscription revision, and eligibility through `createCheckoutIntent` again before creating a payment.
- `buildCheckoutQuote` (`src/features/billing/domain/checkout-quote.ts`) returns a single immutable `CheckoutQuote` per payment attempt: integer minor-unit `subtotal`, `tax`, `total` in USD, no floating-point arithmetic, `tax = $0.00`, `simulated: true`.
- `CheckoutQuoteSchema` re-validates persisted quotes: matching currency, `total = subtotal + tax`, and purpose/identity coherence (extra usage carries a package quantity and no subscription identity; subscription quotes carry a plan/interval and no package quantity).
- Demonstration values: Pro monthly `$19.00`; extra usage packages `$9.00` (50), `$16.00` (100), `$35.00` (250). Max monthly and all yearly subscriptions return `quote-unavailable` instead of inventing a price. The checkout page shows an explicit unavailable state.
- The order summary, provider amount, transaction amount, history amount, invoice amount, and downloaded document all derive from the same quote snapshot. Historical records are not recalculated from the catalog.
- Paid prices in the public F05 catalog remain unresolved; F19/F20 demo values are confined to the billing fixtures. Tax rules, annual pricing/discount, proration, refunds, final production currency, extra-usage expiration, and recurring mandates remain unresolved and are not invented.

## Mock payment provider

`src/services/mock/mock-payment-provider.ts` is a deterministic, in-process boundary:

- `createPayment` always creates a `pending` attempt with a stable transaction ID derived from the quote.
- `checkPaymentStatus` accepts configured outcomes: `confirm` (default), `pending`, `failed`, `expired`, `status-unavailable`.
- Confirmed, failed, and expired payments are terminal; a later pending/status result cannot overwrite them.
- No expiry timestamp is invented. Expiry occurs only through the configured deterministic `expired` outcome; there is no countdown or timer.
- No network call, token, credential, or provider SDK is used. The dormant Midtrans dependency remains untouched.

Service options (`createMockBillingService`) expose `paymentOutcome`, `fulfillmentOutcome`, and `paymentMethodOutcome` for tests only; ordinary UI has no scenario selector.

## Payment and fulfillment states

`PaymentStatus`: `pending | confirmed | failed | expired`.
`FulfillmentStatus`: `not-started | pending | applied | requires-review`.

- Checkout creates a pending payment and a pending `paid`-in-waiting transaction, but no entitlement.
- Confirmation creates the invoice, marks the transaction `paid`, and sets fulfillment to `pending`; entitlement is still untouched.
- Failed or expired attempts produce no invoice and no entitlement, and remain in history.
- The payment page automatically attempts fulfillment after a confirmed status check, then shows success only when fulfillment is `applied`. A confirmed payment left at `pending` after an activation failure or reload is shown as activating and can be retried.
- Activation persistence failure keeps the confirmed payment, the quote, the transaction, and the current subscription/usage. Retry calls fulfillment again without creating a payment.
- Confirmed-but-unapplied attempts (for example after reload) show the activation state and can be retried. Status-retrieval failure and activation failure report separate messages, and a confirmed payment is never downgraded.

## Fulfillment policy

`src/features/billing/domain/payment-fulfillment.ts` is the single shared boundary, called only by the billing service:

- Initial subscription and renewal: allowed only from `free`/`expired` and a matching intent subscription revision; sets the target plan, active status, interval, configured period, monthly grant, and resets monthly consumption. Renewal is only creatable by F19 for expired subscriptions.
- In-period upgrade: allowed only from an active paid subscription with a matching revision; preserves consumed monthly usage, raises the monthly grant to the target plan allowance, and clears scheduled changes. F20 cannot quote the only demo upgrade (Pro→Max) while Max pricing is unresolved, so the checkout shows the unavailable state; this policy is covered by domain tests rather than the browser flow.
- Extra usage: adds the exact quoted quantity to `extraGranted`, preserves `extraUsed`, monthly usage, plan, interval, and period; never resets usage.
- A revision conflict, lost extra-usage eligibility, missing quote/payment/transaction, or an invalid subscription state becomes `requires-review`; no entitlement is granted and the confirmed payment is retained. There is no refund or compensation policy.
- Already `applied` or `requires-review` payments return unchanged, so repeated checks, route remounts, reloads, and duplicate clicks cannot grant twice.
- Late results are terminal: a pending result never downgrades a confirmed/failed/expired attempt, and a failed/expired attempt cannot later confirm. No automatic reversal, refund, or compensation is implemented.

Concurrency: service methods re-read the persisted record before committing, so stale React Query data does not overwrite newer usage consumption or subscription changes. Revision checks prevent an old intent from replacing a newer subscription. Storage is not transactional; the last single-record write wins and the documented recovery path is the fulfillment retry, not distributed exactly-once semantics.

## Payment method update

`PaymentMethodUpdateDialog` shows the current non-sensitive metadata and a fixed replacement (`Visa ending in 1881`, expires `09/2029`). Success changes only `paymentMethod`; failure preserves the previous method and shows `Couldn't update payment method.` / `Your existing payment method was kept.` No card-entry field, wallet, charge, invoice, or subscription change exists.

## Transactions, history, and pagination

- Transactions remain in the canonical F19 record (`specenter.mock-account-subscriptions.v1`) and gained optional `paymentId`, `purpose`, and `fulfillmentStatus`.
- History uses the same transactions as the main billing summary, newest first by `occurredAt` with an ID tie-break; page size is **5**, documented in the component.
- Pagination clamps out-of-range pages; the route normalizes the `page` search value. Previous/Next are disabled at the boundaries.
- Desktop renders the approved five-column table (Date, Description, Amount, Status, Invoice); mobile renders stacked rows with the same information. Payment recovery is the Status link, so no extra column is added.
- Paid-but-unapplied rows display activation-pending text and link to the payment via the status label. Pending/failed/expired rows link to payment recovery; no invoice is fabricated.
- Empty history appears only for a genuinely empty collection; history retrieval failure is separate and preserves subscription state.

## Responsive and appearance

- Checkout: 920px maximum content width, 520px payment details + 372px order summary with a 28px gap at `lg` (≥1024px); stacked below that. Mobile uses the existing 52px topbar and Settings navigation, and submits the same quote/amount as desktop.
- Payment states: source-shaped 460px maximum cards, fluid on narrow screens; opening, leaving, or resizing does not alter the attempt.
- Invoice: 680px maximum document, fluid with wrapping billed-to text; download remains available at every width.
- History: approved five-column table at `md` (≥768px), stacked rows below, with Previous/Next at both sizes and `aria-label` on the pagination region.
- Light/Dark use the existing F02 theme tokens; no payment-specific theme store or state reset exists. Actual visual parity and theme-switch browser checks remain F26.

## Invoice snapshot and download

`DemoInvoice` captures ID, account, transaction, payment date, billed-to name/email at confirmation, quote description, amount, and `simulated: true`. Later profile edits or catalog changes do not rewrite it. Invoice IDs are stable (`invoice-<paymentId>`), so reopening does not create a new invoice. Pending, failed, expired, unknown, and cross-account invoices are unavailable.

Download uses a self-contained printable HTML document (`src/features/billing/export/demo-invoice-document.ts`) and the existing F17 browser download helper. The helper was moved to `src/lib/download-blob.ts` and reused by project export, so the invoice route does not pull `fflate`/ZIP code into checkout. Requirements:

- MIME `text/html;charset=utf-8`, filename `specenter-demo-invoice-<sanitized-id>.html`.
- Explicit `DEMO INVOICE — NO REAL PAYMENT` identification, escaped account/transaction text, no scripts, links, credentials, or fabricated legal issuer data.
- Object URL is revoked after the download click; printing is not triggered automatically.
- Unit tests verify content, escaping, filename, MIME, and URL revocation; a component test intercepts `URL.createObjectURL` and the anchor click. No real browser download was observed — F26 owns that verification.

## Integration

- Mutations update both the shared billing detail query and the history query; Billing, Plans, usage selectors, history pagination, and the billing summary observe the committed record without a reload.
- F18 account identity remains the owner; account deletion removes account-scoped billing storage per the existing F18 policy.
- Cross-account payment, fulfillment, invoice, and history reads are rejected or resolve as not found.
- Theme switching does not touch payment state; checkout reads the same stored intent.
- No AI usage is consumed by checkout, history, invoice viewing, invoice download, or payment-method updates.

## Verification

- `pnpm typecheck` — clean.
- `pnpm lint` — clean.
- `pnpm format:check` — clean.
- `pnpm test` — 41 files / 328 tests passed, including `tests/unit/payment-domain.test.ts` (23) and `tests/unit/payment-ui.test.tsx` (16).
- `pnpm build` — client, SSR, and Nitro build pass; the route tree contains checkout, history, payment, and invoice routes.
- Original FigCraft archives are unchanged. No payment SDK, provider request, database driver, or new state framework was added.

## Limitations and F26 browser cases

- Simulated payments and simulated fulfillment only; no production verification, recurring mandate, refunds, chargebacks, tax, proration, or final commercial pricing.
- Browser persistence only, no cross-tab synchronization; a tab with stale state is reconciled by the next service read but there is no storage event coordination.
- No background polling; status changes only when the user checks.
- No test asserts a real filesystem download or a real browser print preview.

F26 should verify in a browser: checkout navigation and repeated purchase clicks; pending recovery after refresh; status checking; activation recovery; Back to billing; visible allowance synchronization; payment-method dialog including failure; history pagination and page reconciliation; invoice navigation and actual file download; mobile checkout and mobile history; invoice text wrapping; Light/Dark switching across all result states; and keyboard/focus behavior.

## F21 read-model contract

Account identity, plan, subscription lifecycle, payment status, fulfillment status, transaction identity/amount, extra-usage purchase, and invoice ID are all present in the canonical billing record. A future Admin prototype can derive consistent fixtures from those fields. No admin route, admin authorization, or cross-account exposure exists in F20.

## Future backend boundary

Replaceable boundaries: create checkout payment, check payment status, resolve trusted payment result, apply entitlement, retrieve billing history, retrieve invoice, update payment method. The backend must independently own authenticated ownership, authoritative pricing, provider session creation, webhook verification, idempotent fulfillment, durable transactions, and auditability. No protocol or provider-specific contract is claimed here.
