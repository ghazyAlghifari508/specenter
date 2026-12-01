import { Accordion as BaseAccordion } from '@base-ui/react/accordion'
import { Minus, Plus } from 'lucide-react'
import type { ComponentProps } from 'react'
import { resolveClassName } from '@/lib/cn'

export type AccordionProps = ComponentProps<typeof BaseAccordion.Root>

export function Accordion({ className, ...props }: AccordionProps) {
  return <BaseAccordion.Root className={resolveClassName('w-full', className)} {...props} />
}

export function AccordionItem({ className, ...props }: ComponentProps<typeof BaseAccordion.Item>) {
  return (
    <BaseAccordion.Item
      className={resolveClassName('border-b border-border', className)}
      {...props}
    />
  )
}

export function AccordionTrigger({
  className,
  children,
  ...props
}: ComponentProps<typeof BaseAccordion.Trigger>) {
  return (
    <BaseAccordion.Header className="flex">
      <BaseAccordion.Trigger
        className={resolveClassName(
          'group flex flex-1 cursor-pointer items-center justify-between gap-4 py-5 text-left text-[16px] font-medium leading-[24px] text-foreground transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:pointer-events-none disabled:opacity-50',
          className,
        )}
        {...props}
      >
        <span>{children}</span>
        <span className="relative flex size-[18px] shrink-0 items-center justify-center text-foreground-secondary">
          <Plus
            className="absolute size-[18px] transition-[opacity,transform] duration-200 ease-out group-data-panel-open:rotate-45 group-data-panel-open:opacity-0 motion-reduce:transition-none"
            aria-hidden="true"
          />
          <Minus
            className="absolute size-[18px] rotate-[-45deg] opacity-0 transition-[opacity,transform] duration-200 ease-out group-data-panel-open:rotate-0 group-data-panel-open:opacity-100 motion-reduce:transition-none"
            aria-hidden="true"
          />
        </span>
      </BaseAccordion.Trigger>
    </BaseAccordion.Header>
  )
}

export function AccordionContent({
  className,
  children,
  ...props
}: ComponentProps<typeof BaseAccordion.Panel>) {
  return (
    <BaseAccordion.Panel
      className={resolveClassName(
        'accordion-panel overflow-hidden pb-5 text-[14px] leading-[21px] text-foreground-secondary',
        className,
      )}
      {...props}
    >
      <div className="accordion-panel-content">{children}</div>
    </BaseAccordion.Panel>
  )
}
