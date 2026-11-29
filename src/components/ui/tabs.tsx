import { Tabs as BaseTabs } from '@base-ui/react/tabs'
import type { ComponentProps } from 'react'
import { resolveClassName } from '@/lib/cn'

export type TabsProps = ComponentProps<typeof BaseTabs.Root>

export function Tabs({ className, ...props }: TabsProps) {
  return <BaseTabs.Root className={resolveClassName('w-full', className)} {...props} />
}

export type TabsListProps = ComponentProps<typeof BaseTabs.List>

export function TabsList({ className, ...props }: TabsListProps) {
  return (
    <BaseTabs.List
      className={resolveClassName(
        'inline-flex items-center gap-[2px] rounded-[8px] border border-border bg-background p-[3px]',
        className,
      )}
      {...props}
    />
  )
}

export type TabsTriggerProps = ComponentProps<typeof BaseTabs.Tab>

export function TabsTrigger({ className, ...props }: TabsTriggerProps) {
  return (
    <BaseTabs.Tab
      className={resolveClassName(
        'inline-flex items-center justify-center gap-1.5 rounded-[6px] px-3 py-1 text-[12px] font-medium leading-[16px] whitespace-nowrap text-foreground-secondary transition-colors duration-150 select-none hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent data-active:bg-surface data-active:text-foreground data-disabled:pointer-events-none data-disabled:opacity-50',
        className,
      )}
      {...props}
    />
  )
}

export type TabsContentProps = ComponentProps<typeof BaseTabs.Panel>

export function TabsContent({ className, ...props }: TabsContentProps) {
  return (
    <BaseTabs.Panel
      className={resolveClassName(
        'mt-3 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
        className,
      )}
      {...props}
    />
  )
}
