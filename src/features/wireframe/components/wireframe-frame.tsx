import { memo } from 'react'
import { cn } from '@/lib/cn'
import type {
  WireframePageSource,
  WireframeSectionSource,
  WireframeSourceSnapshot,
} from '@/features/sitemap/domain/wireframe-source'
import { computeWireframeFrameSize } from '../domain/wireframe-composer'
import type {
  WireframeLayoutType,
  WireframePage,
  WireframeSectionLayout,
} from '../domain/wireframe-schema'

export const WIREFRAME_FRAME_HEADER_PX = 28

export const WIREFRAME_LAYOUT_LABELS: Record<WireframeLayoutType, string> = {
  overview: 'Overview',
  dashboard: 'Dashboard',
  'table-list': 'Table / list',
  detail: 'Detail',
  form: 'Form',
  reporting: 'Reporting',
  'catalog-grid': 'Catalog grid',
  'calendar-scheduling': 'Calendar / scheduling',
  settings: 'Settings',
  'content-article': 'Content / article',
  authentication: 'Authentication',
  generic: 'Generic section',
}

export const WIREFRAME_LAYOUT_OPTIONS: readonly WireframeLayoutType[] = [
  'dashboard',
  'table-list',
  'detail',
  'form',
  'reporting',
  'catalog-grid',
  'calendar-scheduling',
  'settings',
  'content-article',
  'authentication',
  'generic',
]

function ShellBar({
  pageName,
  mobile,
  tablet,
}: {
  pageName: string
  mobile: boolean
  tablet: boolean
}) {
  if (mobile) {
    return (
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-neutral-200 bg-neutral-50 px-3">
        <div className="flex items-center gap-2">
          <div className="h-4 w-4 rounded-[3px] bg-neutral-500" />
          <span className="max-w-[150px] truncate text-[10px] font-semibold text-neutral-600">
            {pageName}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="h-2 w-11 rounded-full bg-neutral-300" />
          <div className="size-5 rounded-full border border-neutral-300 bg-white" />
        </div>
      </div>
    )
  }
  return (
    <div className="flex h-11 shrink-0 items-center gap-3 border-b border-neutral-200 bg-white px-5">
      <div className="flex items-center gap-2">
        <div className="h-4 w-4 rounded-[3px] bg-neutral-600" />
        <span className="max-w-[180px] truncate text-[11px] font-semibold text-neutral-600">
          {pageName}
        </span>
      </div>
      <div className="flex h-6 flex-1 items-center rounded-[4px] border border-neutral-200 bg-neutral-50 px-2 text-[9px] text-neutral-400">
        Search
      </div>
      {!tablet ? (
        <div className="flex items-center gap-2">
          <div className="h-3 w-10 rounded bg-neutral-200" />
          <div className="size-6 rounded-full border border-neutral-300 bg-neutral-100" />
        </div>
      ) : null}
      {tablet ? <div className="h-4 w-4 rounded bg-neutral-300" /> : null}
    </div>
  )
}

function SideNav({
  pageName,
  collapsed,
  compact,
}: {
  pageName: string
  collapsed: boolean
  compact: boolean
}) {
  if (compact) {
    return null
  }
  if (collapsed) {
    return (
      <aside className="flex w-[58px] shrink-0 flex-col items-center gap-3 border-r border-neutral-200 bg-neutral-50 px-2 py-4">
        <div className="size-6 rounded-[4px] bg-neutral-600" />
        {[0, 1, 2, 3].map((item) => (
          <div
            key={item}
            className={cn(
              'size-7 rounded-[4px] border border-neutral-200',
              item === 0 ? 'bg-neutral-300' : 'bg-white',
            )}
          />
        ))}
      </aside>
    )
  }
  return (
    <aside className="flex w-[166px] shrink-0 flex-col border-r border-neutral-200 bg-neutral-50 px-2.5 py-4">
      <div className="mb-4 flex items-center gap-2 px-1">
        <div className="h-4 w-4 rounded-[3px] bg-neutral-600" />
        <div className="h-2 w-20 rounded bg-neutral-300" />
      </div>
      {[
        { label: 'Overview', active: /dashboard|overview|home/i.test(pageName) },
        {
          label: 'Workspace',
          active: !/dashboard|overview|home|report|setting|admin/i.test(pageName),
        },
        { label: 'Reports', active: /report|analytics|insight/i.test(pageName) },
        { label: 'Settings', active: /setting|admin|profile|config/i.test(pageName) },
      ].map((item) => (
        <div
          key={item.label}
          className={cn(
            'mb-1 flex h-8 items-center gap-2 rounded-[4px] px-2',
            item.active ? 'bg-neutral-200' : 'bg-transparent',
          )}
        >
          <div
            className={cn(
              'size-3 rounded-[2px]',
              item.active ? 'bg-neutral-500' : 'bg-neutral-300',
            )}
          />
          <span
            className={cn(
              'text-[10px]',
              item.active ? 'font-medium text-neutral-700' : 'text-neutral-500',
            )}
          >
            {item.label}
          </span>
        </div>
      ))}
      <div className="mt-auto space-y-1.5 border-t border-neutral-200 pt-3">
        <div className="h-2 w-20 rounded bg-neutral-200" />
        <div className="h-2 w-14 rounded bg-neutral-200" />
      </div>
    </aside>
  )
}

function SectionHeading({
  section,
  title,
  compact,
}: {
  section: WireframeSectionLayout
  title: string
  compact: boolean
}) {
  return (
    <div className="mb-3 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h3
          className={cn(
            'font-semibold tracking-[-0.01em] text-neutral-800',
            compact ? 'text-[11px]' : 'text-[13px]',
          )}
        >
          {title}
        </h3>
        {section.content.description ? (
          <p
            className={cn(
              'mt-0.5 text-neutral-400',
              compact ? 'text-[9px] leading-3' : 'text-[10px] leading-4',
            )}
          >
            {section.content.description}
          </p>
        ) : null}
      </div>
      <div className="flex shrink-0 gap-1">
        <div className="h-5 w-12 rounded-[3px] border border-neutral-200 bg-white" />
        {!compact ? <div className="h-5 w-5 rounded-[3px] bg-neutral-200" /> : null}
      </div>
    </div>
  )
}

function TableListBody({
  rows,
  compact,
  showSearch = true,
}: {
  rows: number
  compact: boolean
  showSearch?: boolean
}) {
  const safeRows = Math.max(1, Math.min(8, rows))
  const columns = compact
    ? ['w-[30%]', 'w-[28%]', 'w-[20%]']
    : ['w-[16%]', 'w-[38%]', 'w-[24%]', 'w-[12%]']
  return (
    <div className="space-y-2.5">
      {showSearch ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="h-6 min-w-[140px] flex-1 rounded-[3px] border border-neutral-200 bg-neutral-50 px-2 text-[9px] leading-[22px] text-neutral-400">
            Search...
          </div>
          <div className="h-6 w-14 rounded-[3px] border border-neutral-200 bg-white" />
          {!compact ? (
            <div className="h-6 w-16 rounded-[3px] border border-neutral-200 bg-white" />
          ) : null}
        </div>
      ) : null}
      <div className="overflow-hidden rounded-[4px] border border-neutral-200 bg-white">
        <div className="flex items-center gap-3 border-b border-neutral-200 bg-neutral-50 px-2.5 py-2">
          {columns.map((width, index) => (
            <div key={index} className={cn('h-2 rounded bg-neutral-300', width)} />
          ))}
        </div>
        {Array.from({ length: safeRows }).map((_, row) => (
          <div
            key={row}
            className={cn(
              'flex items-center gap-3 px-2.5',
              compact ? 'h-7' : 'h-8',
              row > 0 ? 'border-t border-neutral-100' : '',
            )}
          >
            {columns.map((width, index) => (
              <div
                key={index}
                className={cn(
                  'h-[6px] rounded',
                  width,
                  index === columns.length - 1 ? 'bg-neutral-200' : 'bg-neutral-200/80',
                )}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

function ReportingBody({ rows, compact }: { rows: number; compact: boolean }) {
  const safeRows = Math.max(1, Math.min(7, rows))
  return (
    <div className="space-y-3">
      {!compact ? (
        <div className="grid grid-cols-3 gap-2">
          {[0, 1, 2].map((metric) => (
            <div
              key={metric}
              className="rounded-[4px] border border-neutral-200 bg-white px-3 py-2.5"
            >
              <div className="h-2 w-12 rounded bg-neutral-200" />
              <div className="mt-2 h-3 w-14 rounded bg-neutral-500" />
              <div className="mt-1.5 h-1.5 w-10 rounded bg-neutral-300" />
            </div>
          ))}
        </div>
      ) : null}
      <div className="rounded-[4px] border border-neutral-200 bg-white p-3">
        <div className="mb-3 flex items-center justify-between">
          <div className="h-2 w-24 rounded bg-neutral-300" />
          <div className="h-4 w-14 rounded-[3px] border border-neutral-200 bg-neutral-50" />
        </div>
        <div className="flex h-28 items-end gap-2 border-b border-l border-neutral-200 px-2 pt-2">
          {Array.from({ length: safeRows + 1 }).map((_, index) => (
            <div
              key={index}
              className={cn(
                'flex-1 rounded-t-[2px] bg-neutral-300',
                index % 3 === 0 ? 'bg-neutral-400' : '',
              )}
              style={{ height: `${28 + ((index * 17) % 58)}%` }}
            />
          ))}
        </div>
      </div>
      <div className={cn('grid gap-2', compact ? 'grid-cols-1' : 'grid-cols-2')}>
        <div className="rounded-[4px] border border-neutral-200 bg-white p-2.5">
          <div className="mb-2 h-2 w-20 rounded bg-neutral-300" />
          <div className="flex h-12 items-end gap-1.5">
            {[35, 60, 48, 78, 52, 70].map((height, index) => (
              <div
                key={index}
                className="flex-1 rounded-t-[2px] bg-neutral-200"
                style={{ height: `${height}%` }}
              />
            ))}
          </div>
        </div>
        <div className="rounded-[4px] border border-neutral-200 bg-white p-2.5">
          <div className="mb-2 h-2 w-20 rounded bg-neutral-300" />
          <div className="space-y-1.5">
            {[0, 1, 2, 3].map((row) => (
              <div key={row} className="flex items-center gap-2">
                <div className="size-4 rounded-full border border-neutral-200 bg-neutral-100" />
                <div className="h-2 flex-1 rounded bg-neutral-200" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

function CalendarBody({ compact }: { compact: boolean }) {
  return (
    <div
      className={cn(
        'grid gap-2.5',
        compact ? 'grid-cols-1' : 'grid-cols-[minmax(0,1.3fr)_minmax(0,0.7fr)]',
      )}
    >
      <div className="rounded-[4px] border border-neutral-200 bg-white p-2.5">
        <div className="mb-2 flex items-center justify-between">
          <div className="h-2.5 w-20 rounded bg-neutral-400" />
          <div className="flex gap-1">
            <div className="size-5 rounded-[3px] border border-neutral-200" />
            <div className="size-5 rounded-[3px] border border-neutral-200" />
          </div>
        </div>
        <div className="grid grid-cols-5 gap-1">
          {Array.from({ length: 20 }).map((_, day) => (
            <div
              key={day}
              className={cn(
                'h-7 rounded-[3px] border border-neutral-200',
                day === 8 ? 'bg-neutral-300' : 'bg-neutral-50',
              )}
            />
          ))}
        </div>
      </div>
      <div className="rounded-[4px] border border-neutral-200 bg-white p-2.5">
        <div className="mb-2 h-2.5 w-16 rounded bg-neutral-400" />
        <div className="space-y-1.5">
          {[0, 1, 2, 3].map((slot) => (
            <div key={slot} className="h-6 rounded-[3px] border border-neutral-200 bg-neutral-50" />
          ))}
        </div>
      </div>
    </div>
  )
}

function FormBody({ section, compact }: { section: WireframeSectionLayout; compact: boolean }) {
  const isAuth = section.layoutType === 'authentication'
  if (isAuth) {
    return (
      <div className="mx-auto w-full max-w-[360px] rounded-[5px] border border-neutral-200 bg-white p-5">
        <div className="mb-4 h-3 w-28 rounded bg-neutral-500" />
        <div className="space-y-3">
          {[0, 1].map((field) => (
            <div key={field}>
              <div className="mb-1 h-2 w-16 rounded bg-neutral-300" />
              <div className="h-8 rounded-[3px] border border-neutral-200 bg-neutral-50" />
            </div>
          ))}
          <div className="h-8 rounded-[3px] bg-neutral-400" />
          <div className="mx-auto h-2 w-24 rounded bg-neutral-200" />
        </div>
      </div>
    )
  }
  return (
    <div className="space-y-3">
      <div className={cn('grid gap-3', compact ? 'grid-cols-1' : 'grid-cols-2')}>
        {[0, 1, 2, 3].map((field) => (
          <div key={field}>
            <div className="mb-1 h-2 w-16 rounded bg-neutral-300" />
            <div className="h-7 rounded-[3px] border border-neutral-200 bg-white" />
          </div>
        ))}
      </div>
      <div>
        <div className="mb-1 h-2 w-20 rounded bg-neutral-300" />
        <div className="h-16 rounded-[3px] border border-neutral-200 bg-white" />
      </div>
      <div className="flex justify-end gap-2">
        <div className="h-7 w-16 rounded-[3px] border border-neutral-200 bg-white" />
        <div className="h-7 w-20 rounded-[3px] bg-neutral-400" />
      </div>
    </div>
  )
}

function DetailBody({ title, compact }: { title: string; compact: boolean }) {
  if (/conversation|comment|message|activity|timeline/i.test(title)) {
    return (
      <div className="space-y-2">
        {[0, 1, 2].map((message) => (
          <div
            key={message}
            className={cn(
              'flex gap-2 rounded-[4px] border border-neutral-200 bg-white p-2',
              compact ? 'flex-col' : 'flex-row',
            )}
          >
            <div className="size-6 shrink-0 rounded-full bg-neutral-200" />
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="h-2 w-20 rounded bg-neutral-300" />
              <div className="h-2 w-full rounded bg-neutral-100" />
              <div className="h-2 w-3/4 rounded bg-neutral-100" />
            </div>
          </div>
        ))}
        <div className="flex h-8 items-center justify-between rounded-[3px] border border-neutral-200 bg-white px-2">
          <div className="h-2 w-28 rounded bg-neutral-200" />
          <div className="size-5 rounded-[3px] bg-neutral-300" />
        </div>
      </div>
    )
  }
  return (
    <div className="grid gap-3">
      {!compact ? (
        <div className="flex gap-2 border-b border-neutral-200 pb-2">
          {['Details', 'Notes', 'History'].map((tab, index) => (
            <div
              key={tab}
              className={cn(
                'h-6 rounded-[3px] px-3 text-[9px] leading-6',
                index === 0
                  ? 'bg-neutral-200 text-neutral-700'
                  : 'border border-neutral-200 bg-white text-neutral-400',
              )}
            >
              {tab}
            </div>
          ))}
        </div>
      ) : null}
      <div className={cn('grid gap-2', compact ? 'grid-cols-1' : 'grid-cols-2')}>
        {[0, 1, 2, 3].map((item) => (
          <div key={item} className="rounded-[4px] border border-neutral-200 bg-white p-2.5">
            <div className="mb-1 h-2 w-16 rounded bg-neutral-300" />
            <div className="h-2 w-3/4 rounded bg-neutral-100" />
          </div>
        ))}
      </div>
    </div>
  )
}

function CatalogBody({ rows, compact }: { rows: number; compact: boolean }) {
  const count = Math.max(3, Math.min(8, rows + 2))
  return (
    <div className={cn('grid gap-2.5', compact ? 'grid-cols-1' : 'grid-cols-3')}>
      {Array.from({ length: count }).map((_, card) => (
        <div key={card} className="rounded-[4px] border border-neutral-200 bg-white p-2.5">
          <div className="mb-2 h-20 rounded-[3px] bg-neutral-100" />
          <div className="mb-1.5 h-2 w-3/4 rounded bg-neutral-300" />
          <div className="flex items-center justify-between">
            <div className="h-2 w-10 rounded bg-neutral-200" />
            <div className="h-4 w-10 rounded-[2px] bg-neutral-200" />
          </div>
        </div>
      ))}
    </div>
  )
}

function GenericBody({ rows }: { rows: number }) {
  const safeRows = Math.max(1, Math.min(6, rows))
  return (
    <div className="space-y-2">
      {Array.from({ length: safeRows }).map((_, row) => (
        <div
          key={row}
          className="flex h-8 items-center gap-2 rounded-[4px] border border-neutral-200 bg-white px-2.5"
        >
          <div className="size-3 rounded-[2px] border border-neutral-200 bg-neutral-100" />
          <div className="h-2 w-1/3 rounded bg-neutral-200" />
          <div className="ml-auto h-2 w-12 rounded bg-neutral-100" />
        </div>
      ))}
    </div>
  )
}

function SectionBody({
  section,
  title,
  compact,
}: {
  section: WireframeSectionLayout
  title: string
  compact: boolean
}) {
  const rows = section.content.placeholder.rows ?? 3
  if (/search|filter/i.test(title) && section.layoutType === 'form') {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <div className="h-7 min-w-[180px] flex-1 rounded-[3px] border border-neutral-200 bg-white px-2 text-[9px] leading-[26px] text-neutral-400">
          Search...
        </div>
        {['Status', 'Priority', 'Assignee'].map((filter) => (
          <div
            key={filter}
            className="flex h-7 items-center gap-1.5 rounded-[3px] border border-neutral-200 bg-white px-2 text-[9px] text-neutral-500"
          >
            {filter}
            <div className="size-2 rounded-[1px] bg-neutral-300" />
          </div>
        ))}
      </div>
    )
  }
  switch (section.layoutType) {
    case 'table-list':
      return <TableListBody rows={rows} compact={compact} />
    case 'reporting':
      return <ReportingBody rows={rows} compact={compact} />
    case 'form':
    case 'authentication':
      return <FormBody section={section} compact={compact} />
    case 'detail':
    case 'content-article':
      return <DetailBody title={title} compact={compact} />
    case 'catalog-grid':
      return <CatalogBody rows={rows} compact={compact} />
    case 'calendar-scheduling':
      return <CalendarBody compact={compact} />
    default:
      return <GenericBody rows={rows} />
  }
}

function PageTop({
  page,
  source,
  compact,
  narrow,
}: {
  page: WireframePage
  source: WireframePageSource
  compact: boolean
  narrow: boolean
}) {
  if (page.layout === 'authentication') {
    return (
      <div className="flex flex-col items-center justify-center gap-2 border-b border-neutral-200 bg-neutral-50 py-6">
        <div className="size-8 rounded-[6px] bg-neutral-500" />
        <div className="text-[12px] font-semibold text-neutral-700">{source.name}</div>
        <div className="h-2 w-40 rounded bg-neutral-200" />
      </div>
    )
  }
  if (page.layout === 'dashboard') {
    return (
      <div className={cn('mb-4 flex items-start justify-between gap-3')}>
        <div>
          <h2
            className={cn(
              'font-semibold tracking-[-0.02em] text-neutral-900',
              compact ? 'text-[15px]' : 'text-[22px]',
            )}
          >
            {source.name}
          </h2>
          {source.description ? (
            <p className="mt-1 max-w-[520px] text-[10px] leading-4 text-neutral-400">
              {source.description}
            </p>
          ) : null}
        </div>
        {!narrow ? <div className="h-7 w-20 rounded-[3px] bg-neutral-300" /> : null}
      </div>
    )
  }
  return (
    <div className="mb-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          {page.layout === 'detail' ? (
            <span className="text-[11px] text-neutral-400">← Back</span>
          ) : null}
          <h2
            className={cn(
              'truncate font-semibold tracking-[-0.02em] text-neutral-900',
              compact ? 'text-[15px]' : 'text-[21px]',
            )}
          >
            {source.name}
          </h2>
          {page.layout === 'detail' ? (
            <span className="rounded-[3px] border border-neutral-200 bg-neutral-50 px-1.5 py-0.5 text-[9px] text-neutral-500">
              Status
            </span>
          ) : null}
        </div>
        {!narrow ? <div className="h-7 w-24 rounded-[3px] bg-neutral-300" /> : null}
      </div>
      {source.description ? (
        <p className="mt-1 max-w-[600px] text-[10px] leading-4 text-neutral-400">
          {source.description}
        </p>
      ) : null}
    </div>
  )
}

function DashboardStats({ compact }: { compact: boolean }) {
  return (
    <div className={cn('mb-4 grid gap-2.5', compact ? 'grid-cols-2' : 'grid-cols-3')}>
      {['Summary', 'In progress', 'Completed'].map((label, index) => (
        <div key={label} className="rounded-[4px] border border-neutral-200 bg-white px-3 py-2.5">
          <div className="text-[9px] text-neutral-400">{label}</div>
          <div
            className={cn(
              'mt-1 h-3 w-12 rounded',
              index === 0 ? 'bg-neutral-500' : 'bg-neutral-300',
            )}
          />
        </div>
      ))}
    </div>
  )
}

export interface WireframeFrameProps {
  page: WireframePage
  source: WireframePageSource
  snapshot: WireframeSourceSnapshot
  selected: boolean
  selectedSectionId: string | null
  panMode: boolean
  onSelect: (pageId: string) => void
  onSelectSection: (pageId: string, sectionId: string) => void
}

export const WireframeFrame = memo(function WireframeFrame({
  page,
  source,
  snapshot,
  selected,
  selectedSectionId,
  panMode,
  onSelect,
  onSelectSection,
}: WireframeFrameProps) {
  const size = computeWireframeFrameSize(page.device, page.layout)
  const isMobile = page.device === 'mobile'
  const isTablet = page.device === 'tablet'
  const compact = isMobile || isTablet
  const currentSections = new Map(
    page.sectionLayouts.map((section) => [section.sectionId, section]),
  )
  const orderedSources: WireframeSectionSource[] = [...source.sections].sort(
    (a, b) => a.order - b.order || a.id.localeCompare(b.id),
  )
  const sections = orderedSources
    .map((sectionSource) => {
      const layout = currentSections.get(sectionSource.id)
      if (!layout) return null
      return { source: sectionSource, layout }
    })
    .filter(
      (entry): entry is { source: WireframeSectionSource; layout: WireframeSectionLayout } =>
        entry !== null,
    )
  const showSideNav =
    !isMobile &&
    page.layout !== 'authentication' &&
    page.layout !== 'content-article' &&
    page.layout !== 'catalog-grid'
  const pagesCount = snapshot.pages.length

  return (
    <article
      data-testid="wireframe-frame"
      data-frame-id={page.pageId}
      data-wireframe-page-id={page.pageId}
      data-device={page.device}
      data-layout={page.layout}
      aria-label={`Wireframe frame ${source.name}`}
      className="absolute cursor-default select-none"
      style={{
        left: page.position?.x ?? 96,
        top: page.position?.y ?? 96,
        width: size.width,
        height: size.height + WIREFRAME_FRAME_HEADER_PX,
      }}
      onPointerDown={(event) => {
        if (panMode) return
        event.stopPropagation()
        onSelect(page.pageId)
      }}
      onClick={(event) => {
        if (panMode) return
        event.stopPropagation()
        onSelect(page.pageId)
      }}
    >
      <div
        data-testid={`wireframe-header-${page.pageId}`}
        className="flex h-7 items-center gap-1.5 px-0.5"
      >
        <button
          type="button"
          aria-label={`Select frame ${source.name}`}
          aria-pressed={selected}
          onClick={(event) => {
            if (panMode) return
            event.stopPropagation()
            onSelect(page.pageId)
          }}
          className="flex min-w-0 items-center gap-1.5 rounded-[4px] text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <span
            data-wireframe-page-icon=""
            aria-hidden="true"
            className="block size-3 shrink-0 rounded-[2px] border border-neutral-400 bg-neutral-200"
          />
          <span className="truncate text-[12px] font-semibold text-foreground">{source.name}</span>
          <span className="truncate text-[11px] text-foreground-muted">{source.slug}</span>
        </button>
        {pagesCount > 1 ? (
          <span className="ml-auto rounded-[3px] bg-surface-subtle px-1 text-[9px] text-foreground-muted">
            {page.device}
          </span>
        ) : null}
      </div>
      <div
        data-testid={`wireframe-surface-${page.pageId}`}
        className={cn(
          'relative flex flex-col overflow-hidden border bg-white text-neutral-900',
          selected ? 'border-accent' : 'border-neutral-300/90',
        )}
        style={{
          width: size.width,
          height: size.height,
          boxShadow: selected ? '0 0 0 1px var(--accent)' : '0 1px 2px rgb(0 0 0 / 0.06)',
        }}
      >
        <ShellBar pageName={source.name} mobile={isMobile} tablet={isTablet} />
        <div className={cn('flex min-h-0 flex-1', isMobile ? 'flex-col' : 'flex-row')}>
          {showSideNav ? (
            <SideNav pageName={source.name} collapsed={isTablet} compact={isMobile} />
          ) : null}
          <main
            className={cn(
              'min-w-0 flex-1 overflow-hidden bg-neutral-50/60',
              isMobile ? 'px-3 py-4' : isTablet ? 'px-5 py-5' : 'px-7 py-6',
            )}
          >
            <PageTop page={page} source={source} compact={compact} narrow={isTablet || isMobile} />
            {page.layout === 'dashboard' ? <DashboardStats compact={compact} /> : null}

            {sections.length === 0 ? (
              <div className="flex h-[220px] items-center justify-center rounded-[5px] border border-dashed border-neutral-300 bg-white text-[11px] text-neutral-400">
                No sections in this page
              </div>
            ) : (
              <div className="space-y-3">
                {sections.map(({ source: sectionSource, layout }) => {
                  const isSelected = selectedSectionId === sectionSource.id
                  return (
                    <section
                      key={sectionSource.id}
                      data-testid={`wireframe-section-${sectionSource.id}`}
                      data-wireframe-section-id={sectionSource.id}
                      data-layout-type={layout.layoutType}
                      aria-label={`Section ${sectionSource.title}`}
                      role="button"
                      tabIndex={panMode ? -1 : 0}
                      className={cn(
                        'rounded-[4px] border bg-white p-3 focus-visible:outline-2 focus-visible:outline-accent',
                        isSelected
                          ? 'border-accent outline-1 outline-offset-1 outline-accent'
                          : 'border-neutral-200',
                      )}
                      onPointerDown={(event) => {
                        if (panMode) return
                        event.stopPropagation()
                        onSelectSection(page.pageId, sectionSource.id)
                      }}
                      onClick={(event) => {
                        if (panMode) return
                        event.stopPropagation()
                        onSelectSection(page.pageId, sectionSource.id)
                      }}
                      onKeyDown={(event) => {
                        if (panMode || event.target !== event.currentTarget) return
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault()
                          event.stopPropagation()
                          onSelectSection(page.pageId, sectionSource.id)
                        }
                      }}
                    >
                      <SectionHeading
                        section={layout}
                        title={sectionSource.title}
                        compact={compact}
                      />
                      <SectionBody section={layout} title={sectionSource.title} compact={compact} />
                    </section>
                  )
                })}
              </div>
            )}
          </main>
        </div>
      </div>
    </article>
  )
})
