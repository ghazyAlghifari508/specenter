import type { Money } from '@/features/billing/domain/billing-schema'

const countFormatter = new Intl.NumberFormat('en-US')
const dateFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
})

/**
 * Minor-unit digits for a currency (IDR: 0, USD: 2). Unknown codes fall back
 * to two decimals rather than throwing.
 */
function minorUnitDigits(currency: string): number {
  try {
    return (
      new Intl.NumberFormat('en-US', { style: 'currency', currency }).resolvedOptions()
        .maximumFractionDigits ?? 2
    )
  } catch {
    return 2
  }
}

/**
 * Formats integer minor units without floating-point arithmetic.
 * Metric and chart values omit cents when the amount is whole; transaction
 * tables always show two decimals. Currencies without a minor unit (IDR) are
 * never divided by 100.
 */
export function formatAdminMoney(money: Money, minimumFractionDigits = 0): string {
  const minorDigits = minorUnitDigits(money.currency)
  const divisor = 10 ** minorDigits
  const digits =
    money.amountMinor % divisor === 0
      ? Math.min(minimumFractionDigits, minorDigits)
      : minorDigits
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: money.currency,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(money.amountMinor / divisor)
}

export function formatAdminCount(value: number): string {
  return countFormatter.format(value)
}

export function formatAdminDate(isoDate: string): string {
  return dateFormatter.format(new Date(isoDate))
}

/** `Nov 15, 2026 – Dec 15, 2026` (en dash) or `—` when a boundary is missing. */
export function formatAdminDateRange(startIso: string | null, endIso: string | null): string {
  if (!startIso || !endIso) {
    return '—'
  }
  return `${formatAdminDate(startIso)} – ${formatAdminDate(endIso)}`
}

/** `YYYY-MM-DD` value for a native date input, in UTC. */
export function toAdminDateInputValue(isoDate: string | null): string {
  return isoDate ? isoDate.slice(0, 10) : ''
}

/** UTC midnight of the chosen calendar day; empty input returns an empty string. */
export function fromAdminDateInputValue(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return ''
  }
  return new Date(`${value}T00:00:00.000Z`).toISOString()
}

const dateTimeFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'UTC',
})

export function formatAdminDateTime(isoDate: string): string {
  return dateTimeFormatter.format(new Date(isoDate))
}
