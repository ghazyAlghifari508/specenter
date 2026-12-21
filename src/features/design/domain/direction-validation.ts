import { ProjectDesignDirectionSchema, type ProjectDesignDirection } from '@/schemas/design'

/**
 * Validates a Design Direction as untrusted project data.
 *
 * Direction values are interpolated into the deterministic frame CSS, so this
 * boundary rejects executable CSS and unbounded payloads instead of trusting the
 * schema's structural types alone. A deterministic default is never relabelled
 * as AI-generated here.
 */

const MAX_GUIDELINES = 20
const MAX_GUIDELINE_LENGTH = 300
const MAX_TOKENS = 60
const MAX_TOKEN_NAME_LENGTH = 60
const MAX_TOKEN_VALUE_LENGTH = 200
const MAX_TYPOGRAPHY_LENGTH = 120
const MAX_PRESET_LENGTH = 80
const MAX_DIRECTION_ID_LENGTH = 200

const SAFE_COLOR = /^(#[0-9a-f]{3,8}|[a-z]{1,24})$/i
const SAFE_FONT_FAMILY = /^[a-z0-9\s\-,'"]{1,120}$/i
const SAFE_PRESET = /^[a-z0-9][a-z0-9._-]*$/i
const SAFE_TOKEN_NAME = /^[a-z][a-z0-9-]*$/i
const UNSAFE_TOKEN_VALUE =
  /(?:url\s*\(|@|expression\s*\(|javascript:|behavior\s*:|-moz-binding|[{}<>;])/i

export type DesignDirectionValidation =
  | { ok: true; direction: ProjectDesignDirection }
  | { ok: false; errors: string[] }

export function validateDesignDirection(input: unknown): DesignDirectionValidation {
  const parsed = ProjectDesignDirectionSchema.safeParse(input)
  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.slice(0, 8).map((issue) => issue.message),
    }
  }
  const direction = parsed.data
  const errors: string[] = []
  if (direction.id.length > MAX_DIRECTION_ID_LENGTH) errors.push('Direction id is too long.')
  if (direction.designSystemPreset.length > MAX_PRESET_LENGTH) {
    errors.push('Design system preset is too long.')
  }
  if (!SAFE_PRESET.test(direction.designSystemPreset)) {
    errors.push('Design system preset has unsupported characters.')
  }
  if (direction.websiteTemplate !== null) {
    if (direction.websiteTemplate.length > MAX_PRESET_LENGTH) {
      errors.push('Website template is too long.')
    } else if (!SAFE_PRESET.test(direction.websiteTemplate)) {
      errors.push('Website template has unsupported characters.')
    }
  }
  for (const [key, value] of Object.entries(direction.typography)) {
    if (value.length > MAX_TYPOGRAPHY_LENGTH || !SAFE_FONT_FAMILY.test(value)) {
      errors.push(`Typography ${key} is invalid.`)
    }
  }
  for (const [key, value] of Object.entries(direction.colorPalette)) {
    if (!SAFE_COLOR.test(value)) errors.push(`Color ${key} is invalid.`)
  }
  const tokenEntries = Object.entries(direction.tokens)
  if (tokenEntries.length > MAX_TOKENS) errors.push('Too many design tokens.')
  for (const [name, value] of tokenEntries) {
    if (name.length > MAX_TOKEN_NAME_LENGTH || !SAFE_TOKEN_NAME.test(name)) {
      errors.push(`Token name "${name.slice(0, 40)}" is invalid.`)
      continue
    }
    if (value.length > MAX_TOKEN_VALUE_LENGTH || UNSAFE_TOKEN_VALUE.test(value)) {
      errors.push(`Token "${name}" has an unsafe or oversized value.`)
    }
  }
  if (direction.guidelines.length > MAX_GUIDELINES) errors.push('Too many guidelines.')
  for (const guideline of direction.guidelines) {
    if (guideline.length > MAX_GUIDELINE_LENGTH) {
      errors.push('A guideline is too long.')
      break
    }
  }
  return errors.length > 0 ? { ok: false, errors: errors.slice(0, 12) } : { ok: true, direction }
}
