import { describe, expect, it } from 'vitest'
import {
  createDefaultAdminAuditFilter,
  createDefaultAdminOperationFilter,
  type AdminAuditFilter,
  type AdminOperationFilter,
} from '@/features/admin/domain/admin-schema'
import { createAdminDataset } from '@/features/admin/fixtures/admin-fixtures'
import { AdminMutationError, AdminReadError, type AdminService } from '@/services/admin'
import { createInMemoryAdminStorage, type AdminStateStorage } from '@/services/mock/admin-store'
import { createMockAdminService } from '@/services/mock/admin'

const ADMIN = 'mock-user-google-01'
const dataset = createAdminDataset()

function service(storage: AdminStateStorage = createInMemoryAdminStorage()): AdminService {
  return createMockAdminService({ dataset, delayMs: 0, storage })
}

function operationFilter(patch: Partial<AdminOperationFilter> = {}): AdminOperationFilter {
  return { ...createDefaultAdminOperationFilter(), ...patch }
}

function auditFilter(patch: Partial<AdminAuditFilter> = {}): AdminAuditFilter {
  return { ...createDefaultAdminAuditFilter(), ...patch }
}

describe('F24 AI operations', () => {
  it('derives period metrics and cursor-pages the operation list', async () => {
    const admin = service()
    const lastDay = await admin.listOperations({
      adminAccountId: ADMIN,
      filter: operationFilter(),
      cursor: null,
      pageSize: 25,
    })
    expect(lastDay.rows).toHaveLength(5)
    expect(lastDay.previousCursor).toBeNull()
    expect(lastDay.nextCursor).toBeNull()
    expect(lastDay.metrics).toEqual({
      operations: 5,
      completed: 2,
      failed: 3,
      averageDurationSeconds: 48,
    })
    expect(Date.parse(lastDay.rows[0]?.occurredAt ?? '')).toBeGreaterThanOrEqual(
      Date.parse(lastDay.rows[1]?.occurredAt ?? ''),
    )

    const lastWeek = await admin.listOperations({
      adminAccountId: ADMIN,
      filter: operationFilter({ period: 'last-7-days' }),
      cursor: null,
      pageSize: 25,
    })
    expect(lastWeek.metrics).toEqual({
      operations: 21,
      completed: 14,
      failed: 7,
      averageDurationSeconds: 40,
    })

    const lastMonth = await admin.listOperations({
      adminAccountId: ADMIN,
      filter: operationFilter({ period: 'last-30-days' }),
      cursor: null,
      pageSize: 10,
    })
    expect(lastMonth.metrics.operations).toBe(27)
    expect(lastMonth.rows).toHaveLength(10)
    expect(lastMonth.nextCursor).not.toBeNull()

    const second = await admin.listOperations({
      adminAccountId: ADMIN,
      filter: operationFilter({ period: 'last-30-days' }),
      cursor: lastMonth.nextCursor,
      pageSize: 10,
    })
    expect(second.rows).toHaveLength(10)
    expect(second.previousCursor).not.toBeNull()
    expect(second.rows[0]?.id).not.toBe(lastMonth.rows[0]?.id)

    const third = await admin.listOperations({
      adminAccountId: ADMIN,
      filter: operationFilter({ period: 'last-30-days' }),
      cursor: second.nextCursor,
      pageSize: 10,
    })
    expect(third.rows).toHaveLength(7)
    expect(third.nextCursor).toBeNull()

    const failed = await admin.listOperations({
      adminAccountId: ADMIN,
      filter: operationFilter({ period: 'last-30-days', status: 'failed' }),
      cursor: null,
      pageSize: 25,
    })
    expect(failed.rows).toHaveLength(7)
    expect(failed.rows.every((row) => row.status === 'failed')).toBe(true)

    const prd = await admin.listOperations({
      adminAccountId: ADMIN,
      filter: operationFilter({ period: 'last-30-days', operation: 'Spec generation' }),
      cursor: null,
      pageSize: 25,
    })
    expect(prd.rows).toHaveLength(6)
    expect(prd.rows.every((row) => row.operation === 'Spec generation')).toBe(true)

    const byDisplayId = await admin.listOperations({
      adminAccountId: ADMIN,
      filter: operationFilter({ period: 'last-30-days', search: 'OP-1003' }),
      cursor: null,
      pageSize: 25,
    })
    expect(byDisplayId.rows).toHaveLength(1)
    expect(byDisplayId.rows[0]?.displayId).toBe('OP-1003')
  })

  it('reads failure investigation detail and retries without fabricating success', async () => {
    const admin = service()
    const detail = await admin.getOperation({
      adminAccountId: ADMIN,
      operationId: 'admin-ai-failed-1',
    })
    expect(detail.operation.status).toBe('failed')
    expect(detail.operation.errorCategory).toContain('sanitized')
    expect(detail.operation.usageAccounting).toBe('requires-review')
    expect(detail.operation.retriedAt).toBeNull()
    expect(detail.userDisplayId).toMatch(/^usr_/)
    expect(detail.accountStatus).toBe('active')

    const retried = await admin.retryOperation({
      adminAccountId: ADMIN,
      operationId: 'admin-ai-failed-1',
    })
    expect(retried.operation.retriedAt).not.toBeNull()
    expect(retried.operation.status).toBe('failed')

    await expect(
      admin.retryOperation({ adminAccountId: ADMIN, operationId: 'admin-ai-failed-1' }),
    ).rejects.toBeInstanceOf(AdminMutationError)
    await expect(
      admin.retryOperation({ adminAccountId: ADMIN, operationId: 'admin-ai-succeeded-1' }),
    ).rejects.toBeInstanceOf(AdminMutationError)

    const reviewed = await admin.reviewOperationUsage({
      adminAccountId: ADMIN,
      operationId: 'admin-ai-failed-2',
    })
    expect(reviewed.operation.usageAccounting).toBe('applied')
    expect(reviewed.operation.failureResolved).toBe(true)

    await expect(
      admin.reviewOperationUsage({ adminAccountId: ADMIN, operationId: 'admin-ai-failed-2' }),
    ).rejects.toBeInstanceOf(AdminMutationError)

    const overview = await admin.getOverview({ accountId: ADMIN, period: 'this-month' })
    expect(overview.attention.failedGenerations).toBe(4)

    await expect(
      admin.getOperation({ adminAccountId: ADMIN, operationId: 'missing' }),
    ).rejects.toBeInstanceOf(AdminReadError)
  })

  it('persists operation overrides across service instances', async () => {
    const storage = createInMemoryAdminStorage()
    const first = service(storage)
    await first.reviewOperationUsage({
      adminAccountId: ADMIN,
      operationId: 'admin-ai-failed-3',
    })

    const second = service(storage)
    const detail = await second.getOperation({
      adminAccountId: ADMIN,
      operationId: 'admin-ai-failed-3',
    })
    expect(detail.operation.usageAccounting).toBe('applied')
  })
})

describe('F24 system health', () => {
  it('returns simulated service states, jobs, CLI issues, and cursor-paged incidents', async () => {
    const admin = service()
    const snapshot = await admin.getSystemHealth({
      adminAccountId: ADMIN,
      cursor: null,
      pageSize: 25,
    })
    expect(snapshot.services).toHaveLength(6)
    expect(snapshot.services.find((entry) => entry.name === 'AI provider')?.status).toBe('degraded')
    expect(snapshot.backgroundJobs).toEqual({ queued: 4, running: 2, failed: 5 })
    expect(snapshot.cliSyncIssues).toHaveLength(3)
    expect(snapshot.cliSyncIssues.filter((issue) => issue.state === 'unresolved')).toHaveLength(2)
    expect(snapshot.incidents.rows).toHaveLength(4)
    expect(snapshot.incidents.rows[0]?.id).toBe('inc-2001')
    expect(snapshot.incidents.nextCursor).toBeNull()
    expect(snapshot.lastCheckedAt).toBe(dataset.fixtureNow)

    const firstPage = await admin.getSystemHealth({
      adminAccountId: ADMIN,
      cursor: null,
      pageSize: 2,
    })
    expect(firstPage.incidents.rows).toHaveLength(2)
    expect(firstPage.incidents.nextCursor).not.toBeNull()
    const secondPage = await admin.getSystemHealth({
      adminAccountId: ADMIN,
      cursor: firstPage.incidents.nextCursor,
      pageSize: 2,
    })
    expect(secondPage.incidents.rows).toHaveLength(2)
    expect(secondPage.incidents.previousCursor).not.toBeNull()
    expect(secondPage.incidents.nextCursor).toBeNull()
  })
})

describe('F24 audit logs', () => {
  it('cursor-pages synthetic audit entries and applies filters', async () => {
    const admin = service()
    const first = await admin.listAuditEntries({
      adminAccountId: ADMIN,
      filter: auditFilter(),
      cursor: null,
      pageSize: 10,
    })
    expect(first.rows).toHaveLength(10)
    expect(first.nextCursor).not.toBeNull()
    expect(first.previousCursor).toBeNull()

    const second = await admin.listAuditEntries({
      adminAccountId: ADMIN,
      filter: auditFilter(),
      cursor: first.nextCursor,
      pageSize: 10,
    })
    expect(second.rows).toHaveLength(10)
    expect(second.rows[0]?.id).not.toBe(first.rows[0]?.id)

    const third = await admin.listAuditEntries({
      adminAccountId: ADMIN,
      filter: auditFilter(),
      cursor: second.nextCursor,
      pageSize: 10,
    })
    expect(third.rows).toHaveLength(10)
    expect(third.nextCursor).toBeNull()

    const planUpdates = await admin.listAuditEntries({
      adminAccountId: ADMIN,
      filter: auditFilter({ action: 'Plan updated' }),
      cursor: null,
      pageSize: 25,
    })
    expect(planUpdates.rows).toHaveLength(4)
    expect(planUpdates.rows.every((entry) => entry.action === 'Plan updated')).toBe(true)

    const byAdministrator = await admin.listAuditEntries({
      adminAccountId: ADMIN,
      filter: auditFilter({ administrator: 'Alex Morgan' }),
      cursor: null,
      pageSize: 25,
    })
    expect(byAdministrator.rows).toHaveLength(15)
    expect(byAdministrator.rows.every((entry) => entry.performedBy === 'Alex Morgan')).toBe(true)

    const bySearch = await admin.listAuditEntries({
      adminAccountId: ADMIN,
      filter: auditFilter({ search: 'User #' }),
      cursor: null,
      pageSize: 25,
    })
    expect(bySearch.rows.every((entry) => entry.target.startsWith('User #'))).toBe(true)

    const lastWeek = await admin.listAuditEntries({
      adminAccountId: ADMIN,
      filter: auditFilter({ dateRange: 'last-7-days' }),
      cursor: null,
      pageSize: 25,
    })
    expect(lastWeek.rows.length).toBe(19)

    const oldest = await admin.listAuditEntries({
      adminAccountId: ADMIN,
      filter: auditFilter({ sort: 'oldest' }),
      cursor: null,
      pageSize: 25,
    })
    expect(Date.parse(oldest.rows[0]?.occurredAt ?? '')).toBeLessThanOrEqual(
      Date.parse(oldest.rows[1]?.occurredAt ?? ''),
    )

    const failures = await admin.listAuditEntries({
      adminAccountId: ADMIN,
      filter: auditFilter({ search: 'permission' }),
      cursor: null,
      pageSize: 25,
    })
    expect(failures.rows.length).toBe(4)
    expect(failures.rows.every((entry) => entry.result === 'failure')).toBe(true)
  })

  it('guards administrative identity for reads and mutations', async () => {
    const admin = service()
    await expect(
      admin.listOperations({
        adminAccountId: '',
        filter: operationFilter(),
        cursor: null,
        pageSize: 25,
      }),
    ).rejects.toBeInstanceOf(AdminReadError)
    await expect(
      admin.retryOperation({ adminAccountId: ' ', operationId: 'admin-ai-failed-1' }),
    ).rejects.toBeInstanceOf(AdminMutationError)
    await expect(
      admin.getSystemHealth({ adminAccountId: '', cursor: null, pageSize: 25 }),
    ).rejects.toBeInstanceOf(AdminReadError)
    await expect(
      admin.listAuditEntries({
        adminAccountId: '',
        filter: auditFilter(),
        cursor: null,
        pageSize: 25,
      }),
    ).rejects.toBeInstanceOf(AdminReadError)
  })
})
