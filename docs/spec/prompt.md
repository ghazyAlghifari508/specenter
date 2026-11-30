# F20 — Checkout, Simulated Payment Lifecycle, Subscription Activation, Extra Usage Activation, Payment Methods, Billing History & Invoice Details

## 1. Objective

Implement Specenter's complete frontend checkout and payment-management experience based on the latest approved FigCraft designs.

Continue directly from F19's canonical billing domain, subscription-management functionality, extra usage selection, and validated checkout-intent boundary.

Implement:

- Subscription checkout.
- Upgrade checkout.
- Subscription renewal checkout.
- One-time Extra Usage checkout.
- Actual order-summary calculations.
- Hosted checkout presentation.
- Deterministic mock payment provider.
- Payment pending.
- Payment confirmation.
- Pending entitlement activation.
- Subscription activation.
- Extra usage activation.
- Payment unsuccessful.
- Payment expired.
- Payment-status checking.
- Safe payment retry.
- Duplicate payment-event protection.
- Duplicate entitlement-grant protection.
- Payment Method update simulation.
- Canonical Billing History.
- Transaction pagination.
- Invoice availability.
- Invoice Detail.
- Actual downloadable prototype invoice documents.
- Account-scoped persistence.
- Integration with existing F19 billing and usage selectors.
- Desktop, Tablet, Mobile, Light, and Dark appearances.

This task completes the user-facing frontend implementation roadmap.

All payment-provider operations remain simulated.

No real payment, charge, subscription mandate, bank transfer, payment token, external checkout session, or financial transaction may be created.

Do not collect actual payment credentials.

Do not implement production Midtrans integration during F20.

## 2. Inspect existing implementation

Before modifying anything, inspect the actual working directory and completed implementation handoffs.

Read:

```text
design/figcraft/public.figcraft
design/figcraft/user.figcraft

docs/frontend/figcraft-manifest.json
docs/frontend/design-system.md
docs/frontend/F02-handoff.md
docs/frontend/F05-handoff.md
docs/frontend/F09-handoff.md
docs/frontend/F17-handoff.md
docs/frontend/F18-handoff.md
docs/frontend/F19-handoff.md

docs/architecture/architecture.md
docs/architecture/dependency-baseline.md
docs/architecture/implementation-boundaries.md

docs/spec/DESIGN.md

src/routes/
src/components/
src/features/
src/services/
src/schemas/
src/stores/
src/lib/

package.json
pnpm-lock.yaml
```

Resolve actual repository paths where they differ from these suggestions.

Identify:

- Existing account identity and mock authentication.
- Shared F05 commercial catalog.
- F18 Settings Shell.
- Canonical F19 billing service.
- Subscription lifecycle.
- Monthly and extra usage records.
- Extra usage eligibility.
- Checkout-intent schema.
- Actual prototype pricing fixtures.
- Existing payment-method metadata.
- Existing transaction read model.
- Existing subscription revision handling.
- Existing usage revision handling.
- Browser persistence architecture.
- F17 browser download utilities.
- Existing loading, dialog, toast, and error primitives.
- Existing insufficient-usage recovery navigation.

Do not recreate authentication, billing, account settings, or previous planning workspaces.

Do not introduce a competing payment-specific account collection or independent transaction database.

If an essential prerequisite is missing, implement only the smallest compatible extension required by F20.

Preserve unrelated working-directory changes and original FigCraft archives.

## 3. Authoritative FigCraft references

Primary source:

```text
design/figcraft/user.figcraft

10 · Plan & Billing
Page ID: 46460
```

F20 owns the following nine Light and nine Dark frames.

| Frame | Light ID | Dark ID | Reference dimensions |
|---|---:|---:|---|
| Order Review & Payment Method | 46961 | 65500 | 1440 × 900 |
| Extra Usage Checkout | 66097 | 66196 | 1440 × 900 |
| Payment Pending | 46999 | 65538 | 1440 × 900 |
| Payment Successful | 47016 | 65555 | 1440 × 900 |
| Activation, Failed & Expired States | 47041 | 65580 | 1120 × 286 |
| Invoice Detail | 47072 | 65610 | 1440 × 900 |
| Billing History States | 47099 | 65637 | 820 × 380 |
| Mobile Checkout | 47332 | 65869 | 390 × 844 |
| Mobile Billing History | 47353 | 65890 | 390 × 844 |

Additional shared references:

```text
46382 — Plan & Billing Components (P17)
46425 — Payment Method Row
46546 — Payment Method Section
46557 — Billing History
46559 — Billing History Table

47158 — Billing Unavailable & Errors
47189 — Billing History Failure
47201 — Payment Method Update Failure

46461 — Free Plan
46505 — Active Paid Subscription
46584 — Subscription Ending
46640 — Expired Subscription
```

Public pricing source:

```text
design/figcraft/public.figcraft

03 · Pricing
Page ID: 763

7702 — Pricing Placeholder Notes / Light
31305 — Pricing Placeholder Notes / Dark
```

Inspect actual node hierarchy, visible characters, component overrides, spacing, typography, fills, borders, responsive geometry, and Dark counterparts.

If a newer owner-approved source exists, resolve its equivalent references.

Do not infer final copy from layer names.

Do not implement interaction-reference sheets as independent product routes.

## 4. Commercial rules and unresolved configuration

Preserve F19's confirmed hybrid subscription model.

Confirmed:

- Free, Pro, and Max.
- Monthly AI allowance.
- Monthly allowance resets without rollover.
- Optional one-time extra usage for eligible active Pro and Max subscribers.
- Monthly allowance consumed before extra usage.
- Extra usage purchase does not change the subscription plan.
- Manual editing, exports, and manual task management do not consume AI usage.
- No automatic top-up.
- No pay-as-you-go.

The actual public pricing notes identify commercial values as provisional.

Do not silently finalize:

- Subscription prices.
- Monthly allowance quantities.
- Extra usage package prices or quantities.
- Production currency.
- Annual subscription pricing.
- Annual discount.
- Tax calculation.
- Proration.
- Refund eligibility.
- Extra usage expiration.
- Extra usage treatment after subscription expiry.
- Recurring payment methods.
- Production payment-provider configuration.

### Demonstration values

The source includes:

- Pro monthly subscription: $19.00.
- Pro monthly AI allowance: 100.
- 100 extra AI usage: $16.00.
- Applicable tax: $0.00.
- Visa ending in 4242.
- Illustrative November and December 2026 dates.

These are prototype fixtures only.

Reuse the existing F19 demonstration catalog.

Do not introduce separate contradictory checkout prices.

Do not replace unresolved public commercial values with demonstration values.

Use a concise visible prototype indication wherever a checkout or invoice could otherwise be mistaken for a real financial transaction.

## 5. Technology constraints

Continue using the existing installed stack:

- TanStack Start.
- TanStack Router.
- React and TypeScript.
- Tailwind CSS v4.
- Base UI.
- Lucide React.
- TanStack Query.
- Zod.
- Existing Geist fonts.
- Existing appearance mechanism.
- Existing Vitest, Oxlint, and Oxfmt tooling.

Use Context7 for applicable installed-version APIs.

Verify relevant behavior against official documentation and installed package definitions.

Do not install a payment SDK for this task.

The existing dormant Midtrans dependency must remain unused by frontend checkout components.

Do not instantiate real Midtrans clients, Snap sessions, payment URLs, webhook endpoints, or merchant credentials.

Use the existing F17 browser download utilities where suitable.

---

# Part A — Routes and Shared Checkout Layout

## 6. Route integration

Reuse the existing authenticated route architecture.

Illustrative destinations:

```text
/settings/billing
/settings/billing/plans
/settings/billing/checkout/$intentId
/settings/billing/payments/$paymentId
/settings/billing/history
/settings/billing/invoices/$invoiceId
```

Adapt to actual repository conventions.

The route identifiers must resolve actual account-owned prototype records.

Do not use arbitrary query parameters as payment confirmation.

Do not allow a route such as `?status=success` to directly activate a subscription or grant extra usage.

Opening a checkout route must not automatically submit a payment.

Opening a payment-result route must not create another transaction.

Opening an invoice route must not grant any entitlement.

Handle missing, invalid, expired, and wrong-account identifiers safely.

Preserve the current account identity through every step.

## 7. Checkout topbar and page composition

Use:

```text
46962 — Subscription Checkout Topbar
46967 — Checkout Wrap
46969 — Two Columns

66100 — Extra Usage Checkout Back Action
66103 — Extra Usage Checkout Wrap
66105 — Two Columns
```

Desktop reference:

- Topbar height: 52px.
- Main content width: 920px.
- Payment Details width: 520px.
- Order Summary width: 372px.
- Approximate column gap: 28px.

Use natural content height and fluid maximum widths.

Do not use the persistent 240px Settings sidebar on Desktop Checkout.

Approved topbar destinations:

Subscription checkout:

"Back to plans"

Extra usage checkout:

"Back to billing"

Follow the actual visible source copy, not inherited layer names.

Preserve validated internal return destinations.

Do not use arbitrary externally supplied return URLs.

Use the existing Settings navigation on Mobile as established by the responsive reference.

## 8. Checkout-intent validation

Consume the actual F19 checkout intent.

Validate:

- Intent identity.
- Account identity.
- Purchase purpose.
- Current subscription context.
- Target plan, if applicable.
- Billing interval, if applicable.
- Extra usage package, if applicable.
- Demonstration quote availability.
- Applicable eligibility.
- Intent lifecycle.
- Existing associated payment attempts.

Supported purposes:

```ts
type CheckoutPurpose =
  | 'subscribe'
  | 'upgrade'
  | 'renew'
  | 'extra-usage'
```

Do not establish another incompatible intent model.

Do not create an intent from arbitrary browser-supplied payment amounts.

If the selected plan or package is no longer valid, preserve the user's selection where recoverable and provide the appropriate route back to F19.

Do not silently substitute a different plan or package.

---

# Part B — Order Review and Quote Ownership

## 9. Canonical demonstration quote

Use one immutable quote snapshot for each applicable checkout attempt.

Illustrative structure:

```ts
type DemoMoney = {
  currency: string
  minorUnits: number
}

type DemoCheckoutQuote = {
  id: string
  intentId: string
  accountId: string
  purpose: CheckoutPurpose
  description: string

  subtotal: DemoMoney
  tax: DemoMoney
  total: DemoMoney

  targetPlanId?: 'pro' | 'max'
  billingInterval?: 'monthly' | 'yearly'
  extraUsageQuantity?: number

  createdAt: string
  simulated: true
}
```

Adapt to the actual F19 contract.

Use integer minor units for monetary arithmetic.

Validate:

- Non-negative supported values.
- Matching currency across monetary fields.
- Coherent subtotal, tax, and total.
- Correct plan or package identity.
- Correct account and intent association.

For the ordinary demo quote:

```text
Total = Subtotal + Applicable tax
```

Do not invent actual production tax rules.

A demo tax value of zero does not establish tax exemption.

If a numerical quote is unresolved, do not invent an amount to enable checkout.

Provide an honest unavailable-quote recovery state.

## 10. Quote consistency

The following must agree:

- Selected plan or extra usage package.
- Order Summary.
- Amount submitted to the mock provider.
- Confirmed transaction amount.
- Billing History.
- Invoice Detail.
- Downloaded invoice.

Do not calculate the historical invoice using the current catalog price.

Do not recalculate an already confirmed payment because a catalog fixture later changes.

Changing the selection requires a new validated quote or appropriate new checkout intent.

Do not mutate an existing confirmed transaction snapshot.

---

# Part C — Subscription Checkout

## 11. Payment Details

Use:

```text
46970 — Payment Details
46973 — Hosted Option
46976 — Billing Info
```

Approved heading:

"Payment details"

Approved payment option:

"Hosted checkout"

"Selected"

Approved identity section:

"Billing account"

The source describes payment being completed through a hosted payment provider.

Retain that intended product architecture.

For the current frontend implementation, make the simulated nature clear.

Do not falsely state that a real secure provider session has been established.

Display the actual current mock account's name and email.

Do not hardcode Alex Morgan.

Do not make the billing identity editable through checkout unless an existing approved account contract already supports it.

Do not introduce a separate billing-profile database.

## 12. Payment credential exclusions

The approved design does not contain a card-entry form.

Do not add:

- Card number input.
- CVV input.
- Real expiry-date entry.
- Banking credentials.
- Payment PIN.
- OTP.
- E-wallet credentials.
- Real QR payment codes.
- Virtual account payment numbers.
- Payment authentication secrets.

Do not request actual financial information.

The simulated hosted checkout must operate without real payment credentials.

Do not generate realistic executable payment instructions.

## 13. Subscription Order Summary

Use:

```text
46979 — Order Summary
46981 — Selected Plan
46984 — Billing Period
46987 — Plan Price
46990 — Applicable Tax
46994 — Total
46997 — Primary Action
```

Approved sample composition:

```text
Order summary

Selected plan
Pro plan (Monthly)

Billing period
Monthly subscription

Plan price
100 AI usage / mo — $19.00

Applicable tax
$0.00

──────────────────────────────

Total due              $19.00

Subscribe
```

Derive all values from the actual validated intent and demonstration quote.

Do not hardcode Pro.

Do not silently convert a yearly intent into a monthly purchase.

If a yearly quote is not configured, show the appropriate unavailable state rather than multiplying the sample monthly price and treating that as an approved annual offer.

Preserve the source button label Subscribe for an initial subscription.

For upgrade and renewal, use minimal contextual wording where needed, such as Confirm upgrade or Renew subscription.

The source does not contain dedicated complete upgrade and renewal checkout artboards.

Reuse the same composition rather than inventing new payment-page designs.

## 14. Subscription checkout submission

Before submitting:

1. Resolve current account.
2. Resolve the actual checkout intent.
3. Validate the selected paid plan.
4. Validate applicable billing interval.
5. Validate the immutable demonstration quote.
6. Revalidate subscription context.
7. Resolve conflicting active payment attempts.
8. Prevent duplicate submission.
9. Invoke the deterministic mock hosted-payment provider.

Submitting checkout must not immediately activate a subscription.

Do not grant a monthly allowance.

Do not reset current usage.

Do not cancel the previous subscription.

Do not create a successful Paid transaction prematurely.

---

# Part D — Extra Usage Checkout

## 15. Extra Usage order review

Use:

```text
66097 — Extra Usage Checkout / Light
66196 — Dark counterpart

66106 — Payment Details
66115 — Order Summary
66117 — Extra Usage Package Row
66120 — Purchase Type Row
66123 — Subtotal Row
66126 — Applicable Tax Row
66130 — Total
66133 — Complete Purchase Action
```

Approved sample:

```text
Order summary

Extra usage package
100 AI usage

Purchase type
One-time purchase

Subtotal
$16.00

Applicable tax
$0.00

──────────────────────────────

Total due       $16.00 (One-time)

Complete purchase
```

Use the actual package selected in F19.

Support the existing demonstration package inventory without creating new commercial offers.

Do not hardcode the 100-usage package.

Do not show a subscription billing interval for a one-time purchase.

Do not imply that extra usage automatically renews.

Do not add an auto-recharge option.

## 16. Extra usage eligibility

Revalidate the F19 eligibility selector before submitting.

The account must have the applicable simulated paid entitlement.

Do not allow Free or expired subscriptions to create an ordinary eligible extra usage purchase.

Do not rely only on F19 hiding the Add usage button.

The checkout page must perform its own domain validation.

If eligibility changes after intent creation:

- Preserve the existing valid account state.
- Do not silently activate a paid subscription.
- Do not create an incompatible successful purchase.
- Provide an appropriate return-to-billing recovery path.

If a mock payment is already confirmed before eligibility changes, retain the payment record and mark fulfillment as requiring reconciliation.

Do not discard a confirmed payment record or automatically grant an incompatible entitlement.

The production policy for this situation remains unresolved.

## 17. Extra usage activation invariants

A successful extra usage fulfillment may update:

- Extra usage grant.
- Extra usage balance revision.
- Associated transaction.
- Associated activation record.
- Appropriate invoice availability.

It must not modify:

- Current subscription plan.
- Subscription billing interval.
- Subscription period.
- Monthly allowance reset date.
- Monthly amount already consumed.
- Existing unrelated transaction history.

Extra usage is additive within the existing F19 balance model.

Example:

```text
Before:
Monthly remaining: 0
Extra remaining: 40

Confirmed demo purchase:
100 AI usage

After successful activation:
Monthly remaining: 0
Extra remaining: 140
```

This example is a prototype calculation, not an approved commercial package price.

Do not increase the extra balance before successful fulfillment.

---

# Part E — Mock Payment Domain

## 18. Payment state versus fulfillment state

Use separate validated state representations.

Illustrative direction:

```ts
type PaymentStatus =
  | 'pending'
  | 'confirmed'
  | 'failed'
  | 'expired'

type FulfillmentStatus =
  | 'not-started'
  | 'pending'
  | 'applied'
  | 'requires-review'
```

Payment status represents the simulated provider outcome.

Fulfillment status represents whether the associated plan or usage entitlement was applied.

Do not collapse both into a single `success: boolean`.

A confirmed payment can exist while activation is still pending.

A failed or expired payment cannot grant an entitlement.

An applied fulfillment must not be applied again.

## 19. Payment record

Extend the existing F19 transaction model rather than introducing a competing financial store.

An illustrative domain record:

```ts
type MockPayment = {
  id: string
  accountId: string
  intentId: string
  quoteId: string
  purpose: CheckoutPurpose

  status: PaymentStatus
  fulfillmentStatus: FulfillmentStatus

  createdAt: string
  expiresAt?: string
  confirmedAt?: string
  fulfilledAt?: string

  transactionId: string
  invoiceId?: string

  revision: string
  simulated: true
}
```

Use actual repository naming and data conventions.

Do not define final production payment tables.

Do not store real payment tokens or credentials.

The canonical transaction record and payment attempt must have an explicit stable relationship.

## 20. Mock provider boundary

Use a typed provider interface compatible with the existing deterministic mock service architecture.

Conceptually:

```ts
interface MockPaymentProvider {
  createPayment(
    request: MockPaymentRequest
  ): Promise<MockPaymentResult>

  checkPaymentStatus(
    paymentId: string
  ): Promise<MockPaymentResult>
}
```

Adapt to actual existing conventions.

Support controlled scenarios for:

- Pending payment.
- Confirmed payment.
- Failed payment.
- Expired payment.
- Payment-status retrieval failure.
- Confirmed payment with delayed activation.
- Activation persistence failure.

Do not use random success rates.

Do not mark payments successful solely because an arbitrary UI timer elapsed.

An explicitly configured deterministic mock scenario may transition from pending to confirmed when checked.

The transition must occur through the actual mock service boundary.

Do not expose unrelated developer scenario selectors in the ordinary application UI.

Make the normal demonstration path usable without contacting external services.

## 21. State transition rules

Implement the following conceptual flow:

```text
Validated checkout intent
          |
          v
Payment attempt created
          |
          v
        Pending
       /   |    \
      /    |     \
 Failed  Expired  Confirmed
                    |
                    v
             Fulfillment pending
                    |
                    v
             Fulfillment applied
```

Invalid transitions must be rejected or reconciled explicitly.

Examples:

- Failed payment cannot become active entitlement through navigation.
- Expired payment cannot be retried by reusing a completed invalid session.
- Confirmed payment cannot become an ordinary new unpaid checkout.
- Applied fulfillment cannot grant the same allowance twice.
- A delayed pending result must not overwrite an already confirmed result.

Keep genuine reconciliation cases separate from ordinary successful transitions.

Do not claim that these prototype transition rules implement complete production payment-provider semantics.

---

# Part F — Payment Pending, Confirmation and Recovery

## 22. Payment Pending page

Use:

```text
46999 — Payment Pending
65538 — Dark counterpart

47007 — Main
47008 — Pending Card
47009 — Payment pending
47010 — Supporting copy
47013 — Check payment status
47015 — Back to billing
```

Reference card: 460 × 185px.

Approved subscription example:

```text
Payment pending

We're waiting for payment confirmation from the
provider. Your subscription will activate once
confirmed.

Check payment status
Back to billing
```

Adapt the wording to the current simulated purchase purpose.

For extra usage, describe the pending purchase rather than subscription activation.

Preserve the source compact centered composition.

Use the existing 52px topbar with Back to projects.

Do not render unrelated marketing content or a generic payment dashboard.

The page must resolve the actual existing payment attempt.

Do not create another payment when this page reloads.

## 23. Check payment status

The button invokes the actual mock status service.

Requirements:

- Target the correct payment ID.
- Resolve the correct account.
- Prevent overlapping status requests.
- Preserve the actual purchase context.
- Reflect real pending operation state.
- Reject obsolete results.
- Update canonical transaction status when an applicable result is accepted.

If the provider result remains pending, keep Payment pending visible.

Do not show success merely because the status check completed.

If status retrieval fails, preserve the current known payment state.

Do not convert an unavailable status into failed payment.

Use the existing compact retry feedback.

Do not implement indefinite automatic polling or real network subscriptions.

## 24. Pending activation

Use:

```text
47044 — Pending Activation
47046 — Activating your subscription
47047 — Activation explanation
47050 — Check status
47052 — Back to billing
```

Approved copy:

```text
Activating your subscription

Payment was received. Your subscription
is being activated.

Check status
Back to billing
```

This state requires actual accepted simulated payment confirmation.

Do not show it while the payment itself is still pending.

Do not show Your plan is active before entitlement persistence succeeds.

For extra usage, adapt minimally:

```text
Adding your extra usage

Your simulated payment was confirmed.
Your extra usage is being added.
```

The source does not supply a separate extra usage activation artboard.

Reuse the same component and layout.

## 25. Activation failure recovery

A confirmed simulated payment may exist even if local entitlement persistence fails.

Preserve:

- Confirmed payment record.
- Original immutable quote.
- Actual transaction identity.
- Existing current subscription.
- Existing usage balances.
- Recoverable activation state.

Retry the fulfillment operation rather than creating another payment.

Do not tell the user to purchase again merely because activation failed.

Do not mark a confirmed payment as failed solely because entitlement persistence failed.

If safe reconciliation is not currently possible, show a minimal truthful unresolved-activation state.

Do not fake successful fulfillment.

## 26. Payment unsuccessful

Use:

```text
47053 — Payment Failed
47055 — Payment unsuccessful
47056 — Supporting copy
47059 — Try again
47061 — Back to billing
```

Approved subscription copy:

"Your payment couldn't be completed. Your selected plan has been preserved."

For extra usage, reference the selected package.

On failure:

- Preserve selected intent.
- Preserve existing plan.
- Preserve existing monthly usage.
- Preserve extra usage.
- Preserve unrelated history.
- Record the actual failed mock attempt where supported.

Do not generate an invoice for a failed payment.

Do not grant entitlement.

Try again must prepare an appropriate new simulated payment attempt after revalidating current eligibility and quote configuration.

Preserve the old failed attempt as historical data.

## 27. Payment expired

Use:

```text
47062 — Payment Expired
47064 — Payment expired
47065 — Expiration explanation
47068 — Try again
47070 — Back to billing
```

Approved copy:

"This payment session expired before confirmation. Start a new payment request."

Use actual deterministic fixture expiry information.

Do not invent a production session timeout.

Do not add an unsupported countdown timer merely to make the payment experience feel urgent.

An expired attempt remains historically identifiable.

Try again creates a new appropriate attempt rather than changing the old expired attempt back to pending.

Do not grant usage from an expired attempt.

If a conflicting late confirmed mock result is received, preserve the discrepancy for reconciliation rather than applying the same purchase twice or pretending the confirmation never occurred.

## 28. Leaving checkout and payment pages

Back to plans, Back to billing, and Back to projects must use actual internal navigation.

Leaving a pending payment page does not mean the payment failed.

Do not automatically cancel or delete an existing pending attempt when the user navigates elsewhere.

The user must be able to recover an applicable existing payment through Billing History or the established payment-status navigation.

Do not auto-submit a second payment when returning to an existing checkout intent.

---

# Part G — Entitlement Fulfillment

## 29. Canonical fulfillment boundary

Implement one shared fulfillment service using F19's canonical account-scoped billing model.

Conceptual operation:

```ts
fulfillConfirmedMockPayment(paymentId)
```

Before fulfillment:

1. Resolve the current payment.
2. Validate account ownership.
3. Confirm accepted mock payment status.
4. Resolve the immutable associated quote.
5. Resolve the intended purchase purpose.
6. Validate current applicable subscription context.
7. Check whether this payment was already fulfilled.
8. Prepare a coherent next billing state.
9. Commit through the existing persistence boundary.
10. Update shared account and billing read models.

Do not implement separate fulfillment logic inside the Success page, Billing page, and Payment Pending page.

The UI must observe committed state rather than directly grant entitlements.

## 30. Subscription activation

For a valid confirmed subscription payment:

- Apply the actual target plan.
- Establish applicable simulated subscription status.
- Establish the correct billing interval.
- Establish configured demonstration period boundaries.
- Apply the corresponding demonstration monthly allowance according to the existing prototype policy.
- Preserve stable account identity.
- Preserve all planning projects.
- Preserve valid existing historical transactions.
- Preserve appropriate existing extra usage metadata.

Do not automatically finalize unapproved commercial rules.

Do not invent proration.

Do not silently discard existing consumed usage during an in-period upgrade.

For initial subscription or renewal, use the explicitly configured simulated grant and period boundary.

For in-period upgrades, use an explicitly documented deterministic fixture policy consistent with F19.

If no safe approved prototype policy exists for the relevant upgrade allowance calculation, preserve the confirmed payment and expose pending fulfillment rather than inventing a final commercial rule.

Do not repeatedly grant a new allowance during refresh or repeated status checks.

## 31. Extra usage activation

For a valid confirmed extra usage payment:

- Resolve the exact purchased quantity from the immutable quote.
- Add that quantity to the existing eligible extra usage grant.
- Preserve previously consumed extra usage.
- Preserve monthly usage.
- Preserve subscription plan and interval.
- Preserve subscription period dates.
- Record the corresponding fulfillment identity.

Do not determine extra usage expiration or post-cancellation forfeiture.

Do not treat purchasing extra usage as subscription renewal.

Do not reset monthly usage to zero.

## 32. Idempotency and duplicate protection

Repeated status checks, reloads, duplicate mock events, and retry operations must not apply the same confirmed purchase more than once.

Use a stable payment or fulfillment identity.

Conceptual behavior:

```text
Payment P-001 confirmed
    → Apply 100 extra usage
    → Record fulfillment P-001

Payment P-001 checked again
    → Already fulfilled
    → No additional usage
```

Protect against:

- Repeated clicks.
- Route remount.
- Page refresh.
- Duplicate mock provider results.
- Out-of-order responses.
- Concurrent local activation requests.
- Stale account state.
- Reopening a successful payment page.

Use the smallest coherent transaction mechanism supported by the existing local persistence architecture.

Where the current storage boundary cannot guarantee atomic multi-record commits, implement a recoverable application marker or coherent snapshot mechanism.

Do not claim distributed exactly-once processing or production financial correctness.

Document actual persistence limitations.

## 33. Concurrent billing changes

A user may cancel, resume, or schedule a plan change while a simulated payment remains pending.

Do not blindly overwrite the newer subscription state with an old checkout snapshot.

Distinguish:

- Quote identity.
- Payment identity.
- Current subscription revision.
- Current usage revision.
- Actual intended fulfillment.

An unrelated usage consumption operation must not be erased by an incoming entitlement update.

A conflicting subscription change must be reviewed or reconciled according to the documented mock policy.

Do not silently discard confirmed payment data.

Do not invent production compensation, refunds, or reversals.

---

# Part H — Payment Successful

## 34. Subscription success page

Use:

```text
47016 — Payment Successful
65555 — Dark counterpart

47025 — Success Card
47026 — Your plan is active
47027 — Selected Plan
47030 — Subscription Period
47033 — Amount Paid
47038 — View invoice
47040 — Back to billing
```

Reference card: 460 × 232px.

Approved source composition:

```text
Your plan is active

Selected plan           Pro

Subscription period     Nov 15 – Dec 15, 2026

Amount paid             Confirmed

View invoice
Back to billing
```

Use actual current activated plan and immutable transaction metadata.

The source uses Confirmed as the Amount paid value.

When a valid numerical demonstration amount is available, display the actual recorded amount rather than the current catalog price.

When the historical amount is genuinely unavailable, retain an honest confirmation or unavailable-value treatment.

Do not invent a numerical amount.

The page must not appear merely because payment status is confirmed.

Fulfillment must have succeeded.

Use explicit simulated-payment context.

## 35. Extra usage success page

The source does not include a separate complete success artboard for extra usage.

Reuse the subscription success card with the smallest necessary contextual adaptation.

Recommended copy:

```text
Extra usage added

Package                 100 AI usage

Purchase type           One-time purchase

Amount paid             [Confirmed demo amount]

View invoice
Back to billing
```

Use the actual purchased package.

Do not display Your plan is active for an extra usage purchase.

Do not show a new subscription period.

Do not imply the plan was upgraded.

Do not add celebration animations, promotional offers, or unrelated subscription upsells.

## 36. Success navigation

View invoice resolves the actual applicable invoice record.

Back to billing returns to the actual F19 Billing page.

The Billing page must reflect:

- Activated plan, if applicable.
- Updated allowance, if applicable.
- Updated extra usage balance, if applicable.
- Actual transaction status.
- Invoice availability.

Do not require a full browser reload to observe the accepted committed billing update.

Do not automatically retry a previously rejected AI operation after payment activation.

Preserve the originating workspace return context where applicable.

---

# Part I — Payment Method Update

## 37. Existing Payment Method row

Reuse:

```text
46425 — Payment Method Row
46546 — Payment Method Section
46548 — Payment Method Instance
```

Approved example:

```text
VISA

Visa ending in 4242
Expires 08/2028

Update
```

Use actual non-sensitive mock metadata.

Do not hardcode this card for every account.

The source does not establish a complete payment-method-update dialog.

Implement the smallest source-consistent simulated update experience.

## 38. Safe prototype update policy

The Update action may open a compact dialog containing predefined non-sensitive demonstration payment-method metadata.

Use the existing mock provider to return a controlled replacement result.

Do not request user-entered card details.

Do not collect actual financial credentials.

Do not open an external payment-provider website.

Do not generate a real payment method or payment mandate.

Preserve the existing method until the simulated update succeeds.

A successful mock update changes only applicable payment-method metadata.

It must not:

- Change the subscription plan.
- Charge the account.
- Grant extra usage.
- Reset monthly allowance.
- Create a successful subscription payment.
- Create a fake invoice.

Do not introduce a full payment-method wallet or unsupported management features.

## 39. Update failure

Use:

```text
47195–47205 — Relevant Billing Error Reference Region
47201 — Couldn't update payment method
```

Approved supporting concept:

"Your existing payment method was kept."

On failure:

- Preserve previous valid payment-method metadata.
- Preserve subscription.
- Preserve allowance and extra usage.
- Preserve transaction history.
- Restore appropriate retry behavior.

Show successful feedback only after the intended mock update is committed.

Do not claim the real card has been updated.

---

# Part J — Canonical Billing History

## 40. Transaction read model

Extend the actual F19 transaction representation.

A suitable conceptual model:

```ts
type BillingTransaction = {
  id: string
  accountId: string
  paymentId: string
  purpose: CheckoutPurpose

  description: string

  amount: DemoMoney | null

  paymentStatus: PaymentStatus
  fulfillmentStatus: FulfillmentStatus

  createdAt: string
  confirmedAt?: string

  invoiceId?: string
  simulated: true
}
```

Adapt to the existing model.

Do not maintain separate writable arrays for:

```text
billingHistory[]
paymentHistory[]
invoiceHistory[]
```

if those arrays can represent conflicting versions of the same transaction.

Use one canonical transaction identity and derived read models.

Historical transaction details must remain stable when the current subscription changes.

## 41. Billing History table

Use:

```text
46557 — Billing History
46559 — Desktop Table

47099 — Billing History States
47101 — Billing History Region
47103 — Table
47104 — Table Header
```

Approved columns:

```text
Date | Description | Amount | Status | Invoice
```

Preserve the source compact table composition.

Derive rows from actual current account-owned transaction records.

Distinguish:

- Subscription purchase.
- Upgrade.
- Renewal.
- Extra usage purchase.
- Pending payment.
- Failed payment.
- Expired payment.

Use actual stored amounts.

Do not replace unknown historical amounts with invented prices.

The source sometimes displays Paid invoice in the Amount column.

Interpret this as illustrative unavailable numerical metadata.

Use an appropriate neutral unavailable amount value or recorded actual demo amount.

Do not display a textual payment status as a fabricated monetary value.

## 42. Payment status presentation

Display meaningful status labels derived from actual payment state.

Examples:

- Pending.
- Paid.
- Failed.
- Expired.

Where payment is confirmed but entitlement activation is pending, preserve the distinction.

A payment can be Paid while activation remains pending.

Use minimal supporting activation information where relevant.

Do not imply that the user's subscription or extra usage is active solely because a transaction is Paid.

Pending or failed transaction actions must not fabricate invoices.

Where payment status recovery is applicable, provide navigation to the actual existing payment attempt.

## 43. Pagination

Use:

```text
47122 — Pagination
47123 — Showing 1–2 of 12 transactions
47125 — Previous
47127 — Next
```

Implement actual deterministic pagination.

Requirements:

- Stable ordering, normally newest first.
- Correct account filtering.
- Actual total transaction count.
- Valid page range.
- Previous disabled on the first page.
- Next disabled on the final page.
- Correct page reconciliation after transaction changes.

Do not hardcode twelve transactions.

The artboard displays two representative rows, not a mandated two-row page size.

Use a reasonable page-size configuration consistent with the existing Billing layout.

Document the chosen page size.

Do not add unapproved transaction search or filtering features solely because other payment dashboards contain them.

## 44. Main Billing and full history

The F19 Billing page uses a summary table.

F20 must complete the shared history capability.

Use the same canonical transactions for:

- Main Billing summary.
- Full history.
- Mobile transaction rows.
- Invoice Detail.
- Payment-status recovery.

A standalone history destination may be used if consistent with existing routing.

Do not duplicate the transaction dataset.

Do not hide historical records after downgrading, cancelling, or renewing a subscription.

Use the same account ownership boundary.

## 45. Empty and unavailable history

Use the established source copy:

"No transactions yet."

Only display this when the account's actual transaction collection is empty.

Do not show empty history while data is loading or retrieval has failed.

Reuse:

```text
47189 — Billing History Failure
```

A transaction retrieval failure must not change the current subscription or usage balance.

Try again invokes the actual history retrieval operation.

Do not seed fake transactions to make the table look populated.

---

# Part K — Invoice Detail and Download

## 46. Invoice availability

Use:

```text
47129 — Invoice Unavailable
47130 — Invoice availability explanation
47131 — Unavailable
```

Approved copy:

"Invoice not available for pending or failed transactions."

An invoice requires an actual valid associated invoice record.

A confirmed payment may have an invoice even if fulfillment remains pending, provided the existing mock invoice policy establishes that record.

Payment confirmation and entitlement activation remain separate.

Do not generate invoices for:

- Pending payments.
- Failed payments.
- Expired payments.
- Unknown transactions.
- Another account's transactions.

Do not enable download merely because a history row exists.

## 47. Immutable invoice snapshot

An invoice is a historical transaction document.

Use actual immutable billing information captured by the simulated purchase.

Illustrative structure:

```ts
type DemoInvoice = {
  id: string
  accountId: string
  transactionId: string

  paymentDate: string
  billedTo: {
    name: string
    email: string
  }

  description: string
  amount: DemoMoney | null

  simulated: true
}
```

Adapt to actual repository conventions.

Do not generate a new invoice identity every time the user opens the document.

A later account-name edit must not silently rewrite a historical invoice's billed-to identity.

A later price change must not modify its historical amount.

Do not add fictional tax registration numbers, business registration details, legal addresses, or payment credentials.

## 48. Invoice Detail layout

Use:

```text
47072 — Invoice Detail
65610 — Dark counterpart

47073 — Topbar
47078 — Invoice Document
47079 — Header
47080 — Invoice
47081 — Download Invoice

47084 — Payment Date
47087 — Payment Status
47090 — Billed To
47093 — Description
47096 — Total Paid
```

Reference dimensions:

- Topbar: 52px.
- Document: 680 × 305px.
- Inner field width: approximately 614px.

Approved composition:

```text
Invoice                      Download invoice

────────────────────────────────────────────

Payment date       Nov 15, 2026

Payment status     Paid

Billed to          Alex Morgan
                   (alex@example.com)

Description        Pro — Monthly subscription
                   (Nov 15 – Dec 15, 2026)

Total paid         Confirmed transaction amount
```

Use actual invoice snapshot data.

Preserve source typography, dividers, spacing, and compact field layout.

Do not introduce a giant commercial invoice redesign.

Do not fabricate numerical totals.

Keep the demo document clearly identifiable as a prototype invoice with no real payment.

## 49. Invoice download

The source provides Download invoice but does not define a file format.

For this frontend prototype:

- Reuse an existing suitable invoice-document generator if already present.
- Otherwise, implement a self-contained downloadable printable HTML invoice document using the existing F17 download utilities.

This is a prototype format decision, not an owner-approved final invoice format.

A printable HTML document is sufficient without adding a heavy PDF generation dependency.

If an existing approved PDF export capability already exists, reuse it instead.

Do not name HTML or text bytes with a `.pdf` extension.

Requirements:

- Actual downloadable file.
- Stable meaningful filename.
- Correct document MIME type.
- Actual immutable invoice content.
- Readable print layout.
- Explicit "DEMO INVOICE — NO REAL PAYMENT" identification.
- Escaped untrusted account and transaction text.
- No external scripts.
- No payment links.
- No credentials.
- No fabricated legal issuer information.

Example filename:

```text
specenter-demo-invoice-[invoice-id].html
```

Use a sanitized actual invoice identifier.

Do not trigger browser printing automatically.

Do not report a successful disk write merely because a download was initiated.

Document the actual format.

## 50. Invoice isolation

Direct navigation to an invoice must validate current account ownership.

Do not expose another account's invoice through an arbitrary ID.

Do not allow an invoice URL to change payment or fulfillment state.

If an invoice is unavailable, preserve the existing billing records and provide an appropriate return-to-billing action.

Invoice viewing and downloading do not consume AI usage.

---

# Part L — Integration and Persistence

## 51. Canonical account synchronization

After a successful applicable fulfillment, update the existing F19 canonical billing service.

Synchronize:

- Main Billing.
- Current plan presentation.
- Subscription lifecycle selectors.
- Monthly usage selectors.
- Extra usage selectors.
- Contextual AI usage-limit recovery.
- Shared plan indicators.
- F18 active-subscription deletion notice.
- Billing History.
- Payment-result read model.
- Invoice availability.

Do not introduce independent balances inside Checkout or Success page components.

Use existing TanStack Query cache-update conventions.

Do not reload every project artifact after a payment event.

## 52. Persistence

Persist the relevant mock records through the existing local persistence architecture.

Applicable records:

- Checkout intents.
- Immutable demonstration quotes.
- Payment attempts.
- Accepted mock payment statuses.
- Fulfillment status.
- Fulfillment application markers.
- Transaction snapshots.
- Invoice snapshots.
- Non-sensitive payment-method metadata.

Do not persist:

- Real card credentials.
- Merchant secrets.
- Provider API keys.
- Fake access tokens.
- Temporary object URLs.
- Arbitrary external redirect URLs.

Restore existing valid pending and completed payments after ordinary reload.

Do not reapply entitlement during state hydration.

Do not reset transaction history when the account opens a new checkout.

## 53. Account switching and deletion

Every operation must remain associated with its original account identity.

Reject or safely reconcile obsolete results after:

- Account switching.
- Logout.
- Account deletion.
- A newer conflicting payment operation.
- Relevant route teardown.

Do not let an old mock payment activate a newly opened account.

Do not allow stale callbacks to recreate an account removed through F18.

If the current prototype's account-deletion policy removes local account-owned billing records, apply only the actual documented scoped policy.

Do not claim a real subscription was cancelled or a real financial record was erased.

Production financial retention requirements remain outside F20.

## 54. Frontend security boundary

Zod validation, route guards, and ownership checks are necessary for coherent prototype behavior.

They are not production authorization or payment verification.

The future backend must independently establish:

- Authenticated account ownership.
- Authoritative pricing.
- Payment session creation.
- Trusted payment-provider verification.
- Idempotent entitlement fulfillment.
- Durable transaction persistence.
- Financial auditability.

Do not treat browser-controlled state as trustworthy production payment evidence.

Do not expose dormant server secrets through frontend modules.

## 55. Integration contract for future backend

Keep the mock provider replaceable.

The future backend integration may replace the following boundaries:

```text
Create checkout payment
Check payment status
Resolve trusted payment result
Apply entitlement
Retrieve billing history
Retrieve invoice
Update payment method
```

Do not implement these production services now.

Do not invent Midtrans webhook signatures, Snap tokens, payment channels, recurring-card mechanisms, or settlement rules.

Do not imply that the exact future API protocol has already been approved.

---

# Part M — Responsive Design and Appearance

## 56. Desktop Checkout

Preserve:

- Dedicated 52px topbar.
- Centered 920px content area.
- Payment Details on the left.
- Order Summary on the right.
- Compact purchase action.
- Source-supported neutral surfaces.

Do not add a large Checkout hero.

Do not display a persistent Dashboard sidebar.

Do not introduce unrelated provider logos or payment-option grids.

## 57. Tablet adaptation

The source does not provide a dedicated complete Tablet Checkout artboard.

Use the existing responsive design system.

Preserve the two-region composition where sufficient width exists.

Stack Payment Details and Order Summary when required.

Do not compress the full 920px layout into a narrow fixed-width viewport.

Document the selected responsive breakpoint policy.

## 58. Mobile Checkout

Use:

```text
47332 — Mobile Checkout
65869 — Dark counterpart

47333 — Topbar
47337 — Mobile Settings Navigation
47344 — Body
47346 — Order Summary
47351 — Primary Action
```

Reference viewport: 390 × 844px.

Source includes:

- 52px topbar.
- 79px Settings navigation region.
- 358px Order Summary width.

Approved representative composition:

```text
Specenter                  Back

Settings
Account        Plan & billing

Checkout

Order summary

Pro — Monthly subscription

Total due: Confirmed at payment

Subscribe
```

The Mobile reference omits some Desktop payment details.

Preserve access to:

- Current billing identity.
- Actual purchase type.
- Actual configured demonstration amount.
- Applicable tax information.
- Hosted checkout simulation.
- Correct submission action.

Do not hide the difference between monthly subscription and one-time extra usage.

Do not make Mobile checkout capable of submitting a different amount from Desktop.

## 59. Mobile Billing History

Use:

```text
47353 — Mobile Billing History
65890 — Dark counterpart
```

Reference transaction rows: 358 × 69px.

Approved example:

```text
Nov 15, 2026 — Pro — Monthly

Paid                     View invoice
```

Use actual transaction data.

Preserve:

- Description.
- Date.
- Actual available amount.
- Payment status.
- Applicable invoice action.
- Pagination where needed.

Do not squeeze the five-column Desktop table into unreadable Mobile text.

Use stacked source-consistent transaction rows.

Do not hide pending, failed, or expired transactions.

## 60. Responsive result and invoice pages

The source provides Desktop result and invoice compositions.

Adapt them to narrower viewports using existing components.

Preserve:

- Complete status information.
- Relevant purchase details.
- Check status.
- Try again.
- Back to billing.
- View invoice.
- Download invoice.

Do not force a 460px status card or 680px invoice document into a 390px viewport.

Allow natural wrapping of billing names, email addresses, descriptions, and dates.

## 61. Light and Dark appearance

Reuse F02's existing appearance mechanism.

Inspect all nine Dark counterparts.

Apply actual source-supported treatment to:

- Checkout topbar.
- Payment Details.
- Hosted checkout selection.
- Billing account information.
- Order Summary.
- Price dividers.
- Payment Pending card.
- Activation state.
- Failure states.
- Success card.
- History table.
- Pagination.
- Invoice document.
- Payment-method update simulation.

Do not introduce a separate payment-page theme store.

Appearance switching must preserve:

- Current intent.
- Quote.
- Selected purchase.
- Pending payment identity.
- Payment status.
- Activation state.
- History page.
- Current invoice.

Do not restart a payment attempt because appearance changed.

---

# Part N — Implementation Organization

## 62. Suggested source structure

Adapt to actual existing repository conventions.

```text
src/
├── features/
│   └── billing/
│       ├── components/
│       │   ├── Existing F19 billing components
│       │   ├── checkout-page.tsx
│       │   ├── checkout-payment-details.tsx
│       │   ├── checkout-order-summary.tsx
│       │   ├── payment-pending.tsx
│       │   ├── payment-activation.tsx
│       │   ├── payment-success.tsx
│       │   ├── payment-recovery.tsx
│       │   ├── payment-method-update.tsx
│       │   ├── billing-history.tsx
│       │   └── invoice-detail.tsx
│       ├── domain/
│       │   ├── Existing F19 billing contracts
│       │   ├── checkout-quote.ts
│       │   ├── payment-schema.ts
│       │   ├── payment-transitions.ts
│       │   ├── fulfillment.ts
│       │   ├── transaction-selectors.ts
│       │   └── invoice-snapshot.ts
│       └── export/
│           └── demo-invoice-document.ts
│
├── services/
│   └── mock/
│       ├── Existing canonical billing service
│       └── mock-payment-provider.ts
│
├── lib/
│   └── Existing browser download utilities
│
└── routes/
    └── Existing billing route hierarchy
```

These filenames are illustrative.

Do not create unnecessary empty directories.

Do not separate the entire payment domain from F19 merely to duplicate billing logic.

Keep quote calculation, payment validation, fulfillment, invoice generation, and transaction selection independent from visual components.

## 63. Performance

Do not eagerly load:

- AI provider SDKs.
- Midtrans server SDKs.
- PostgreSQL drivers.
- Tiptap.
- React Flow.
- ELK.
- Dagre.
- ZIP compression utilities unrelated to invoice download.

Keep checkout routes lightweight.

Do not poll indefinitely.

Do not regenerate invoices on every render.

Do not store duplicate large invoice documents in several state containers.

Release temporary object URLs after applicable download operations.

Avoid unnecessary application-wide query invalidation.

## 64. Accessibility

Implement:

- Semantic order-summary structure.
- Accessible purchase button.
- Meaningful pending-operation announcements.
- Keyboard-accessible status checking.
- Accessible disabled states.
- Clear actual payment and activation statuses.
- Appropriate recovery-action focus management.
- Accessible Billing History table.
- Keyboard-operable pagination.
- Accessible invoice navigation and download.
- Visible focus states.
- Reduced-motion support.

Do not rely exclusively on green or red colors to communicate payment results.

Do not use decorative status dots.

## 65. Anti-slop requirements

Do not introduce:

- Generic payment marketing banners.
- Fake payment-provider branding.
- Fake secure-payment certifications.
- Fictional card-entry forms.
- Fake payment QR codes.
- Fake account numbers.
- Fake transaction credentials.
- Decorative payment animations.
- Confetti on successful payment.
- Fake progress percentages.
- Artificial urgency countdowns.
- Invented tax or legal information.
- Unapproved discounts.
- Wallet analytics.
- Automatic top-up controls.
- Pay-as-you-go.
- Decorative status dots.
- Three-dot action menus.
- Three-dot loading animations.
- Oversized rounded cards.
- Unapproved payment-management pages.

Preserve the approved restrained Specenter checkout composition.

Do not redesign the product.

---

# Part O — Required Implementation Sequence

## 66. Execution order

Complete F20 in the following sequence.

### Step 1 — Inspect source and F19 contracts

Resolve all eighteen F20 source frames.

Inspect the actual billing model, demo catalog, intent schema, persistence, and transaction read model.

### Step 2 — Quote and payment domain

Implement validated immutable demonstration quotes, payment identity, payment states, and fulfillment state.

### Step 3 — Checkout UI

Implement subscription and extra usage Order Review, including actual selected purchase context.

### Step 4 — Mock hosted-payment provider

Implement deterministic creation and status-check outcomes.

Do not integrate real financial services.

### Step 5 — Payment lifecycle

Implement Pending, Confirmed, Pending Activation, Failed, and Expired states.

Connect actual recovery actions.

### Step 6 — Entitlement fulfillment

Implement account-scoped subscription and extra usage activation.

Prevent duplicate grants.

Preserve existing balances and unrelated state.

### Step 7 — Success presentation

Implement subscription success and minimal Extra Usage success adaptation.

Connect updated Billing and invoice navigation.

### Step 8 — Payment Method update

Implement the small mock-only update experience.

Preserve previous metadata on failure.

### Step 9 — Billing History

Complete the canonical history table, pagination, payment recovery, and Mobile rows.

### Step 10 — Invoice

Implement immutable invoice snapshots, availability, details, and actual local document download.

### Step 11 — Recovery, responsive and appearance variants

Complete applicable loading, error, stale-result, Desktop, Tablet, Mobile, Light, and Dark behavior.

### Step 12 — Verification and handoff

Run existing quality checks.

Add meaningful deterministic tests.

Document actual source coverage and future backend boundaries.

Do not start F21 automatically.

---

# Part P — Verification

## 67. Required quality checks

Run:

```bash
pnpm typecheck
pnpm lint
pnpm format:check
pnpm test
pnpm build
```

Use pnpm check where appropriate.

Fix actual failures introduced by F20.

Do not weaken compiler settings, validation, formatting rules, lint rules, or existing tests.

Do not introduce another testing framework unnecessarily.

## 68. Checkout and quote tests

Verify:

- Checkout resolves the actual F19 intent.
- Account ownership is enforced.
- Subscription and extra usage purposes remain distinct.
- Actual package identity survives navigation.
- Amounts use coherent integer minor units.
- Currency remains consistent.
- Order Summary matches the immutable quote.
- Unknown price configuration does not become an invented charge.
- Direct route inputs cannot activate payment success.
- Opening Checkout does not submit a payment.
- Repeated submission cannot create duplicate unintended attempts.
- Ineligible extra usage purchases are rejected.
- No actual payment-provider request occurs.

## 69. Payment lifecycle tests

Verify:

- Valid checkout creates an actual pending mock payment.
- Pending payment does not grant entitlement.
- Check payment status targets the correct attempt.
- Repeated pending results remain pending.
- Confirmation does not imply fulfillment already succeeded.
- Failed payment preserves current billing state.
- Expired payment preserves current billing state.
- Retry uses a valid new attempt.
- Failed attempts remain historically identifiable.
- Leaving a pending payment page does not mark it failed.
- Reload restores the existing valid payment.
- Out-of-order pending results cannot overwrite confirmation.
- Status retrieval failure preserves the last valid known status.

## 70. Fulfillment tests

Verify:

- Subscription activation requires accepted simulated payment confirmation.
- Initial subscription uses the actual configured demonstration entitlement.
- Subscription renewal uses the applicable validated period.
- Upgrade respects the documented prototype allowance policy.
- Extra usage activation adds the actual purchased quantity.
- Extra usage purchase does not change the plan.
- Extra usage purchase does not reset monthly usage.
- Duplicate confirmation cannot grant usage twice.
- Reopening Success does not reapply entitlement.
- Reload does not reapply entitlement.
- Failed fulfillment preserves confirmed payment records.
- Fulfillment retry does not create another payment.
- Incompatible newer subscription changes are not silently overwritten.
- Newer unrelated usage consumption is preserved.
- Cross-account fulfillment is rejected.
- Obsolete callbacks cannot recreate deleted accounts.

Use isolated fixtures.

Do not use real financial accounts or credentials.

## 71. History and invoice tests

Verify:

- History derives from the canonical transaction model.
- Each payment attempt has a stable historical identity.
- Confirmed payment status and fulfillment status remain distinct.
- Historical amounts do not change with the current catalog.
- Historical billed-to information does not change with a later profile edit.
- Pending, failed, and expired payments do not receive fabricated invoices.
- Invoice ownership is enforced.
- Invoice Detail reads the actual immutable snapshot.
- Downloaded invoice content matches the actual invoice.
- Demo invoice contains the required non-production identification.
- Filename and MIME type match the actual document format.
- Untrusted document text is safely escaped.
- No payment credentials appear in downloaded files.
- Pagination ranges derive from the real record count.
- Empty history is distinguished from history-loading failure.

## 72. Integration tests

Verify:

- Successful fulfillment updates the F19 canonical billing read model.
- Subscription state updates the F18 subscription notice.
- Updated extra usage is available to the existing F19 usage selector.
- Manual project editing remains available.
- Existing project content remains unchanged.
- Returning to a workspace does not automatically retry an old AI request.
- Shared plan metadata remains consistent.
- Payment Method update changes only intended mock metadata.
- Failed payment-method update preserves the previous method.
- Theme switching does not create another payment attempt.
- Billing operations do not consume AI usage.

Do not write superficial tests that merely assert visible text.

## 73. Source coverage verification

Account for all eighteen primary F20 frames.

Confirm coverage of:

- Subscription Checkout.
- Extra Usage Checkout.
- Hosted checkout presentation.
- Billing account identity.
- Order Summary.
- Payment Pending.
- Check payment status.
- Payment Successful.
- Pending Activation.
- Payment Failed.
- Payment Expired.
- Retry.
- Invoice Detail.
- Download invoice.
- Billing History.
- Pagination.
- Empty History.
- Invoice Unavailable.
- Payment Method Update recovery integration.
- Mobile Checkout.
- Mobile Billing History.
- All applicable Dark counterparts.

Together with F19, account for the complete forty-eight-frame Plan & Billing page.

Document any relevant source inconsistencies or inferred runtime adaptations.

Do not claim source coverage for inert placeholder actions.

## 74. Browser QA boundary

Comprehensive browser QA remains assigned to F26.

Do not start a comprehensive browser QA campaign during F20.

Use the existing automated test infrastructure for domain behavior, state transitions, calculations, persistence, document generation, and supported component integration.

Record browser-dependent cases for F26:

- Checkout navigation.
- Repeated purchase-button interaction.
- Pending payment recovery after refresh.
- Status checking.
- Activation recovery.
- Back to billing.
- Actual visible allowance synchronization.
- Payment Method Update dialog.
- History pagination.
- Invoice navigation.
- Actual invoice file download.
- Mobile Checkout.
- Mobile History.
- Responsive invoice wrapping.
- Light and Dark appearance switching.
- Keyboard accessibility.

Do not claim browser download verification if only document-generation tests were performed.

Do not claim pixel-perfect visual parity based solely on successful compilation.

---

# Part Q — Strict Scope Exclusions

## 75. Do not implement

- Real financial transactions.
- Actual Midtrans requests.
- Midtrans Snap payment sessions.
- Real payment redirect URLs.
- Real merchant credentials.
- Real payment-method collection.
- Card authentication.
- Bank transfers.
- E-wallet payment flows.
- Real payment QR codes.
- Webhook endpoints.
- Production payment verification.
- Production subscription billing.
- Automatic renewal charges.
- Production accounting ledgers.
- Tax calculation.
- Proration.
- Refund processing.
- Chargebacks.
- Final commercial pricing.
- Real entitlement enforcement.
- Production database migrations.
- Production durable jobs.
- Production deployment.

Do not:

- Reinitialize Specenter.
- Replace the existing billing model.
- Rebuild the Settings Shell.
- Recreate the F05 commercial catalog.
- Create another canonical account store.
- Create conflicting transaction datasets.
- Finalize unresolved commercial policies.
- Modify original FigCraft archives.
- Require Docker, PostgreSQL, Midtrans credentials, or external services.
- Start F21 automatically.

---

# Part R — Acceptance Criteria and F21 Handoff

## 76. Acceptance criteria

F20 is complete when the applicable requirements are satisfied.

### Checkout

- Subscription checkout works.
- Upgrade and renewal use the existing validated intent model.
- Extra usage checkout works.
- Order Summary derives from the actual demonstration quote.
- Hosted checkout remains clearly simulated.
- No real payment credentials are collected.

### Payment lifecycle

- Pending state works.
- Status checking works.
- Confirmation and activation remain separate.
- Failed and expired recovery works.
- Payment retry preserves relevant selection.
- Reload restores existing valid attempts.
- Duplicate attempts and duplicate fulfillment are controlled.

### Entitlements

- Valid subscription activation updates canonical billing state.
- Valid extra usage activation updates only applicable extra usage.
- Existing unrelated balances and progress are preserved.
- Duplicate confirmation does not duplicate entitlements.
- Failed activation retains a recoverable confirmed payment.

### Billing History and invoices

- Canonical transaction history works.
- Pagination works.
- Historical amounts remain immutable.
- Payment status remains distinct from activation.
- Invoice availability is correct.
- Invoice Detail works.
- Download invoice produces an actual correctly identified prototype document.

### Integration

- F19 Billing is synchronized.
- F18 subscription-read integration remains consistent.
- Existing AI usage selectors consume actual updated mock balances.
- Existing project workspaces remain intact.
- No real financial transaction is performed.

### Design and engineering

- Desktop, Tablet, Mobile, Light, and Dark are implemented.
- Relevant source recovery states work.
- Original FigCraft archives remain unchanged.
- Existing stack is preserved.
- Relevant automated checks pass.

Only mark acceptance criteria verified when corresponding evidence exists.

## 77. Completion report

Create:

```text
docs/frontend/F20-handoff.md
```

Record concisely:

- Actual Checkout routes.
- Payment-result routes.
- Billing History routes.
- Invoice routes.
- Exact FigCraft references.
- F19 intent integration.
- Demonstration quote model.
- Unresolved commercial values.
- Money representation.
- Mock hosted-payment provider.
- Payment state transitions.
- Fulfillment state transitions.
- Payment and activation distinction.
- Subscription activation policy.
- Upgrade allowance prototype policy.
- Extra usage activation.
- Duplicate-payment protection.
- Duplicate-fulfillment protection.
- Concurrent billing-change handling.
- Late-result reconciliation policy.
- Local persistence and recovery limitations.
- Payment Method update simulation.
- Canonical transaction model.
- History ordering and pagination.
- Invoice snapshot model.
- Invoice availability.
- Actual downloadable invoice format.
- Download verification results.
- F18 and F19 synchronization.
- Account isolation.
- Responsive adaptations.
- Actual quality-check results.
- Genuine blockers and limitations.
- Browser-dependent cases assigned to F26.
- Future backend and payment-provider integration boundaries.

Clearly distinguish:

- Verified frontend functionality.
- Simulated payment functionality.
- Simulated entitlement activation.
- Actual local document generation.
- Implemented but browser-unverified behavior.
- Unresolved commercial rules.
- Intentionally deferred production functionality.

Do not duplicate this entire prompt in documentation.

Do not manufacture another hardening phase for functionality assigned to F25, F26, or future backend implementation.

## 78. F21 Admin Application handoff

The next phase introduces the separate Admin Application using:

```text
design/figcraft/admin.figcraft

00 · Design System
01 · Admin Overview
```

Prepare the existing account and billing read-model contracts so future Admin prototype fixtures can refer to consistent:

- Account identities.
- Plan identities.
- Subscription lifecycle states.
- Payment states.
- Transaction amounts.
- Extra usage purchases.
- Fulfillment states.

Do not grant administrative access through ordinary user-controlled profile fields.

Do not implement admin routes or admin management functionality during F20.

Do not expose all account billing data to ordinary authenticated user routes.

Stop after completing F20.

The next task is F21 — Admin Application Shell, Admin Authentication Prototype, Admin Overview & Shared Administrative Components.

Implement the complete approved Specenter checkout and billing-history frontend with transparent payment simulation, separate payment and activation lifecycles, safe mock fulfillment, coherent historical records, actual local invoice downloads, and reliable integration with F19. Do not introduce actual financial transactions or production payment infrastructure.