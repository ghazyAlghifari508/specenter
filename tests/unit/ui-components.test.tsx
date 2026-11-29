// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'
import { Alert } from '@/components/ui/alert'
import { Button, IconButton } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { EmptyState } from '@/components/ui/empty-state'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { CursorPagination, NumberedPagination } from '@/components/ui/pagination'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

describe('shared UI primitives', () => {
  let container: HTMLDivElement

  beforeEach(() => {
    container = document.createElement('div')
    document.body.appendChild(container)
  })

  afterEach(() => {
    container.remove()
  })

  it('prevents duplicate submissions on loading Button and enforces accessible IconButton label', () => {
    const onClick = vi.fn()
    const root = createRoot(container)

    act(() => {
      root.render(
        <div>
          <Button loading onClick={onClick}>
            Save changes
          </Button>
          <IconButton label="Open menu" onClick={onClick}>
            <span>M</span>
          </IconButton>
        </div>,
      )
    })

    const buttons = container.querySelectorAll('button')
    const saveBtn = buttons[0]!
    const iconBtn = buttons[1]!

    expect(saveBtn.disabled).toBe(true)
    expect(saveBtn.getAttribute('aria-busy')).toBe('true')
    act(() => {
      saveBtn.click()
    })
    expect(onClick).not.toHaveBeenCalled()

    expect(iconBtn.getAttribute('aria-label')).toBe('Open menu')
    act(() => {
      iconBtn.click()
    })
    expect(onClick).toHaveBeenCalledTimes(1)

    act(() => {
      root.unmount()
    })
  })

  it('associates Field label, description, and error state with Input', () => {
    const root = createRoot(container)
    act(() => {
      root.render(
        <Field label="Email address" error="Enter a valid email address.">
          <Input type="email" placeholder="you@company.com" />
        </Field>,
      )
    })

    const label = container.querySelector('label')!
    const input = container.querySelector('input')!
    const errorEl = container.querySelector('[role="alert"]')!

    expect(label.getAttribute('for')).toBe(input.id)
    expect(input.getAttribute('aria-invalid')).toBe('true')
    expect(input.getAttribute('aria-describedby')).toBe(errorEl.id)
    expect(errorEl.textContent).toContain('Enter a valid email address.')

    act(() => {
      root.unmount()
    })
  })

  it('toggles Checkbox, Switch, SegmentedControl, Tabs, and Accordion states', () => {
    const onSegmentChange = vi.fn()
    const root = createRoot(container)

    act(() => {
      root.render(
        <div>
          <Checkbox label="Accept terms" />
          <Switch label="Email alerts" />
          <SegmentedControl
            ariaLabel="Billing interval"
            value="monthly"
            onValueChange={onSegmentChange}
            options={[
              { value: 'monthly', label: 'Monthly' },
              { value: 'yearly', label: 'Yearly' },
            ]}
          />
          <Tabs defaultValue="prd">
            <TabsList>
              <TabsTrigger value="prd">PRD</TabsTrigger>
              <TabsTrigger value="tasks">Tasks</TabsTrigger>
            </TabsList>
            <TabsContent value="prd">PRD content</TabsContent>
            <TabsContent value="tasks">Tasks content</TabsContent>
          </Tabs>
          <Accordion>
            <AccordionItem value="faq-1">
              <AccordionTrigger>What happens on limit?</AccordionTrigger>
              <AccordionContent>Usage resets monthly.</AccordionContent>
            </AccordionItem>
          </Accordion>
        </div>,
      )
    })

    const checkbox = container.querySelector('[role="checkbox"]') as HTMLElement
    expect(checkbox.getAttribute('aria-checked')).toBe('false')
    act(() => {
      checkbox.click()
    })
    expect(checkbox.getAttribute('aria-checked')).toBe('true')

    const switchEl = container.querySelector('[role="switch"]') as HTMLElement
    expect(switchEl.getAttribute('aria-checked')).toBe('false')
    act(() => {
      switchEl.click()
    })
    expect(switchEl.getAttribute('aria-checked')).toBe('true')

    const yearlyRadio = container.querySelectorAll('[role="radio"]')[1] as HTMLButtonElement
    act(() => {
      yearlyRadio.click()
    })
    expect(onSegmentChange).toHaveBeenCalledWith('yearly')

    const tasksTab = container.querySelectorAll('[role="tab"]')[1] as HTMLButtonElement
    act(() => {
      tasksTab.click()
    })
    expect(container.textContent).toContain('Tasks content')

    const accordionBtn = container.querySelector('h3 button') as HTMLButtonElement
    act(() => {
      accordionBtn.click()
    })
    expect(container.textContent).toContain('Usage resets monthly.')

    act(() => {
      root.unmount()
    })
  })

  it('opens Dialog in portal and renders pagination, alert, and empty state', () => {
    const onPageChange = vi.fn()
    const onNext = vi.fn()
    const root = createRoot(container)

    act(() => {
      root.render(
        <div>
          <Dialog>
            <DialogTrigger render={<Button variant="secondary">Rename</Button>} />
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Rename project</DialogTitle>
                <DialogDescription>Enter a new name for this project.</DialogDescription>
              </DialogHeader>
            </DialogContent>
          </Dialog>
          <NumberedPagination
            page={1}
            totalPages={3}
            totalItems={50}
            pageSize={25}
            onPageChange={onPageChange}
          />
          <CursorPagination hasPrevious={false} hasNext onPrevious={() => {}} onNext={onNext} />
          <Alert tone="danger">Couldn&apos;t save changes.</Alert>
          <EmptyState title="No projects yet" description="Create your first project." />
        </div>,
      )
    })

    const trigger = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent === 'Rename',
    )!
    act(() => {
      trigger.click()
    })
    expect(document.body.textContent).toContain('Rename project')

    const page2 = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent === '2',
    )!
    act(() => {
      page2.click()
    })
    expect(onPageChange).toHaveBeenCalledWith(2)

    const nextButtons = Array.from(container.querySelectorAll('button')).filter((b) =>
      b.textContent?.includes('Next'),
    )
    act(() => {
      nextButtons[1]!.click()
    })
    expect(onNext).toHaveBeenCalledTimes(1)

    act(() => {
      root.unmount()
    })
  })
})
