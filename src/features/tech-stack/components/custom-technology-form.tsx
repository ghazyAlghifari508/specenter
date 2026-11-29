import { useState } from 'react'
import { Button } from '@/components/ui/button'
import type { TechnologyDefinition } from '@/schemas/tech-stack'

export interface CustomTechnologyFormProps {
  categoryId: string
  categoryName: string
  onCancel: () => void
  onAdd: (technology: TechnologyDefinition) => void
}

function buildCustomTechId(categoryId: string, name: string): string {
  const slug =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 24) || 'tech'
  let hash = 2166136261
  const seed = `${categoryId}:${name.toLowerCase().trim()}`
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return `custom_${slug}_${(hash >>> 0).toString(36)}`
}

export function CustomTechnologyForm({
  categoryId,
  categoryName,
  onCancel,
  onAdd,
}: CustomTechnologyFormProps) {
  const [techName, setTechName] = useState('')
  const [context, setContext] = useState('')
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault()
    const trimmedName = techName.trim()
    if (trimmedName.length === 0) {
      setError('Technology name is required.')
      return
    }

    const customTech: TechnologyDefinition = {
      id: buildCustomTechId(categoryId, trimmedName),
      name: trimmedName,
      categoryId,
      shortDescription: 'Custom technology',
      ecosystem: 'custom',
      isCustom: true,
      aliases: [],
      customContext: context.trim() || undefined,
    }
    onAdd(customTech)
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label
          htmlFor="custom-tech-category"
          className="block text-[12px] font-medium text-foreground-secondary"
        >
          Category
        </label>
        <input
          id="custom-tech-category"
          type="text"
          readOnly
          value={categoryName}
          className="mt-1.5 w-full rounded-[8px] border border-border bg-surface-subtle px-3 py-2 text-[14px] text-foreground-secondary focus:outline-none dark:bg-[#222226]"
        />
      </div>

      <div>
        <label
          htmlFor="custom-tech-name"
          className="block text-[12px] font-medium text-foreground-secondary"
        >
          Technology name
        </label>
        <input
          id="custom-tech-name"
          type="text"
          value={techName}
          onChange={(event) => {
            setTechName(event.target.value)
            if (error) setError(null)
          }}
          placeholder="Enter technology name..."
          className="mt-1.5 w-full rounded-[8px] border border-border bg-background px-3 py-2 text-[14px] text-foreground placeholder:text-foreground-muted focus:border-accent focus:outline-none"
        />
        {error ? <p className="mt-1 text-[12px] text-red-600 dark:text-red-400">{error}</p> : null}
      </div>

      <div>
        <label
          htmlFor="custom-tech-context"
          className="block text-[12px] font-medium text-foreground-secondary"
        >
          Additional context (optional)
        </label>
        <textarea
          id="custom-tech-context"
          rows={2}
          value={context}
          onChange={(event) => setContext(event.target.value)}
          placeholder="Describe why or how this project uses it..."
          className="mt-1.5 w-full resize-none rounded-[8px] border border-border bg-background px-3 py-2 text-[14px] text-foreground placeholder:text-foreground-muted focus:border-accent focus:outline-none"
        />
      </div>

      <div className="flex items-center justify-end gap-2 border-t border-border pt-3">
        <Button type="button" variant="secondary" size="sm" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" size="sm">
          Add
        </Button>
      </div>
    </form>
  )
}
