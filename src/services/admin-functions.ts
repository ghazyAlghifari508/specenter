// Server-only implementations are imported dynamically inside handlers, matching
// `billing-functions.ts`. A static import would pull `src/server/**` into the
// client bundle, which `vite.config.ts` importProtection rejects.
import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import {
  AdminAuditFilterSchema,
  AdminOperationFilterSchema,
  AdminSubscriptionFilterSchema,
  AdminTransactionFilterSchema,
  AdminUserFilterSchema,
  BanAccountInputSchema,
  RestoreAccountInputSchema,
  SuspendAccountInputSchema,
  type AdminAuditPage,
  type AdminOperationDetail,
  type AdminOperationsPage,
  type AdminOverviewSnapshot,
  type AdminPackageSummary,
  type AdminPlanSummary,
  type AdminRestriction,
  type AdminSubscriptionDetail,
  type AdminSubscriptionPage,
  type AdminSystemHealthSnapshot,
  type AdminTransactionDetail,
  type AdminTransactionPage,
  type AdminUserDetail,
  type AdminUserPage,
} from '@/features/admin/domain/admin-schema'
import type { AdminErrorCode, AdminTransportResult } from '@/schemas/admin'
import { AdminMutationError } from '@/services/admin'

/**
 * Client-callable administrative transport.
 *
 * Every handler re-derives the administrator from the server session and
 * database; the browser payload contains only target identities and validated
 * action input (never `adminAccountId`, roles or permissions). Strict schemas
 * reject unknown fields.
 */

const INVALID_MESSAGE = 'Invalid administrative request.'

function invalid(): AdminTransportResult<never> {
  return { ok: false, code: 'invalid', message: INVALID_MESSAGE }
}

function restrictionOutcome(status: string): never {
  if (status === 'conflict') {
    throw new AdminMutationError(
      'conflict',
      'An active restriction already exists for this account.',
    )
  }
  if (status === 'last-administrator') {
    throw new AdminMutationError(
      'forbidden',
      'The final usable administrator cannot be restricted.',
    )
  }
  if (status === 'self-restriction') {
    throw new AdminMutationError('forbidden', 'Administrators cannot restrict their own account.')
  }
  if (status === 'invalid') {
    throw new AdminMutationError('invalid', INVALID_MESSAGE)
  }
  throw new AdminMutationError('not-found', 'Account not found.')
}

const OverviewInputSchema = z
  .object({ period: z.enum(['this-month', 'last-month', 'last-3-months']) })
  .strict()
const ListUsersInputSchema = z
  .object({
    filter: AdminUserFilterSchema,
    page: z.number().int().positive(),
    pageSize: z.number().int().positive().max(100),
  })
  .strict()
const AccountIdInputSchema = z.object({ userId: z.string().uuid() }).strict()
const ListSubscriptionsInputSchema = z
  .object({
    filter: AdminSubscriptionFilterSchema,
    page: z.number().int().positive(),
    pageSize: z.number().int().positive().max(100),
  })
  .strict()
const SubscriptionIdInputSchema = z.object({ subscriptionId: z.string().uuid() }).strict()
const RestrictionAccountInputSchema = z.object({ accountId: z.string().uuid() }).strict()
const SuspendInputSchema = z.object({ input: SuspendAccountInputSchema }).strict()
const BanInputSchema = z.object({ input: BanAccountInputSchema }).strict()
const RestoreInputSchema = z.object({ input: RestoreAccountInputSchema }).strict()
const ListTransactionsInputSchema = z
  .object({
    filter: AdminTransactionFilterSchema,
    page: z.number().int().positive(),
    pageSize: z.number().int().positive().max(100),
  })
  .strict()
const TransactionIdInputSchema = z.object({ transactionId: z.string().uuid() }).strict()
const ListOperationsInputSchema = z
  .object({
    filter: AdminOperationFilterSchema,
    cursor: z.string().max(200).nullable(),
    pageSize: z.number().int().positive().max(100),
  })
  .strict()
const OperationIdInputSchema = z.object({ operationId: z.string().uuid() }).strict()
const HealthInputSchema = z
  .object({
    cursor: z.string().max(200).nullable(),
    pageSize: z.number().int().positive().max(100),
  })
  .strict()
const ListAuditInputSchema = z
  .object({
    filter: AdminAuditFilterSchema,
    cursor: z.string().max(200).nullable(),
    pageSize: z.number().int().positive().max(100),
  })
  .strict()

export const getAdminOverviewFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<AdminTransportResult<AdminOverviewSnapshot>> => {
    const parsed = OverviewInputSchema.safeParse(data)
    if (!parsed.success) return invalid()
    const [{ getAdminOverviewOperation }, { runAdminTransport }, { getRequest }] =
      await Promise.all([
        import('@/server/admin/overview'),
        import('@/server/admin/transport'),
        import('@tanstack/react-start/server'),
      ])
    return runAdminTransport(() =>
      getAdminOverviewOperation({ period: parsed.data.period }, getRequest()),
    )
  })

export const listAdminUsersFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<AdminTransportResult<AdminUserPage>> => {
    const parsed = ListUsersInputSchema.safeParse(data)
    if (!parsed.success) return invalid()
    const [{ listAdminUsersOperation }, { runAdminTransport }, { getRequest }] = await Promise.all([
      import('@/server/admin/users'),
      import('@/server/admin/transport'),
      import('@tanstack/react-start/server'),
    ])
    return runAdminTransport(() => listAdminUsersOperation(parsed.data, getRequest()))
  })

export const getAdminUserFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<AdminTransportResult<AdminUserDetail>> => {
    const parsed = AccountIdInputSchema.safeParse(data)
    if (!parsed.success) return invalid()
    const [{ getAdminUserOperation }, { runAdminTransport }, { getRequest }] = await Promise.all([
      import('@/server/admin/users'),
      import('@/server/admin/transport'),
      import('@tanstack/react-start/server'),
    ])
    return runAdminTransport(() => getAdminUserOperation(parsed.data, getRequest()))
  })

export const getAccountRestrictionFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<AdminTransportResult<AdminRestriction | null>> => {
    const parsed = RestrictionAccountInputSchema.safeParse(data)
    if (!parsed.success) return invalid()
    const [{ getAdminRestrictionOperation }, { runAdminTransport }, { getRequest }] =
      await Promise.all([
        import('@/server/admin/users'),
        import('@/server/admin/transport'),
        import('@tanstack/react-start/server'),
      ])
    return runAdminTransport(() => getAdminRestrictionOperation(parsed.data, getRequest()))
  })

export const suspendAccountFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<AdminTransportResult<{ accountId: string }>> => {
    const parsed = SuspendInputSchema.safeParse(data)
    if (!parsed.success) return invalid()
    const [{ suspendAccountOperation }, { runAdminTransport }, { getRequest }] = await Promise.all([
      import('@/server/admin/restrictions'),
      import('@/server/admin/transport'),
      import('@tanstack/react-start/server'),
    ])
    return runAdminTransport(async () => {
      const result = await suspendAccountOperation(parsed.data.input, getRequest())
      if (result.status !== 'applied' && result.status !== 'idempotent') {
        restrictionOutcome(result.status)
      }
      return { accountId: parsed.data.input.accountId }
    })
  })

export const banAccountFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<AdminTransportResult<{ accountId: string }>> => {
    const parsed = BanInputSchema.safeParse(data)
    if (!parsed.success) return invalid()
    const [{ banAccountOperation }, { runAdminTransport }, { getRequest }] = await Promise.all([
      import('@/server/admin/restrictions'),
      import('@/server/admin/transport'),
      import('@tanstack/react-start/server'),
    ])
    return runAdminTransport(async () => {
      const result = await banAccountOperation(parsed.data.input, getRequest())
      if (result.status !== 'applied' && result.status !== 'idempotent') {
        restrictionOutcome(result.status)
      }
      return { accountId: parsed.data.input.accountId }
    })
  })

export const restoreAccountFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<AdminTransportResult<{ accountId: string }>> => {
    const parsed = RestoreInputSchema.safeParse(data)
    if (!parsed.success) return invalid()
    const [{ restoreAccountOperation }, { runAdminTransport }, { getRequest }] = await Promise.all([
      import('@/server/admin/restrictions'),
      import('@/server/admin/transport'),
      import('@tanstack/react-start/server'),
    ])
    return runAdminTransport(async () => {
      const result = await restoreAccountOperation(parsed.data.input, getRequest())
      if (result.status !== 'applied' && result.status !== 'idempotent') {
        restrictionOutcome(result.status)
      }
      return { accountId: parsed.data.input.accountId }
    })
  })

export const listAdminSubscriptionsFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<AdminTransportResult<AdminSubscriptionPage>> => {
    const parsed = ListSubscriptionsInputSchema.safeParse(data)
    if (!parsed.success) return invalid()
    const [{ listAdminSubscriptionsOperation }, { runAdminTransport }, { getRequest }] =
      await Promise.all([
        import('@/server/admin/subscriptions'),
        import('@/server/admin/transport'),
        import('@tanstack/react-start/server'),
      ])
    return runAdminTransport(() => listAdminSubscriptionsOperation(parsed.data, getRequest()))
  })

export const getAdminSubscriptionFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<AdminTransportResult<AdminSubscriptionDetail>> => {
    const parsed = SubscriptionIdInputSchema.safeParse(data)
    if (!parsed.success) return invalid()
    const [{ getAdminSubscriptionOperation }, { runAdminTransport }, { getRequest }] =
      await Promise.all([
        import('@/server/admin/subscriptions'),
        import('@/server/admin/transport'),
        import('@tanstack/react-start/server'),
      ])
    return runAdminTransport(() => getAdminSubscriptionOperation(parsed.data, getRequest()))
  })

export const listAdminTransactionsFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<AdminTransportResult<AdminTransactionPage>> => {
    const parsed = ListTransactionsInputSchema.safeParse(data)
    if (!parsed.success) return invalid()
    const [{ listAdminTransactionsOperation }, { runAdminTransport }, { getRequest }] =
      await Promise.all([
        import('@/server/admin/transactions'),
        import('@/server/admin/transport'),
        import('@tanstack/react-start/server'),
      ])
    return runAdminTransport(() => listAdminTransactionsOperation(parsed.data, getRequest()))
  })

export const getAdminTransactionFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<AdminTransportResult<AdminTransactionDetail>> => {
    const parsed = TransactionIdInputSchema.safeParse(data)
    if (!parsed.success) return invalid()
    const [{ getAdminTransactionOperation }, { runAdminTransport }, { getRequest }] =
      await Promise.all([
        import('@/server/admin/transactions'),
        import('@/server/admin/transport'),
        import('@tanstack/react-start/server'),
      ])
    return runAdminTransport(() => getAdminTransactionOperation(parsed.data, getRequest()))
  })

export const verifyPaymentStatusFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<AdminTransportResult<AdminTransactionDetail>> => {
    const parsed = TransactionIdInputSchema.safeParse(data)
    if (!parsed.success) return invalid()
    const [{ verifyPaymentStatusOperation }, { runAdminTransport }, { getRequest }] =
      await Promise.all([
        import('@/server/admin/transactions'),
        import('@/server/admin/transport'),
        import('@tanstack/react-start/server'),
      ])
    return runAdminTransport(() => verifyPaymentStatusOperation(parsed.data, getRequest()))
  })

export const retryActivationFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<AdminTransportResult<AdminTransactionDetail>> => {
    const parsed = TransactionIdInputSchema.safeParse(data)
    if (!parsed.success) return invalid()
    const [{ retryActivationOperation }, { runAdminTransport }, { getRequest }] = await Promise.all(
      [
        import('@/server/admin/transactions'),
        import('@/server/admin/transport'),
        import('@tanstack/react-start/server'),
      ],
    )
    return runAdminTransport(() => retryActivationOperation(parsed.data, getRequest()))
  })

export const listAdminPlansFn = createServerFn({ method: 'GET' }).handler(
  async (): Promise<AdminTransportResult<AdminPlanSummary[]>> => {
    const [{ listAdminPlansOperation }, { runAdminTransport }, { getRequest }] = await Promise.all([
      import('@/server/admin/catalog'),
      import('@/server/admin/transport'),
      import('@tanstack/react-start/server'),
    ])
    return runAdminTransport(() => listAdminPlansOperation(getRequest()))
  },
)

export const listAdminPackagesFn = createServerFn({ method: 'GET' }).handler(
  async (): Promise<AdminTransportResult<AdminPackageSummary[]>> => {
    const [{ listAdminPackagesOperation }, { runAdminTransport }, { getRequest }] =
      await Promise.all([
        import('@/server/admin/catalog'),
        import('@/server/admin/transport'),
        import('@tanstack/react-start/server'),
      ])
    return runAdminTransport(() => listAdminPackagesOperation(getRequest()))
  },
)

export const listAdminOperationsFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<AdminTransportResult<AdminOperationsPage>> => {
    const parsed = ListOperationsInputSchema.safeParse(data)
    if (!parsed.success) return invalid()
    const [{ listAdminOperationsOperation }, { runAdminTransport }, { getRequest }] =
      await Promise.all([
        import('@/server/admin/operations'),
        import('@/server/admin/transport'),
        import('@tanstack/react-start/server'),
      ])
    return runAdminTransport(() => listAdminOperationsOperation(parsed.data, getRequest()))
  })

export const getAdminOperationFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<AdminTransportResult<AdminOperationDetail>> => {
    const parsed = OperationIdInputSchema.safeParse(data)
    if (!parsed.success) return invalid()
    const [{ getAdminOperationOperation }, { runAdminTransport }, { getRequest }] =
      await Promise.all([
        import('@/server/admin/operations'),
        import('@/server/admin/transport'),
        import('@tanstack/react-start/server'),
      ])
    return runAdminTransport(() => getAdminOperationOperation(parsed.data, getRequest()))
  })

export const retryAdminOperationFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<AdminTransportResult<AdminOperationDetail>> => {
    const parsed = OperationIdInputSchema.safeParse(data)
    if (!parsed.success) return invalid()
    const [{ retryAdminOperationOperation }, { runAdminTransport }, { getRequest }] =
      await Promise.all([
        import('@/server/admin/operations'),
        import('@/server/admin/transport'),
        import('@tanstack/react-start/server'),
      ])
    return runAdminTransport(() => retryAdminOperationOperation(parsed.data, getRequest()))
  })

export const reviewAdminOperationUsageFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<AdminTransportResult<AdminOperationDetail>> => {
    const parsed = OperationIdInputSchema.safeParse(data)
    if (!parsed.success) return invalid()
    const [{ reviewAdminOperationUsageOperation }, { runAdminTransport }, { getRequest }] =
      await Promise.all([
        import('@/server/admin/operations'),
        import('@/server/admin/transport'),
        import('@tanstack/react-start/server'),
      ])
    return runAdminTransport(() => reviewAdminOperationUsageOperation(parsed.data, getRequest()))
  })

export const getSystemHealthFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<AdminTransportResult<AdminSystemHealthSnapshot>> => {
    const parsed = HealthInputSchema.safeParse(data)
    if (!parsed.success) return invalid()
    const [{ getSystemHealthOperation }, { runAdminTransport }, { getRequest }] = await Promise.all(
      [
        import('@/server/admin/health'),
        import('@/server/admin/transport'),
        import('@tanstack/react-start/server'),
      ],
    )
    return runAdminTransport(() => getSystemHealthOperation(parsed.data, getRequest()))
  })

export const listAdminAuditFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<AdminTransportResult<AdminAuditPage>> => {
    const parsed = ListAuditInputSchema.safeParse(data)
    if (!parsed.success) return invalid()
    const [{ listAdminAuditEntriesOperation }, { runAdminTransport }, { getRequest }] =
      await Promise.all([
        import('@/server/admin/audit'),
        import('@/server/admin/transport'),
        import('@tanstack/react-start/server'),
      ])
    return runAdminTransport(() => listAdminAuditEntriesOperation(parsed.data, getRequest()))
  })

// --- Unavailable actions -------------------------------------------------
// Each is a server-authoritative rejection with the actual missing policy;
// no prototype success path remains reachable.

function unavailable<Input>(
  code: AdminErrorCode,
  message: string,
): (context: { data: Input }) => Promise<AdminTransportResult<null>> {
  return async () => ({ ok: false, code, message })
}

const COMMERCIAL_POLICY_MESSAGE =
  'This action depends on commercial policy that is not approved yet. Use verified payment activation instead.'
const PRICING_READ_ONLY_MESSAGE =
  'Plan pricing is environment-configured by P12 and is read-only here. Change the server pricing configuration instead.'
const PACKAGE_MESSAGE =
  'Credit packages and top-ups are not an approved commercial capability, so no package can be configured.'

export const grantSubscriptionFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(unavailable<unknown>('unconfigured-commercial-policy', COMMERCIAL_POLICY_MESSAGE))

export const changeSubscriptionPlanFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(unavailable<unknown>('unconfigured-commercial-policy', COMMERCIAL_POLICY_MESSAGE))

export const extendSubscriptionFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(unavailable<unknown>('unconfigured-commercial-policy', COMMERCIAL_POLICY_MESSAGE))

export const correctMonthlyUsageFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(
    unavailable<unknown>(
      'unconfigured-commercial-policy',
      'Commercial usage correction has no approved policy. Provider usage evidence is never overwritten.',
    ),
  )

export const revokeSubscriptionFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(unavailable<unknown>('unconfigured-commercial-policy', COMMERCIAL_POLICY_MESSAGE))

export const saveAdminPlanFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(unavailable<unknown>('unsupported', PRICING_READ_ONLY_MESSAGE))

export const archiveAdminPlanFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(unavailable<unknown>('unsupported', PRICING_READ_ONLY_MESSAGE))

export const saveAdminPackageFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(unavailable<unknown>('unsupported', PACKAGE_MESSAGE))

export const archiveAdminPackageFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(unavailable<unknown>('unsupported', PACKAGE_MESSAGE))
