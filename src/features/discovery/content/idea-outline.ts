/**
 * Reads who an idea names and what it says they do, for ideas that no prepared
 * question bank describes. Deterministic: the server rebuilds the same baseline
 * questions from the same idea and rejects a client list that differs.
 */
export interface IdeaActorOutline {
  actor: string
  capabilities: string[]
}

const CAPABILITY_VERBS =
  'add|approve|archive|assign|book|browse|cancel|check|choose|compare|complete|configure|create|delete|discover|download|edit|export|filter|find|generate|import|inspect|invite|log|look|manage|mark|monitor|order|organize|pay|plan|publish|receive|record|request|reserve|review|save|schedule|search|see|send|set|share|submit|track|update|upload|view'
const STARTS_WITH_VERB = new RegExp(`^(${CAPABILITY_VERBS})\\b`, 'i')
// "and" separates two capabilities only when another action follows it, so
// "destination and travel dates" stays one capability.
const CAPABILITY_BREAK = new RegExp(
  `,\\s*(?:and\\s+)?|\\s+and\\s+(?=(?:${CAPABILITY_VERBS})\\b)`,
  'i',
)
const MODAL =
  /\b(?:should be able to|must be able to|will be able to|needs? to be able to|can|should|must|needs? to|wants? to|may|will)\b/i
const NOT_A_PERSON = /^(?:it|app|application|system|product|platform|this|they|we|you|i)$/i

function capitalize(value: string): string {
  return `${value.charAt(0).toUpperCase()}${value.slice(1)}`
}

function actorName(prefix: string): string | null {
  const phrase =
    prefix
      .split(/,|\b(?:where|which|so that|that|and)\b/i)
      .at(-1)
      ?.trim()
      .replace(/^(?:the|all|our|their)\s+/i, '') ?? ''
  if (!phrase || NOT_A_PERSON.test(phrase) || phrase.split(/\s+/).length > 3) return null
  return capitalize(phrase)
}

function capabilityPhrases(list: string): string[] {
  const phrases: string[] = []
  let verb: string | null = null
  for (const part of list.split(CAPABILITY_BREAK)) {
    const text = part.trim()
    if (!text || /\b(?:no|not|without|never)\b/i.test(text)) continue
    const own = STARTS_WITH_VERB.exec(text)?.[1]
    if (own) verb = own.toLowerCase()
    else if (!verb) continue
    const phrase = own ? text : `${verb} ${text}`
    if (phrase.split(/\s+/).length <= 10) phrases.push(capitalize(phrase))
  }
  return phrases
}

// "Create a mobile app for …" asks for the product; it is not one of its actions.
const PRODUCT_REQUEST =
  /^(?:create|generate)\s+(?:a|an|the|me|us)\s+(?:[\w-]+\s+){0,4}(?:app|application|website|site|system|platform|tool|portal|dashboard|store|marketplace)\b/i

/** Actions written as instructions, such as "Add plants, see which are due". */
export function listedActions(ideaText: string): string[] {
  return ideaText.split(/[.!?;:]+/).flatMap((sentence) => {
    const text = sentence.trim()
    if (!STARTS_WITH_VERB.test(text) || PRODUCT_REQUEST.test(text)) return []
    return capabilityPhrases(text)
  })
}

/** Whether words taken from the idea name a thing, not a goal or an action. */
export function isNounPhrase(phrase: string): boolean {
  return (
    !/\s(?:to|who|that)\s/i.test(phrase) &&
    !STARTS_WITH_VERB.test(phrase) &&
    !/^\w+ing\s+(?:my|your|their|our|a|an|the)\b/i.test(phrase)
  )
}

export function outlineIdea(ideaText: string): IdeaActorOutline[] {
  return ideaText.split(/[.!?;]+/).flatMap((sentence) => {
    const modal = MODAL.exec(sentence)
    if (!modal) return []
    const actor = actorName(sentence.slice(0, modal.index))
    const capabilities = capabilityPhrases(sentence.slice(modal.index + modal[0].length))
    return actor && capabilities.length > 0 ? [{ actor, capabilities }] : []
  })
}
