export function formatMinorAsMajorInput(amountMinor: number): string {
  return (amountMinor / 100).toFixed(2)
}

/** Returns null for a non-finite or negative amount. */
export function parseMajorInputToMinor(raw: string): number | null {
  const value = Number(raw)
  if (!Number.isFinite(value) || value < 0) {
    return null
  }
  return Math.round(value * 100)
}

export function formatCountLabel(count: number, singular: string): string {
  return `${count} ${count === 1 ? singular : `${singular}s`}`
}
