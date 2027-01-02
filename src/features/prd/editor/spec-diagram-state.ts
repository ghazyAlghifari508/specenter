import { PluginKey } from '@tiptap/pm/state'
import type { DecorationSet } from '@tiptap/pm/view'

export const specDiagramPluginKey = new PluginKey<{
  streaming: boolean
  decorations: DecorationSet
}>('specDiagrams')
