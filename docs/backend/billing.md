# Billing, Subscriptions & Payments (P12)

Canonical billing is server-authoritative: PostgreSQL owns subscriptions,
payment orders, verified provider events and commercial usage. Browser-local
prototype billing (`specenter.mock-account-subscriptions.v1`) is never
consulted for entitlements, payment state or usage. No server path falls back
to it.

## Authority map

| Responsibility              | Canonical owner                                                                                                 | Browser-local prototype          |
| --------------------------- | --------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| Plan & entitlement          | `subscriptions` + `src/server/billing/entitlements.ts`                                                          | Retired (presentation mock only) |
| Pricing                     | `src/features/pricing/pricing-content.ts` (display) + `src/server/billing/pricing-catalog.ts` (payable amounts) | Retired                          |
| Subscription state          | `subscriptions`                                                                                                 | Retired                          |
| Payment order/history       | `payment_orders`, `payment_events`                                                                              | Retired                          |
| Payment status              | Verified provider evidence (signature + status API)                                                             | Retired                          |
| Usage allowance/consumption | `usage_periods`, `usage_ledger`                                                                                 | Retired                          |
| Provider token usage        | `execution_operations`, `execution_operation_attempts`, `usage_records` (P06–P11)                               | N/A                              |

`accounts.id` (the application account) owns every billing row. Better Auth
identities are never billing owners.

## Pricing catalog

`src/server/billing/pricing-catalog.ts` derives plan identity, project limits
and feature entitlements from the single shared `PLAN_CATALOG`. It adds the
payable checkout configuration:

- Marketing display currency (USD) is separate from the checkout currency.
- Midtrans in Indonesia settles in IDR (`MIDTRANS_CURRENCY`, default `IDR`;
  unsupported currencies are rejected).
- The payable amount is an explicitly configured integer in the smallest
  currency unit (`MIDTRANS_PRICE_<PLAN>_<INTERVAL>_IDR`). There is no exchange
  rate and no derived conversion: an unconfigured amount makes that plan and
  interval non-purchasable (`unconfigured-pricing`) instead of inventing a
  price.
- `configurationVersion` identifies the configured price set; a payment order
  snapshots it and is never rewritten by later pricing changes.
- Free is never a paid checkout.

Confirmed project entitlements: Free 1, Starter 3, Pro and Max unlimited
(represented as `null`, never a magic number). The implementation-agent
entitlement exists only for Pro and Max and the feature itself is not
implemented, so it unlocks nothing.

## Commercial policy

`src/server/billing/commercial-policy.ts` is the policy boundary. The shipped
policy (`ACTIVE_COMMERCIAL_USAGE_POLICY`) is explicitly **disabled**: no
allowance, no charge, no unlimited grant. The interim authenticated planning
access remains in force exactly as before.

Unresolved decisions (not silently resolved by P12): UD01 subscription vs
credits, UD02 commercial unit, UD03 plan allowances/entitlements, UD09
renewal, plus exact IDR prices, carryover, top-ups, refunds and treatment of
interrupted/unknown usage.

An approved policy can be activated without schema changes:

1. Define a validated `CommercialUsagePolicy` with `enabled: true`, explicit
   `planAllowances`, per-operation costs and outcome actions.
2. Register it (`registerCommercialUsagePolicy`) and assign it to
   `ACTIVE_COMMERCIAL_USAGE_POLICY`.
3. Approved allowance values become the only source of quotas; historical
   ledger rows keep their `policyVersion`.

Tests use explicit test-only policies; none of their values represent approved
pricing.

## Subscription lifecycle

`subscriptions` holds one row per account (`ux_subscriptions_account_id`).

- **Default Free:** `ensureSubscriptionRow` inserts a Free row with
  `ON CONFLICT DO NOTHING`, so repeated login, OAuth retries, onboarding and
  concurrent reads never duplicate it.
- **Effective state:** resolved from the stored row and server time. A stored
  `active` row whose `period_end` has passed is `expired`: it is not entitled
  merely because a background job has not updated the status. `period_end` is
  materialized to `expired` on the next billing read with a conditional update.
- **Activation:** only from verified successful payment (see below).
- **Renewal:** manual only, through a new verified checkout. Automatic
  recurring charging is not implemented (no approved policy, no tokenization).
- **Upgrade/downgrade:** upgrading a paid plan while paid time remains cannot be
  applied without an approved proration/credit policy; the verified payment is
  preserved with `activation_status = 'requires-review'`. Downgrades may be
  scheduled (`scheduled_plan_id`) but executing them depends on UD09.

## Entitlement resolution

`resolveAccountEntitlements(accountId)` returns the effective plan (Free after
expiry), project limit, feature entitlements, project-counting policy version
and commercial policy availability. It reads only canonical data and is used
by:

- `src/server/ai/access-policy.ts` (AI access boundary),
- project creation/restoration (limits),
- the billing dashboard.

A temporary Midtrans outage cannot affect an existing subscriber's
entitlements: provider availability is never consulted for entitlement
resolution.

## Project limits

Enforced inside the project-creating transaction:

1. `pg_advisory_xact_lock(hashtext(account_id))` serializes count-and-insert
   per account (released on commit/rollback).
2. Effective plan and limit resolve from canonical billing.
3. `count(*)` of counted projects is compared with the limit.
4. Only then is the project inserted.

Concurrent creation therefore cannot exceed the limit, and an idempotent retry
returns the existing project before counting (no extra slot). Restore applies
the same check when the counting policy would increase usage (archived
projects are counted by the provisional policy, so restore does not increase
it).

**Counting policy** (`PROJECT_COUNTING_POLICY`, documented as provisional):
every non-deleted project counts, including archived and draft projects,
because the public catalog defines the limit as stored projects at once. No
existing project is ever deleted or made inaccessible on expiry or downgrade;
only new creation is blocked (`project-limit`).

## Provider usage vs commercial usage

These are separate systems and must never be conflated:

- **Provider usage** (P06–P11): real attempts and token measurements in
  `usage_records`, with `reported`/`partial`/`missing`/`unknown`. Unknown is
  never zero.
- **Commercial usage** (P12): the customer-facing unit from an approved
  policy, reserved/consumed from `usage_periods` and recorded in
  `usage_ledger`.

One logical AI operation may involve many provider attempts; P12 never equates
an attempt with a commercial unit. Provider measurement is never modified by
commercial settlement.

## Usage periods, reservation and settlement

- `usage_periods` has a unique `(account_id, period_start)` and UTC bounds.
  Period mode is policy-configured (`calendar-month` or
  `subscription-anniversary`); unconfigured policy does not silently pick one
  for charging. Historical periods are never overwritten on rollover.
- **Reservation** happens in the same transaction as operation registration
  (`registerOperationWithCommercialUsage`). The ledger row is unique per
  logical operation, and the allowance check is one conditional `UPDATE`
  (`allowance - reserved - consumed >= cost`), so concurrent registrations
  cannot over-reserve and repeated registrations cannot reserve twice.
  With allowance unconfigured the operation fails closed; it never receives
  unlimited usage.
- **Settlement** consumes or releases exactly once. The ledger row transitions
  `reserved -> settled|released` with a guarded update, keyed by the P11
  terminal operation outcome (`succeeded`, `failed`, `cancelled`,
  `interrupted`, unknown). Duplicate terminal finalization, duplicate queue
  delivery, status retries, acceptance retries and recovered results are
  harmless.
- **Recovery:** settlement runs after worker/interactive terminal transitions
  and is reconciled in the existing P11 recovery cycle for terminal operations
  with open reservations. A crash cannot lose accounting permanently, and no
  separate billing worker exists.
- Legacy P06–P11 operations have no ledger rows and are never retroactively
  charged.

## Midtrans integration

- `midtrans-client` 1.4.3 (installed SDK) via
  `src/server/payment/midtrans.ts`. Snap creates hosted checkout sessions;
  `CoreApi.transaction.status(orderId)` retrieves provider state.
- Server Key stays server-only. The Client Key is public Snap configuration
  returned only to the authenticated owner (and embedded by the Snap script).
- Bounded 15 s provider timeout. A timeout is an **ambiguous** outcome: the
  provider may have accepted the order, so the order is preserved and never
  duplicated.
- Snap response and status responses are validated with strict schemas.

### Payment order creation

The browser sends only plan, interval and an idempotency key. The server
resolves account ownership, effective subscription, eligibility, amount,
currency and purpose. A unique `(account_id, idempotency_key)` and a unique
`provider_order_id` make retries and concurrent duplicates return the same
order instead of a second payable transaction. The purchase snapshot is
immutable. `checkoutError` records provider failures on the preserved order.

Known failure window: the local order commits before Snap is called. If the
process dies in between, the order stays `created` with no token; resuming uses
the same provider order id and never fabricates a token. If the provider
already knows the transaction but no token can be recovered, the UI reports the
pending condition honestly.

### Payment state machine

`src/server/billing/payment-state.ts` maps documented Midtrans statuses
(`capture` with fraud accept/challenge/deny, `settlement`, `pending`,
`authorize`, `deny`, `cancel`, `expire`, `failure`, `refund`,
`partial_refund`, `chargeback`, `partial_chargeback`) to internal states
`created`, `pending`, `paid`, `failed`, `expired`, `refunded`,
`partially_refunded`, `disputed`.

- Paid states never regress from a late `pending` notification.
- A late verified settlement may correct a locally expired/failed order only
  when the provider status was verified in the same request.
- Unknown statuses stay explicit and are never treated as success.
- `capture` is not settlement: card captures follow fraud status.

### Notification endpoint

`POST /api/midtrans/notification` (`src/routes/api/midtrans/notification.ts`):

- No user session; bounded 64 KiB JSON body with safe parsing.
- The documented `sha512(order_id + status_code + gross_amount + server_key)`
  signature is verified with a timing-safe comparison. The raw amount string
  is hashed exactly as received.
- The official status API is the authority for payment state; the
  notification is only a trigger. Order identity, amount and currency are
  validated against the persisted order.
- Mismatches are quarantined as rejected events; a 200 acknowledgement stops
  pointless retries for content that will never apply.
- Invalid signature → 401; invalid payload → 400; provider unavailable → 503
  so Midtrans retries later.
- Raw payloads, signatures and card data are never logged.

### Idempotency

`payment_events.event_key` is a deterministic SHA-256 of provider order,
transaction, status, status code, amount and fraud status (the provider does
not guarantee a globally unique event id). The event is inserted after the
subscription/order locks, so concurrent duplicates serialize and exactly one
applies. Duplicates cannot activate twice, extend twice, duplicate history or
grant allowance twice.

### Atomic activation

`activateSubscriptionFromVerifiedPayment` runs in one transaction with the
payment state update and event outcome:

- Lock order: `subscriptions` then `payment_orders` (consistent everywhere).
- `activation_status` is the idempotency guard: one order activates once.
- The purchased plan/interval comes from the order snapshot, never the current
  catalog.
- Free/expired → new period from now. Same plan while active → the period is
  extended from the remaining end (no paid time lost). Different plan while
  active, or a scheduled-change conflict → `requires-review`; the payment is
  kept, never discarded or refunded automatically.
- Repeated notifications do not extend the period twice.

### Reconciliation

- The browser can read canonical owner-scoped order status at any time.
- `syncPaymentOrderFromProvider` performs at most one provider lookup per order
  per 15 s, and only for nonterminal orders. A provider outage keeps the last
  canonical state (never a false failure).
- Pending activations (`paid` + `activation_status = 'pending'`) are reconciled
  in the recovery cycle.
- Refunds/reversals are recorded as verified provider state with
  `requires-review`; no revocation policy is invented.

## Billing UI

The existing layout is preserved. `src/services/billing-client.ts` implements
the established `BillingService` interface over authenticated server functions
and projects canonical data into the existing presentation model:

- Dashboard: effective plan, lifecycle line, usage (honest `unconfigured`
  state when no allowance exists), history from canonical payment orders.
- Checkout: server-created order, then the real Snap script (loaded once per
  client key/environment) with documented callbacks. A Snap success callback
  only refreshes canonical server state; it can never activate a subscription.
  Script-load failure is reported honestly.
- Payment page: canonical order states (`pending`, `paid`, `failed`,
  `expired`, `refunded`, activation `requires-review`) with status refresh.
- No stored payment method is fabricated; Midtrans collects payment details.
- Extra-usage purchases are marked unavailable (unapproved top-up policy).
- Account switching cannot show another account's billing: queries are keyed
  by account id and the canonical service is session-scoped server-side.

## Mock retirement (M15/M16/M19)

- Production authority over subscription, entitlements, usage, payment status,
  renewal dates and history is retired from browser storage; canonical
  responses always take precedence.
- `src/services/mock/billing.ts`, `billing-store.ts` and
  `mock-payment-provider.ts` remain only as isolated unit-test/component
  fixtures. No production component defaults to them.
- Legacy localStorage data is preserved (UD06) and never imported as paid
  evidence. A prototype account claiming Pro/Max in localStorage receives no
  paid entitlement.

## Security & observability

- Every billing operation derives identity from the validated session; no
  account id, price, currency, payment success, entitlement or provider
  identity is accepted from the browser.
- Foreign-owned and missing orders are indistinguishable (`not-found`).
- Server-only import protection covers Midtrans, billing stores and activation.
- Structured Pino logs carry safe correlation fields (order id, provider order
  id, operation id, plan, safe error code) and never keys, tokens, raw payloads
  or personal payment details.
- P13 can consume safe server-only read models: billing summary, payment
  history, effective entitlements, payment events, usage periods/ledger,
  provider usage aggregation and the P11 operational summary.

## Administrative monitoring and reconciliation (P13)

- Subscription monitoring reads canonical `subscriptions` through the effective-state resolver; an ended period displays as expired/Free even when the stored status is stale. Commercial usage is shown as `unconfigured` rather than as an invented percentage.
- Payment monitoring reads `payment_orders`/`payment_events` safe fields. "Verify payment status" reuses `syncPaymentOrderFromProvider` (rate-limited, terminal-aware, provider-authoritative); administrators cannot submit a status. "Retry activation" reuses the P12 activation transaction and refuses `requires-review` transitions.
- Grant, extend, plan-change, revoke and usage correction remain unavailable: UD01/UD03/UD09, proration, refund and correction policy are unapproved. Manually granted subscriptions, pending Snap orders and verified-but-unactivated payments are never counted as revenue.
- A manual grant can never create a paid transaction, and a retry can never create another charge, allowance or extension.
