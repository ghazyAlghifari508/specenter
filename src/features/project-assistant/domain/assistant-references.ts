/** An internal identifier and the words the user knows the same item by. */
export interface InternalReference {
  id: string
  label: string
}

/** Generated identifiers carry a separator or digits; a plain word never counts. */
const INTERNAL_ID = /^(?=.{8,}$)(?=.*[\d_:])[\w:.-]+$/

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Names items the way the workspace shows them. A model reads ids from the
 * project material and can repeat them in its answer, where they mean nothing.
 */
export function replaceInternalReferences(
  message: string,
  references: readonly InternalReference[],
): string {
  // Longest first, so an id that starts another one never rewrites part of it.
  const known = references
    .filter((reference) => INTERNAL_ID.test(reference.id) && reference.label.trim())
    .sort((left, right) => right.id.length - left.id.length)
  return known.reduce((text, reference) => {
    const label = reference.label.trim()
    const id = escapeRegExp(reference.id)
    const afterTitle = new RegExp(`(${escapeRegExp(label)}["”']?)\\s*\\(\`?${id}\`?\\)`, 'g')
    const alone = new RegExp(`(\`?)(?<![\\w-])${id}(?![\\w-]|:\\w)\\1`, 'g')
    return text.replace(afterTitle, '$1').replace(alone, () => label)
  }, message)
}
