import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useSessionStore } from '@/stores/session'
import {
  ADMIN_CATALOG_AVAILABILITY_LABELS,
  type AdminCatalogAvailability,
  type AdminPackageSummary,
  type AdminPlanSummary,
} from '@/features/admin/domain/admin-schema'
import { ADMIN_PLAN_LABELS } from '@/features/admin/domain/admin-labels'
import { formatAdminCount, formatAdminMoney } from '@/features/admin/overview/admin-format'
import {
  useAdminPackagesQuery,
  useAdminPlansQuery,
  type AdminCatalogService,
} from '@/features/admin/hooks/use-admin-catalog'
import { AdminDataTable, type AdminTableColumn } from '@/features/admin/shared/admin-data-table'
import {
  AdminFilterSelect,
  AdminPageHeader,
  AdminSearchInput,
} from '@/features/admin/shared/admin-controls'
import { adminService as defaultAdminService } from '@/services/admin-client'
import { PackageDialog } from './package-dialog'
import { PlanDialog } from './plan-dialog'

type TabValue = 'plans' | 'packages'
type CatalogSort = 'display-order' | 'name'

const AVAILABILITY_FILTER_OPTIONS = [
  { value: '', label: 'All availability' },
  { value: 'published', label: 'Availability: Published' },
  { value: 'draft', label: 'Availability: Draft' },
  { value: 'archived', label: 'Availability: Archived' },
] as const

const SORT_OPTIONS = [
  { value: 'display-order', label: 'Display order' },
  { value: 'name', label: 'Plan name' },
] as const

function matchesCatalogFilter(
  name: string,
  availability: AdminCatalogAvailability,
  search: string,
  filterAvailability: AdminCatalogAvailability | null,
): boolean {
  if (search.trim().length > 0 && !name.toLowerCase().includes(search.trim().toLowerCase())) {
    return false
  }
  return filterAvailability === null || availability === filterAvailability
}

export function AdminPlansPage({
  adminService = defaultAdminService,
}: {
  adminService?: AdminCatalogService
}) {
  const adminAccountId = useSessionStore((state) => state.user?.id ?? null)
  const plansQuery = useAdminPlansQuery(adminAccountId, adminService)
  const packagesQuery = useAdminPackagesQuery(adminAccountId, adminService)
  const [tab, setTab] = useState<TabValue>('plans')
  const [search, setSearch] = useState('')
  const [availability, setAvailability] = useState<AdminCatalogAvailability | null>(null)
  const [sort, setSort] = useState<CatalogSort>('display-order')
  const [dialog, setDialog] = useState<
    | { kind: 'plan'; plan?: AdminPlanSummary }
    | { kind: 'package'; entry?: AdminPackageSummary }
    | null
  >(null)

  const plans = (plansQuery.data ?? [])
    .filter((plan) => matchesCatalogFilter(plan.name, plan.availability, search, availability))
    .sort((left, right) =>
      sort === 'name'
        ? left.name.localeCompare(right.name)
        : left.displayOrder - right.displayOrder,
    )

  const packages = (packagesQuery.data ?? [])
    .filter((entry) => matchesCatalogFilter(entry.name, entry.availability, search, availability))
    .sort((left, right) =>
      sort === 'name'
        ? left.name.localeCompare(right.name)
        : left.displayOrder - right.displayOrder,
    )

  const planColumns: readonly AdminTableColumn<AdminPlanSummary>[] = [
    { id: 'plan', header: 'Plan', cell: (plan) => plan.name },
    {
      id: 'price',
      header: 'Monthly price',
      cell: (plan) =>
        plan.monthlyPrice.amountMinor === 0 ? '$0' : formatAdminMoney(plan.monthlyPrice, 2),
    },
    {
      id: 'allowance',
      header: 'Monthly allowance',
      cell: (plan) =>
        `${
          plan.monthlyAllowance === null
            ? 'Not configured'
            : `${plan.monthlyAllowance} / mo`
        } — Extra usage: ${plan.extraUsageEnabled ? 'Enabled' : 'Disabled'}`,
    },
    {
      id: 'checkout',
      header: 'IDR checkout',
      cell: (plan) =>
        plan.checkoutAvailable
          ? `${plan.checkoutCurrency} ${plan.checkoutMonthlyAmount ?? '—'} / ${plan.checkoutYearlyAmount ?? '—'}`
          : 'Not configured',
    },
    { id: 'users', header: 'Users', cell: (plan) => formatAdminCount(plan.userCount) },
    {
      id: 'availability',
      header: 'Availability',
      cell: (plan) => ADMIN_CATALOG_AVAILABILITY_LABELS[plan.availability],
    },
    {
      id: 'action',
      header: 'Action',
      cell: (plan) => (
        <button
          type="button"
          onClick={() => setDialog({ kind: 'plan', plan })}
          className="font-medium text-accent-text transition-colors hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          View
        </button>
      ),
    },
  ]

  const packageColumns: readonly AdminTableColumn<AdminPackageSummary>[] = [
    { id: 'package', header: 'Package', cell: (entry) => entry.name },
    {
      id: 'price',
      header: 'One-time price',
      cell: (entry) => formatAdminMoney(entry.price, 2),
    },
    {
      id: 'plans',
      header: 'Eligible plans',
      cell: (entry) =>
        `${entry.eligiblePlanIds.map((id) => ADMIN_PLAN_LABELS[id]).join(', ')} — One-time`,
    },
    { id: 'users', header: 'Users', cell: (entry) => formatAdminCount(entry.userCount) },
    {
      id: 'availability',
      header: 'Availability',
      cell: (entry) => ADMIN_CATALOG_AVAILABILITY_LABELS[entry.availability],
    },
    {
      id: 'action',
      header: 'Action',
      cell: (entry) => (
        <button
          type="button"
          onClick={() => setDialog({ kind: 'package', entry })}
          className="font-medium text-accent-text transition-colors hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          View
        </button>
      ),
    },
  ]

  const hasFilter = search.trim().length > 0 || availability !== null

  return (
    <div className="flex w-full flex-col gap-5">
      <AdminPageHeader
        title="Plans & Pricing"
        actions={
          <Button
            size="sm"
            disabled
            title="Pricing is environment-configured by the billing server and read-only here."
          >
            {tab === 'plans' ? 'Create plan' : 'Create package'}
          </Button>
        }
      />

      <p className="-mt-3 text-[12px] leading-[16px] text-foreground-secondary">
        Plan identity, entitlements and project limits come from the shared pricing catalog; payable
        IDR amounts come from server environment configuration. Credit packages and top-ups are not
        an approved commercial capability, so this catalog is read-only.
      </p>

      <Tabs
        value={tab}
        onValueChange={(value) => {
          setTab(value === 'packages' ? 'packages' : 'plans')
          setSearch('')
          setAvailability(null)
        }}
      >
        <TabsList>
          <TabsTrigger value="plans">Plans</TabsTrigger>
          <TabsTrigger value="packages">Extra usage packages</TabsTrigger>
        </TabsList>

        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <AdminSearchInput
            label={tab === 'plans' ? 'Search plans' : 'Search extra usage packages'}
            value={search}
            onValueChange={setSearch}
            placeholder={tab === 'plans' ? 'Search plans...' : 'Search extra usage packages...'}
          />
          <AdminFilterSelect
            label="Filter by availability"
            value={availability ?? ''}
            options={AVAILABILITY_FILTER_OPTIONS}
            onValueChange={(value) =>
              setAvailability(value === '' ? null : (value as AdminCatalogAvailability))
            }
          />
          {hasFilter ? (
            <button
              type="button"
              onClick={() => {
                setSearch('')
                setAvailability(null)
              }}
              className="text-[12px] leading-[16px] font-medium text-accent-text transition-colors hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              Clear filters
            </button>
          ) : null}
          <AdminFilterSelect
            className="ml-auto"
            label="Sort catalog"
            value={sort}
            options={SORT_OPTIONS}
            onValueChange={(value) => setSort(value === 'name' ? 'name' : 'display-order')}
          />
        </div>

        <TabsContent value="plans">
          <AdminDataTable
            columns={planColumns}
            rows={plans}
            getRowId={(plan) => plan.id}
            caption="Plans and pricing"
            status={plansQuery.isPending ? 'loading' : plansQuery.isError ? 'error' : 'ready'}
            emptyState={{
              title: 'No matching plans.',
              description: 'Clear filters or create a plan.',
            }}
            errorState={{
              title: "Couldn't load plans.",
              description: 'Check your connection and retry loading the plan catalog.',
              action: (
                <Button variant="secondary" size="sm" onClick={() => void plansQuery.refetch()}>
                  Try again
                </Button>
              ),
            }}
          />
        </TabsContent>

        <TabsContent value="packages">
          <AdminDataTable
            columns={packageColumns}
            rows={packages}
            getRowId={(entry) => entry.id}
            caption="Extra usage packages"
            status={packagesQuery.isPending ? 'loading' : packagesQuery.isError ? 'error' : 'ready'}
            emptyState={{
              title: 'No matching packages.',
              description: 'Clear filters or create a package.',
            }}
            errorState={{
              title: "Couldn't load extra usage packages.",
              description: 'Check your connection and retry loading the package catalog.',
              action: (
                <Button variant="secondary" size="sm" onClick={() => void packagesQuery.refetch()}>
                  Try again
                </Button>
              ),
            }}
          />
        </TabsContent>
      </Tabs>

      {dialog?.kind === 'plan' && adminAccountId ? (
        <PlanDialog
          plan={dialog.plan}
          adminAccountId={adminAccountId}
          adminService={adminService}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog?.kind === 'package' && adminAccountId ? (
        <PackageDialog
          entry={dialog.entry}
          adminAccountId={adminAccountId}
          adminService={adminService}
          onClose={() => setDialog(null)}
        />
      ) : null}
    </div>
  )
}
