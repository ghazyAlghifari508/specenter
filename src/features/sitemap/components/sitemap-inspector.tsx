import { X } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import type { FeatureHierarchyNode } from '@/features/feature-canvas/domain/hierarchy-schema'
import type { SitemapPage } from '../domain/sitemap-schema'
import { resolveSitemapLinkedFeatures } from '../domain/sitemap-selectors'

export interface SitemapPageMetaPatch {
  name?: string
  slug?: string
  title?: string
  description?: string
}

export interface SitemapInspectorProps {
  page: SitemapPage
  nodes: readonly FeatureHierarchyNode[]
  editable: boolean
  onChangeMeta: (patch: SitemapPageMetaPatch) => string | undefined
  onOpenSettings: () => void
  onClose: () => void
  /** Optional contextual editor appended below canonical page metadata. */
  sectionEditor?: ReactNode
}

const COMPACT_INPUT_CLASS =
  'h-8 rounded-[6px] border-border bg-surface-subtle px-2.5 text-[12px] leading-[17px] focus-visible:border-accent'
const COMPACT_TEXTAREA_CLASS =
  'min-h-[74px] rounded-[6px] border-border bg-surface-subtle p-2.5 text-[12px] leading-[17px] focus-visible:border-accent'

export function SitemapInspector({
  page,
  nodes,
  editable,
  onChangeMeta,
  onOpenSettings,
  onClose,
  sectionEditor,
}: SitemapInspectorProps) {
  const [name, setName] = useState(page.name)
  const [slug, setSlug] = useState(page.slug)
  const [title, setTitle] = useState(page.title)
  const [description, setDescription] = useState(page.description)
  const [slugError, setSlugError] = useState<string | null>(null)

  useEffect(() => {
    setName(page.name)
    setSlug(page.slug)
    setTitle(page.title)
    setDescription(page.description)
    setSlugError(null)
  }, [page.id, page.name, page.slug, page.title, page.description])

  const linkedFeatures = resolveSitemapLinkedFeatures(page.linkedFeatureIds, nodes)
  const canOpenSettings = editable && page.parentPageId !== null

  const commitName = (value: string) => {
    if (!editable) return
    const trimmed = value.trim()
    if (trimmed.length === 0) {
      setName(page.name)
      return
    }
    if (trimmed === page.name) {
      return
    }
    onChangeMeta({ name: trimmed })
  }

  const commitSlug = () => {
    if (!editable) return
    if (slug === page.slug) {
      setSlugError(null)
      return
    }
    const error = onChangeMeta({ slug })
    setSlugError(error ?? null)
    if (error) {
      setSlug(page.slug)
    }
  }

  return (
    <div className="nodrag nopan nowheel flex h-full flex-col bg-surface">
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-border px-4">
        <h2 className="text-[14px] font-medium text-foreground">Page</h2>
        <button
          type="button"
          aria-label="Close inspector"
          onClick={onClose}
          className="inline-flex size-7 items-center justify-center rounded-[6px] text-foreground-secondary transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="sitemap-page-name"
            className="text-[11.5px] font-medium text-foreground-secondary"
          >
            Page name
          </label>
          <Input
            id="sitemap-page-name"
            value={name}
            readOnly={!editable}
            onChange={(event) => {
              if (!editable) return
              const value = event.target.value
              setName(value)
              if (value.trim().length > 0) {
                onChangeMeta({ name: value.trim() })
              }
            }}
            onBlur={(event) => commitName(event.target.value)}
            className={COMPACT_INPUT_CLASS}
          />
        </div>

        <div className="space-y-3">
          <p className="text-[10.5px] font-semibold tracking-[0.08em] text-foreground-muted uppercase">
            Meta
          </p>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="sitemap-page-slug"
              className="text-[11.5px] font-medium text-foreground-secondary"
            >
              Slug
            </label>
            <Input
              id="sitemap-page-slug"
              value={slug}
              readOnly={!editable}
              invalid={Boolean(slugError)}
              onChange={(event) => {
                if (!editable) return
                setSlug(event.target.value)
                setSlugError(null)
              }}
              onBlur={commitSlug}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  event.currentTarget.blur()
                }
              }}
              className={COMPACT_INPUT_CLASS}
            />
            {slugError ? (
              <p role="alert" className="text-[11px] text-danger">
                {slugError}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="sitemap-page-title"
              className="text-[11.5px] font-medium text-foreground-secondary"
            >
              Title
            </label>
            <Input
              id="sitemap-page-title"
              value={title}
              readOnly={!editable}
              onChange={(event) => {
                if (!editable) return
                const value = event.target.value
                setTitle(value)
                onChangeMeta({ title: value })
              }}
              className={COMPACT_INPUT_CLASS}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="sitemap-page-description"
              className="text-[11.5px] font-medium text-foreground-secondary"
            >
              Description
            </label>
            <Textarea
              id="sitemap-page-description"
              value={description}
              readOnly={!editable}
              onChange={(event) => {
                if (!editable) return
                const value = event.target.value
                setDescription(value)
                onChangeMeta({ description: value })
              }}
              rows={3}
              className={COMPACT_TEXTAREA_CLASS}
            />
          </div>
        </div>

        {linkedFeatures.length > 0 ? (
          <div className="space-y-1.5">
            <p className="text-[10.5px] font-semibold tracking-[0.08em] text-foreground-muted uppercase">
              Linked scope
            </p>
            <ul className="space-y-1">
              {linkedFeatures.map((link) => (
                <li
                  key={link.id}
                  className="flex items-center justify-between gap-2 rounded-[5px] bg-surface-subtle px-2 py-1 text-[11px]"
                >
                  <span
                    className={
                      link.available
                        ? 'min-w-0 truncate text-foreground-secondary'
                        : 'min-w-0 truncate text-danger-text'
                    }
                  >
                    {link.title}
                  </span>
                  {!link.available ? (
                    <span className="shrink-0 text-[10px] text-danger-text">
                      Removed from scope
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {sectionEditor}
      </div>

      {canOpenSettings ? (
        <div className="shrink-0 border-t border-border p-3">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="w-full justify-center"
            onClick={onOpenSettings}
          >
            Page Settings
          </Button>
        </div>
      ) : null}
    </div>
  )
}
