import { Extension, type Extensions } from '@tiptap/core'
import { TableKit } from '@tiptap/extension-table/kit'
import { Markdown, MarkdownManager } from '@tiptap/markdown'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import StarterKit from '@tiptap/starter-kit'
import type { PrdJsonNode } from '@/schemas/prd'
import { SpecSectionCategoriesSchema, SpecTableRepresentationSchema } from '@/schemas/prd'
import { withSpecDiagramSources } from './spec-diagram-export'
import { PrdCodeBlock } from './mermaid-code-block'

export function isSafeLinkUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim()
  if (!trimmed) {
    return false
  }
  const lower = trimmed.toLowerCase()
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('data:') ||
    lower.startsWith('vbscript:')
  ) {
    return false
  }
  try {
    const parsed = new URL(trimmed, 'https://specenter.local')
    return (
      parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'mailto:'
    )
  } catch {
    return false
  }
}

const IDENTITY_MANAGED_NODE_TYPES = [
  'heading',
  'paragraph',
  'bulletList',
  'orderedList',
  'listItem',
  'table',
  'horizontalRule',
  'blockquote',
  'codeBlock',
]

function generateUniqueRuntimeBlockId(used: Set<string>, type: string): string {
  let candidate = ''
  do {
    candidate = `blk_${type.slice(0, 4)}_${Math.random().toString(36).slice(2, 8)}`
  } while (used.has(candidate))
  used.add(candidate)
  return candidate
}

const blockIdentityPluginKey = new PluginKey('prdBlockIdentity')

export const BlockIdentityExtension = Extension.create({
  name: 'prdBlockIdentity',

  addGlobalAttributes() {
    return [
      {
        types: IDENTITY_MANAGED_NODE_TYPES,
        attributes: {
          blockId: {
            default: null,
            parseHTML: (element) => element.getAttribute('data-block-id'),
            renderHTML: (attributes) =>
              attributes.blockId ? { 'data-block-id': String(attributes.blockId) } : {},
          },
        },
      },
      {
        types: ['heading'],
        attributes: {
          specCategories: {
            default: null,
            parseHTML: (element) => {
              const parsed = SpecSectionCategoriesSchema.safeParse(
                element.getAttribute('data-spec-categories')?.split(','),
              )
              return parsed.success ? parsed.data : null
            },
            renderHTML: (attributes) => {
              const parsed = SpecSectionCategoriesSchema.safeParse(attributes.specCategories)
              return parsed.success ? { 'data-spec-categories': parsed.data.join(',') } : {}
            },
          },
        },
      },
      {
        types: ['table'],
        attributes: {
          specRepresentation: {
            default: null,
            parseHTML: (element) => {
              const parsed = SpecTableRepresentationSchema.safeParse(
                element.getAttribute('data-spec-representation'),
              )
              return parsed.success ? parsed.data : null
            },
            renderHTML: (attributes) => {
              const parsed = SpecTableRepresentationSchema.safeParse(attributes.specRepresentation)
              return parsed.success ? { 'data-spec-representation': parsed.data } : {}
            },
          },
        },
      },
    ]
  },

  addProseMirrorPlugins() {
    const managedSet = new Set(IDENTITY_MANAGED_NODE_TYPES)
    return [
      new Plugin({
        key: blockIdentityPluginKey,
        appendTransaction(transactions, _oldState, newState) {
          if (!transactions.some((tr) => tr.docChanged)) {
            return null
          }

          const seenIds = new Set<string>()
          let modified = false
          const tr = newState.tr

          newState.doc.descendants((node, pos) => {
            if (!managedSet.has(node.type.name)) {
              return true
            }
            const currentId =
              typeof node.attrs.blockId === 'string' && node.attrs.blockId.length > 0
                ? node.attrs.blockId
                : null

            if (currentId && !seenIds.has(currentId)) {
              seenIds.add(currentId)
            } else {
              const nextId = generateUniqueRuntimeBlockId(seenIds, node.type.name)
              tr.setNodeMarkup(pos, undefined, {
                ...node.attrs,
                blockId: nextId,
              })
              modified = true
            }
            return true
          })

          return modified ? tr : null
        },
      }),
    ]
  },
})

export function buildPrdEditorExtensions(): Extensions {
  return [
    StarterKit.configure({
      heading: {
        levels: [1, 2, 3, 4],
      },
      codeBlock: false,
      link: {
        openOnClick: false,
        autolink: true,
        HTMLAttributes: {
          rel: 'noopener noreferrer nofollow',
          class: 'text-accent underline underline-offset-2 cursor-pointer',
        },
        isAllowedUri: (url) => isSafeLinkUrl(url),
      },
    }),
    PrdCodeBlock,
    TableKit.configure({
      table: {
        resizable: false,
        HTMLAttributes: {
          class: 'prd-table',
        },
      },
    }),
    Markdown,
    BlockIdentityExtension,
  ]
}

export async function serializePrdJsonToMarkdown(doc: PrdJsonNode): Promise<string> {
  const manager = new MarkdownManager({
    extensions: buildPrdEditorExtensions(),
  })
  return manager.serialize(await withSpecDiagramSources(doc)).trim()
}

export function createSafePrdFilename(projectName: string): string {
  const slug =
    projectName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'project'
  return `${slug}-spec.md`
}
