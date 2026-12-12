import type {
  ProjectAssistantConversation,
  ProjectAssistantMessage,
  ProjectAssistantState,
} from '@/schemas/project-assistant'

export const NEW_CHAT_TITLE = 'New chat'

const MAX_TITLE_WORDS = 7
const MAX_TITLE_LENGTH = 60

const GENERIC_TITLE_PATTERN =
  /^(?:conversation|session|new conversation|new chat|untitled(?: conversation)?|chat)(?:\s*\d+)?$/i

const GREETING_WORDS: Record<string, true> = {
  hi: true,
  hello: true,
  halo: true,
  hai: true,
  hey: true,
  hallo: true,
  heya: true,
  hye: true,
}

const ARTIFACT_COMMAND_WORDS: Record<string, true> = {
  prd: true,
  spec: true,
  ac: true,
  tasks: true,
  task: true,
}

// Leading conversational filler removed before a title is derived. Phrases are
// tried longest-first and only at the start of the message, so meaningful
// wording inside the request itself is never rewritten.
const LEADING_FILLER_PHRASES = [
  'can you help me to',
  'could you help me to',
  'please help me to',
  'tolong bantu saya untuk',
  'mohon bantuannya untuk',
  'mohon bantuan untuk',
  'tolong bantu saya',
  'bantu saya untuk',
  'saya ingin agar',
  'i want you to',
  'i would like to',
  "i'd like to",
  'bisakah kamu',
  'bisakah anda',
  'bisa tolong',
  'boleh tolong',
  'coba tolong',
  'can you please',
  'could you please',
  'help me to',
  'i want to',
  'i need to',
  'i wish to',
  'bantu saya',
  'saya ingin',
  'aku ingin',
  'saya mau',
  'aku mau',
  'mohon bantu',
  'can you',
  'could you',
  'will you',
  'would you',
  'help me',
  'i want',
  'i would like',
  'i need',
  "let's",
  'tolong',
  'mohon',
  'please',
].sort((left, right) => right.length - left.length)

// Standalone words that add no topic information inside a title.
const REMOVED_TITLE_WORDS: Record<string, true> = {
  the: true,
  a: true,
  an: true,
  pada: true,
  apakah: true,
}

// Leading Indonesian action verbs nominalized so titles read as topics rather
// than instructions, e.g. "Perbaiki validasi" -> "Perbaikan validasi".
const INDONESIAN_VERB_TITLES: Record<string, string> = {
  perbaiki: 'Perbaikan',
  tambahkan: 'Penambahan',
  buat: 'Pembuatan',
  ubah: 'Perubahan',
  hapus: 'Penghapusan',
  periksa: 'Pemeriksaan',
  cek: 'Pemeriksaan',
  jelaskan: 'Penjelasan',
  ringkas: 'Ringkasan',
}

const TRAILING_TITLE_WORDS: Record<string, true> = {
  with: true,
  for: true,
  to: true,
  of: true,
  and: true,
  or: true,
  the: true,
  a: true,
  an: true,
  di: true,
  ke: true,
  dari: true,
  untuk: true,
  pada: true,
  dan: true,
  atau: true,
  yang: true,
}

export function isGenericConversationTitle(title: string): boolean {
  const normalized = title
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[.:]+$/, '')
  return GENERIC_TITLE_PATTERN.test(normalized)
}

/**
 * Derives a concise contextual title from a submitted user message using only
 * deterministic text normalization (no AI request). Returns null when the
 * message carries no meaningful topic yet (greetings, artifact commands only),
 * so callers keep the temporary "New chat" title.
 */
export function deriveConversationTitle(message: string): string | null {
  const withoutFormatting = message
    .replace(/\s+/g, ' ')
    .replace(/(\*\*|__|`|~~)/g, '')
    .trim()
  if (!withoutFormatting) return null

  for (const segment of withoutFormatting.split(/[.!?]+/)) {
    const words = toTitleWords(segment)
    if (words.length >= 2) return formatTitleWords(words)
  }
  return null
}

export function deriveConversationTitleFromMessages(
  messages: readonly Pick<ProjectAssistantMessage, 'role' | 'content'>[],
): string | null {
  for (const message of messages) {
    if (message.role !== 'user') continue
    const title = deriveConversationTitle(message.content)
    if (title) return title
  }
  return null
}

export function resolveConversationTitle(
  conversation: Pick<ProjectAssistantConversation, 'title' | 'messages'>,
): string {
  if (!isGenericConversationTitle(conversation.title)) return conversation.title
  return deriveConversationTitleFromMessages(conversation.messages) ?? NEW_CHAT_TITLE
}

/**
 * Replaces legacy generic titles (e.g. "Conversation 2") with titles derived
 * from each conversation's own first meaningful message. Meaningful titles,
 * ids, messages, timestamps, and array order are preserved; the update is
 * idempotent and returns the original state reference when nothing changes.
 */
export function normalizeLegacyConversationTitles(
  state: ProjectAssistantState,
): ProjectAssistantState {
  let changed = false
  const conversations = state.conversations.map((conversation) => {
    const title = resolveConversationTitle(conversation)
    if (title === conversation.title) return conversation
    changed = true
    return { ...conversation, title }
  })
  return changed ? { ...state, conversations } : state
}

export function sortConversationsByActivity<
  T extends Pick<ProjectAssistantConversation, 'id' | 'createdAt' | 'updatedAt'>,
>(conversations: readonly T[]): T[] {
  return [...conversations].sort((left, right) => {
    const updatedDelta = activityDelta(right.updatedAt, left.updatedAt)
    if (updatedDelta !== 0) return updatedDelta
    const createdDelta = activityDelta(right.createdAt, left.createdAt)
    if (createdDelta !== 0) return createdDelta
    return left.id.localeCompare(right.id)
  })
}

export function formatConversationLastActivity(timestamp: string, now: Date = new Date()): string {
  const date = new Date(timestamp)
  if (Number.isNaN(date.getTime())) return ''

  const diffMs = now.getTime() - date.getTime()
  if (diffMs < 60_000) return 'Just now'

  const minutes = Math.floor(diffMs / 60_000)
  if (minutes < 60) return `${minutes} min ago`

  if (diffMs < 24 * 60 * 60_000) {
    const hours = Math.floor(diffMs / (60 * 60_000))
    return `${hours} hour${hours === 1 ? '' : 's'} ago`
  }

  if (calendarDayDifference(date, now) === 1) return 'Yesterday'

  const sameYear = date.getFullYear() === now.getFullYear()
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' as const }),
  }).format(date)
}

function activityDelta(later: string, earlier: string): number {
  const delta = Date.parse(later) - Date.parse(earlier)
  if (!Number.isNaN(delta)) return delta
  return later.localeCompare(earlier)
}

function calendarDayDifference(from: Date, to: Date): number {
  const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate())
  return Math.round((startOfDay(to).getTime() - startOfDay(from).getTime()) / 86_400_000)
}

function toTitleWords(segment: string): string[] {
  let text = segment.trim()
  text = text.replace(/^(?:[\s#>\-*+•·]+|\d+[.)]\s*)+/, '')

  // Drop leading artifact-target commands such as "@AC"; the target is kept
  // in message metadata, it is not part of the requested subject.
  text = stripLeadingArtifactCommands(text)

  // Drop a leading greeting when meaningful content follows it. A greeting on
  // its own is handled by the word-level greeting strip below.
  const greetingMatch = text.match(/^(hi|hello|halo|hai|hey|hallo|heya|hye)\b[\s,]*/i)
  if (greetingMatch && text.length > greetingMatch[0].length) {
    text = text.slice(greetingMatch[0].length).trim()
    text = text.replace(/^there\b[\s,]*/i, '')
  }

  text = stripLeadingFiller(text)
  if (!text) return []

  const words = text
    .split(/\s+/)
    .map((word) => word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''))
    .filter(Boolean)

  while (words.length > 0 && Object.hasOwn(GREETING_WORDS, words[0]!.toLowerCase())) {
    words.shift()
  }
  if (words.length > 0 && words[0]!.toLowerCase() === 'there') words.shift()

  const meaningful = words.filter((word) => !Object.hasOwn(REMOVED_TITLE_WORDS, word.toLowerCase()))
  applyLeadingVerbTitle(meaningful)
  return meaningful
}

function stripLeadingArtifactCommands(text: string): string {
  let result = text
  for (;;) {
    const match = result.match(/^@([\p{L}]+)[,:]?\s*/u)
    if (!match || !Object.hasOwn(ARTIFACT_COMMAND_WORDS, match[1]!.toLowerCase())) return result
    result = result.slice(match[0].length).trim()
  }
}

function stripLeadingFiller(text: string): string {
  let result = text
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const lower = result.toLowerCase()
    const phrase = LEADING_FILLER_PHRASES.find(
      (candidate) =>
        lower === candidate ||
        lower.startsWith(`${candidate} `) ||
        lower.startsWith(`${candidate},`),
    )
    if (!phrase) return result
    result = result
      .slice(phrase.length)
      .replace(/^[\s,:]+/, '')
      .trim()
    if (!result) return result
  }
  return result
}

function applyLeadingVerbTitle(words: string[]): void {
  if (words.length < 2) return
  const first = words[0]!.toLowerCase()

  // "Check whether the PRD is consistent" reads better as "Review PRD …".
  if (
    first === 'check' &&
    (words[1]!.toLowerCase() === 'whether' || words[1]!.toLowerCase() === 'if')
  ) {
    words[0] = 'Review'
    words.splice(1, 1)
    return
  }

  const nominalized = INDONESIAN_VERB_TITLES[first]
  if (nominalized) words[0] = nominalized
}

function formatTitleWords(inputWords: string[]): string {
  const words = inputWords.slice(0, MAX_TITLE_WORDS)
  while (
    words.length > 3 &&
    Object.hasOwn(TRAILING_TITLE_WORDS, words[words.length - 1]!.toLowerCase())
  ) {
    words.pop()
  }

  let title = words.join(' ')
  if (title.length > MAX_TITLE_LENGTH) {
    const shortened = title.slice(0, MAX_TITLE_LENGTH)
    const lastSpace = shortened.lastIndexOf(' ')
    title = (lastSpace > 0 ? shortened.slice(0, lastSpace) : shortened).trim()
  }
  return title.charAt(0).toUpperCase() + title.slice(1)
}
