export const EXPORT_FILENAME_FALLBACK = 'project'

const WINDOWS_RESERVED_NAMES: Record<string, true> = {
  con: true,
  prn: true,
  aux: true,
  nul: true,
  com1: true,
  com2: true,
  com3: true,
  com4: true,
  com5: true,
  com6: true,
  com7: true,
  com8: true,
  com9: true,
  lpt1: true,
  lpt2: true,
  lpt3: true,
  lpt4: true,
  lpt5: true,
  lpt6: true,
  lpt7: true,
  lpt8: true,
  lpt9: true,
}

/** Produces a safe single path segment from the project display name. */
export function sanitizeProjectSlug(projectName: string): string {
  const normalized = projectName
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)
    .replace(/-+$/g, '')

  const fallback = normalized || EXPORT_FILENAME_FALLBACK
  if (WINDOWS_RESERVED_NAMES[fallback]) {
    return `${fallback}-project`
  }
  return fallback
}

export function safeArtifactFilename(projectName: string, suffix: string): string {
  return `${sanitizeProjectSlug(projectName)}-${suffix}.md`
}

export function packageDirectory(projectName: string): string {
  return `${sanitizeProjectSlug(projectName)}/`
}

export function packageFilename(projectName: string): string {
  return `${sanitizeProjectSlug(projectName)}-plan.zip`
}

export function combinedFilename(projectName: string): string {
  return `${sanitizeProjectSlug(projectName)}-plan.md`
}
